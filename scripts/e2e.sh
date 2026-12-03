#!/usr/bin/env bash
# Runs on the CI Android emulator against the real release APK. Writes screens/*.png and e2e-report.txt.
set -u
PKG=com.whoisfree.app
UI="python3 scripts/ui.py"
mkdir -p screens; R=e2e-report.txt; : > $R
pass() { echo "PASS  $*" | tee -a $R; }
fail() { echo "FAIL  $*" | tee -a $R; }
step() { calm; if eval "$2" >> e2e.log 2>&1; then pass "$1"; else fail "$1"; fi; }
link() { adb shell "am start -W -a android.intent.action.VIEW -d '$1' $PKG" > /dev/null; sleep 5; calm; }

# The emulator's own launcher sometimes shows "isn't responding" dialogs that cover the app: hide system error dialogs.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put global anr_show_background 0 || true
calm() { adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1; python3 scripts/ui.py tapif 'Wait' > /dev/null 2>&1; true; }
sleep 20; calm
adb install -r whoisfree.apk >> e2e.log 2>&1 && pass "install APK" || fail "install APK"
adb logcat -c
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 14
calm; $UI shot screens/01-onboarding-1.png
step "onboarding shows title text" "$UI expect 'Discover your city' 40"
for i in 2 3 4; do calm; $UI tap 'Continue' >> e2e.log 2>&1; sleep 3; $UI shot screens/0$i-onboarding-$i.png; done
step "last onboarding slide" "$UI expect 'Safe by design' 10"
step "Start now button (no email needed)" "$UI expect 'Start now' 10"
$UI shot screens/05-start-now.png

link "whoisfree://auth/sign-in"
step "sign-in screen" "$UI expect 'Welcome back' 15"
$UI type 0 "e2e.nobody.whoisfree@example.com" >> e2e.log 2>&1; $UI type 1 "WrongPassword123" >> e2e.log 2>&1
adb shell input keyevent 111; sleep 1
$UI shot screens/06-sign-in-filled.png
step "submit sign-in" "$UI tap 'Sign in' exact"
sleep 2; $UI shot screens/07-sign-in-error.png
step "server rejects wrong password (real Supabase round-trip)" "$UI expect 'Wrong email or password' 1"

link "whoisfree://auth/confirm?email=demo%40example.com"
step "email confirmation screen" "$UI expect 'Confirm your email' 15"
$UI shot screens/08-confirm-email.png
step "resend button present" "$UI expect 'Resend' 5"

link "whoisfree://auth-callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"
step "expired confirmation link handled in app" "$UI expect 'expired or was already used' 15"
$UI shot screens/09-link-expired.png

link "whoisfree://auth/reset"; $UI shot screens/10-reset-password.png
step "password reset screen" "$UI expect 'Reset password' 10"
link "whoisfree://language"; $UI shot screens/11-language.png
link "whoisfree://legal/privacy"; $UI shot screens/12-privacy.png
step "privacy policy" "$UI expect 'Privacy' 10"

adb shell am force-stop $PKG; sleep 2; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 12
$UI shot screens/13-relaunch.png
step "relaunch without crash" "$UI expect 'Discover your city' 30"

# ---------------- Real account journey (temporary inbox, real Supabase auth, real emails) ----------------
MB="python3 scripts/mailbox.py"
PW="Wif-e2e-$(date +%s)9"
if EMAIL=$($MB new box1.json 2>>e2e.log); then pass "temporary inbox created ($EMAIL)"; else fail "temporary inbox (mail.tm) unavailable"; fi
if [ -n "${EMAIL:-}" ]; then
  link "whoisfree://auth/sign-up"
  step "registration form" "$UI expect 'Confirm password' 15"
  $UI type 0 "Salma" >> e2e.log 2>&1; $UI type 1 "$EMAIL" >> e2e.log 2>&1; $UI type 2 "$PW" >> e2e.log 2>&1; $UI type 3 "$PW" >> e2e.log 2>&1
  adb shell input keyevent 111; sleep 1; adb shell input swipe 540 1700 540 700 300; sleep 1
  $UI tap 'I am 18 or older' >> e2e.log 2>&1; $UI tap 'I accept the' >> e2e.log 2>&1
  $UI shot screens/20-register-filled.png
  step "submit registration" "$UI tap 'Create account' exact last"
  step "registered → email verification screen" "$UI expect 'Confirm your email' 30"
  $UI shot screens/21-verify-email.png
  if LINK=$($MB wait box1.json signup 300 2>>e2e.log); then
    pass "confirmation email received"
    DEST=$($MB follow "$LINK" 2>>e2e.log)
    echo "INFO  confirmation link redirects to: ${DEST%%#*}" | tee -a $R
    case "$DEST" in whoisfree://*) pass "Supabase redirects back to the app";; *) fail "Supabase redirects to ${DEST%%[?#]*} instead of whoisfree:// (Redirect URLs not configured)";; esac
    adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 3
    step "back in the app → signed in automatically after confirmation" "$UI expect 'being set up' 40"
    $UI shot screens/22-signed-in.png
    adb shell am force-stop $PKG; sleep 2; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 12
    step "close + reopen → still signed in (session restored)" "$UI expect 'being set up' 30"
    $UI shot screens/23-session-restored.png
    step "log out" "$UI tap 'Sign out' exact"
    step "after logout → onboarding" "$UI expect 'Start now' 20"
    link "whoisfree://auth/sign-in"
    $UI type 0 "$EMAIL" >> e2e.log 2>&1; $UI type 1 "$PW" >> e2e.log 2>&1; adb shell input keyevent 111; sleep 1
    step "log in again" "$UI tap 'Sign in' exact"
    step "logged in again" "$UI expect 'being set up' 30"
    $UI shot screens/24-logged-in-again.png
    $UI tap 'Sign out' exact >> e2e.log 2>&1; sleep 3
    link "whoisfree://auth/reset"
    $UI type 0 "$EMAIL" >> e2e.log 2>&1; adb shell input keyevent 111; sleep 1
    step "request password reset" "$UI tap 'Send link' exact"
    sleep 3; $UI shot screens/25-reset-requested.png
    if RL=$($MB wait box1.json recovery 240 2>>e2e.log); then pass "password reset email received"; echo "INFO  reset link redirects to: $($MB follow "$RL" 2>>e2e.log | cut -d'#' -f1 | cut -c1-60)" | tee -a $R
    else fail "password reset email not received within 4 min"; fi
  else fail "confirmation email not received within 5 min"; fi
  # second, independent account
  if EMAIL2=$($MB new box2.json 2>>e2e.log); then
    $UI tap 'Sign out' exact >> e2e.log 2>&1; link "whoisfree://auth/sign-up"
    $UI type 0 "Omar" >> e2e.log 2>&1; $UI type 1 "$EMAIL2" >> e2e.log 2>&1; $UI type 2 "$PW" >> e2e.log 2>&1; $UI type 3 "$PW" >> e2e.log 2>&1
    adb shell input keyevent 111; sleep 1; adb shell input swipe 540 1700 540 700 300; sleep 1
    $UI tap 'I am 18 or older' >> e2e.log 2>&1; $UI tap 'I accept the' >> e2e.log 2>&1; $UI tap 'Create account' exact last >> e2e.log 2>&1; sleep 6
    $UI shot screens/26-second-account.png
    if $UI expect 'Confirm your email' 20 >> e2e.log 2>&1; then pass "second account registered"
    elif $UI expect 'Too many emails' 3 >> e2e.log 2>&1; then fail "second account: Supabase built-in email limit reached (needs custom SMTP)"
    else fail "second account registration"; fi
  fi
fi

python3 - >> $R <<'PY'
from PIL import Image; import glob
for p in sorted(glob.glob('screens/*.png')):
    im = Image.open(p).convert('L').resize((40, 80)); px = list(im.getdata())
    black = sum(v < 8 for v in px) / len(px)
    print(('FAIL ' if black > 0.95 else 'PASS ') + f' not hidden by screen-capture protection: {p} (black {black:.0%})')
PY
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|ReactNativeJS.*(Error|Exception)" logcat.txt | grep -i whoisfree -m 5 >> $R; then fail "errors in logcat (see above)"; else pass "no fatal / JS errors in logcat"; fi
cp e2e.log e2e-log.txt 2>/dev/null; cat $R

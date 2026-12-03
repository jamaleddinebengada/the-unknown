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
$UI typeid si-email "e2e.nobody.whoisfree@example.com" >> e2e.log 2>&1; $UI typeid si-pass "WrongPassword123" >> e2e.log 2>&1
$UI shot screens/06-sign-in-filled.png
step "submit sign-in" "$UI tapid si-submit"
step "server rejects wrong password (real Supabase round-trip)" "$UI expect 'Wrong email or password' 8"
$UI shot screens/07-sign-in-error.png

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

# Auth settings of the WhoIsFree project (public endpoint)
SET=$(curl -s "$EXPO_PUBLIC_SUPABASE_URL/auth/v1/settings" -H "apikey: $EXPO_PUBLIC_SUPABASE_ANON_KEY")
echo "INFO  auth settings: $(echo "$SET" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("anonymous="+str(d.get("external",{}).get("anonymous_users")), "email="+str(d.get("external",{}).get("email")), "google="+str(d.get("external",{}).get("google")), "autoconfirm="+str(d.get("mailer_autoconfirm")))')" | tee -a $R
# ---------------- Real account journey (temporary inbox, real Supabase auth, real emails) ----------------
MB="python3 scripts/mailbox.py"
PW="Wif-e2e-$(date +%s)9"
if EMAIL=$($MB new box1.json 2>>e2e.log); then pass "temporary inbox created ($EMAIL)"; else fail "temporary inbox (mail.tm) unavailable"; fi
if [ -n "${EMAIL:-}" ]; then
  link "whoisfree://auth/sign-up"
  step "registration form" "$UI expect 'Confirm password' 15"
  $UI typeid su-first "Salma" >> e2e.log 2>&1; $UI typeid su-email "$EMAIL" >> e2e.log 2>&1; $UI typeid su-pass "$PW" >> e2e.log 2>&1; $UI typeid su-confirm "$PW" >> e2e.log 2>&1
  $UI tapid su-adult >> e2e.log 2>&1; $UI tapid su-terms >> e2e.log 2>&1
  $UI shot screens/20-register-filled.png
  step "submit registration" "$UI tapid su-submit"
  step "registered → email verification screen" "$UI expect 'Confirm your email' 30"
  $UI shot screens/21-verify-email.png
  if LINK=$($MB wait box1.json signup 300 2>>e2e.log); then
    pass "confirmation email received"
    DEST=$($MB follow "$LINK" 2>>e2e.log)
    echo "INFO  confirmation link redirects to: ${DEST%%#*}" | tee -a $R
    case "$DEST" in whoisfree://*) pass "Supabase redirects back to the app";; *) fail "Supabase redirects to ${DEST%%[?#]*} instead of whoisfree:// (Redirect URLs not configured)";; esac
    adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 3
    step "back in the app → signed in, profile created, onboarding shown" "$UI expect 'Create your profile' 40"
    $UI shot screens/22-signed-in.png
    adb shell am force-stop $PKG; sleep 2; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 12
    step "close + reopen → still signed in (session restored)" "$UI expect 'Create your profile' 30"
    $UI shot screens/23-session-restored.png
    step "log out (real sign-out button)" "$UI tapid setup-signout"; sleep 5
    step "after logout → onboarding" "$UI expect 'Discover your city' 30"
    link "whoisfree://auth/sign-in"
    $UI typeid si-email "$EMAIL" >> e2e.log 2>&1; $UI typeid si-pass "$PW" >> e2e.log 2>&1
    step "log in again" "$UI tapid si-submit"
    step "logged in again" "$UI expect 'Create your profile' 30"
    $UI shot screens/24-logged-in-again.png
    # complete onboarding → home screen
    $UI typeid setup-day "15" >> e2e.log 2>&1; $UI typeid setup-month "06" >> e2e.log 2>&1; $UI typeid setup-year "1996" >> e2e.log 2>&1
    $UI tapid setup-next >> e2e.log 2>&1; sleep 4
    step "profile step saved → interests" "$UI expect 'Languages you speak' 20"
    for c in Coffee Padel Hiking; do $UI tap "$c" >> e2e.log 2>&1; done
    $UI tap 'Français' exact >> e2e.log 2>&1 || { adb shell input swipe 540 1500 540 900 300; sleep 1; $UI tap 'Français' exact >> e2e.log 2>&1; }
    $UI tapid interests-next >> e2e.log 2>&1; sleep 4
    step "interests saved → location step" "$UI tap 'Later' exact"; sleep 8
    $UI shot screens/25-home.png
    step "home screen reached" "$UI expect 'Radar' 25"
    adb shell am force-stop $PKG; sleep 2; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 12
    $UI shot screens/26-home-after-restart.png
    step "reopen → straight to home (session + profile persisted)" "$UI expect 'Radar' 25"
    adb shell pm clear $PKG > /dev/null 2>&1; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 10
    link "whoisfree://auth/reset"
    $UI typeid reset-email "$EMAIL" >> e2e.log 2>&1
    step "request password reset" "$UI tapid reset-submit"
    sleep 3; $UI shot screens/27-reset-requested.png
    if RL=$($MB wait box1.json recovery 240 2>>e2e.log); then pass "password reset email received"; echo "INFO  reset link redirects to: $($MB follow "$RL" 2>>e2e.log | cut -d'#' -f1 | cut -c1-60)" | tee -a $R
    else fail "password reset email not received within 4 min"; fi
  else fail "confirmation email not received within 5 min"; fi
  # second, independent account
  if EMAIL2=$($MB new box2.json 2>>e2e.log); then
    adb shell pm clear $PKG > /dev/null 2>&1; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 10; link "whoisfree://auth/sign-up"
    $UI typeid su-first "Omar" >> e2e.log 2>&1; $UI typeid su-email "$EMAIL2" >> e2e.log 2>&1; $UI typeid su-pass "$PW" >> e2e.log 2>&1; $UI typeid su-confirm "$PW" >> e2e.log 2>&1
    $UI tapid su-adult >> e2e.log 2>&1; $UI tapid su-terms >> e2e.log 2>&1; $UI tapid su-submit >> e2e.log 2>&1; sleep 6
    $UI shot screens/28-second-account.png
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

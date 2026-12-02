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
step "open sign-up" "$UI tap 'Create my account'"; sleep 4
$UI shot screens/05-sign-up.png
step "sign-up form" "$UI expect 'Create account' 10"

link "whoisfree://auth/sign-in"
step "sign-in screen" "$UI expect 'Welcome back' 15"
$UI type 0 "e2e.nobody.whoisfree@example.com" >> e2e.log 2>&1; $UI type 1 "WrongPassword123" >> e2e.log 2>&1
adb shell input keyevent 111; sleep 1
$UI shot screens/06-sign-in-filled.png
step "submit sign-in" "$UI tap 'Sign in' exact"
sleep 2; $UI shot screens/07-sign-in-error.png
step "server rejects wrong password (real Supabase round-trip)" "$UI expect 'Wrong email or password' 20"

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

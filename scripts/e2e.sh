#!/usr/bin/env bash
# Guest-first journey. Runs on the CI Android emulator against the real release APK. Writes screens/*.png and e2e-report.txt.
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
RELAUNCH() { adb shell am force-stop $PKG; sleep 2; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 12; calm; }
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 14
calm; $UI shot screens/01-welcome.png
# ---------------- Welcome: four entry actions, guest first ----------------
step "welcome slide text" "$UI expect 'Discover your city' 40"
step "1. Start Now — No Account Required" "$UI expect 'Start Now' 10"
step "2. Continue with Google" "$UI expect 'Continue with Google' 5"
step "3. Create an Account" "$UI expect 'Create an Account' 5"
step "4. Sign In" "$UI expect 'Sign In' 5"
adb shell input swipe 900 600 150 600 250; sleep 2; $UI shot screens/02-welcome-slide2.png
step "slide 2: actions still visible" "$UI expect 'Start Now' 8"
$UI tapid intro-google >> e2e.log 2>&1; sleep 2; $UI shot screens/03-google-off.png
step "Google tapped → honest message (provider not configured yet)" "$UI expect 'not available yet' 6"
$UI tapid intro-signin >> e2e.log 2>&1; sleep 3
step "Sign In screen opens" "$UI expect 'Welcome back' 15"
$UI typeid si-email "e2e.nobody.whoisfree@example.com" >> e2e.log 2>&1; $UI typeid si-pass "WrongPassword123" >> e2e.log 2>&1
step "submit sign-in" "$UI tapid si-submit"
step "server rejects wrong password (real Supabase round-trip)" "$UI expect 'Wrong email or password' 8"
$UI shot screens/04-sign-in-error.png
adb shell input keyevent KEYCODE_BACK; sleep 2
$UI tapid intro-signup >> e2e.log 2>&1; sleep 3
step "Create an Account screen opens (optional)" "$UI expect 'Confirm password' 15"
$UI shot screens/05-create-account.png
adb shell input keyevent KEYCODE_BACK; sleep 2

# ---------------- Instant guest access ----------------
step "tap Start Now (no email, password, phone or code)" "$UI tapid intro-start"
step "→ straight to Home" "$UI expect 'Radar' 30"
sleep 3; $UI shot screens/10-guest-home.png
RELAUNCH; $UI shot screens/11-guest-home-after-restart.png
step "close + reopen → guest session kept, still Home" "$UI expect 'Radar' 30"
$UI tap "FREE NOW" >> e2e.log 2>&1; sleep 2; $UI shot screens/12-gate-free-now.png
step "I'm free now → account required (shares location)" "$UI expect 'Create your free account' 8"
$UI tapid gate-later >> e2e.log 2>&1; sleep 2
step "Radar tab (browse)" "$UI tap 'Radar' exact"; sleep 4; $UI shot screens/13-guest-radar.png
link "whoisfree://activities"; $UI shot screens/14-guest-activities.png
step "activities list opens for guest" "$UI expect 'Activities' 10"
link "whoisfree://premium"; $UI shot screens/15-guest-premium-preview.png
step "premium preview opens for guest" "$UI expect 'Plus' 10"
adb shell input keyevent KEYCODE_BACK; sleep 2
link "whoisfree://companions"; sleep 3; $UI shot screens/16-guest-companions.png
step "AI companions list (50 seeded on the server)" "$UI expect 'Ruby' 15"
link "whoisfree://companion/6df5cb66-a049-47ca-82cd-b55bf3c2266c"; $UI shot screens/17-companion-profile.png
step "companion clearly labelled as AI" "$UI expect 'AI companion' 10"
$UI tap "Chat with" >> e2e.log 2>&1; sleep 3; $UI shot screens/18-companion-disclosure.png
if $UI tap "I understand" >> e2e.log 2>&1; then pass "AI disclosure accepted"; sleep 3; fi
$UI shot screens/19-companion-chat.png
step "guest can open an AI conversation" "$UI expect 'fictional character' 8"
link "whoisfree://profile"; sleep 2
step "Profile tab" "$UI tap 'Profile' exact"; sleep 3; $UI shot screens/20-guest-profile.png
step "guest banner + upgrade button" "$UI expect 'exploring as a guest' 10"

# ---------------- Upgrade guest → permanent account (same user, data kept) ----------------
MB="python3 scripts/mailbox.py"; PW="Wif-e2e-$(date +%s)9"
if EMAIL=$($MB new box1.json 2>>e2e.log); then pass "temporary inbox created ($EMAIL)"; else fail "temporary inbox (mail.tm) unavailable"; fi
if [ -n "${EMAIL:-}" ]; then
  $UI tapid guest-upgrade >> e2e.log 2>&1; sleep 3
  step "upgrade form" "$UI expect 'Nothing is lost' 15"
  $UI typeid up-email "$EMAIL" >> e2e.log 2>&1; $UI typeid up-pass "$PW" >> e2e.log 2>&1; $UI typeid up-confirm "$PW" >> e2e.log 2>&1
  $UI tapid up-adult >> e2e.log 2>&1; $UI tapid up-terms >> e2e.log 2>&1
  $UI shot screens/21-upgrade-filled.png
  step "submit upgrade" "$UI tapid up-submit"
  sleep 4; $UI shot screens/22-upgrade-sent.png
  if $UI expect 'Waiting for confirmation' 20 >> e2e.log 2>&1; then
    pass "confirmation email requested"
    if LINK=$($MB wait box1.json email_change 300 2>>e2e.log); then
      pass "confirmation email received"
      DEST=$($MB follow "$LINK" 2>>e2e.log); echo "INFO  link redirects to: ${DEST%%[?#]*}" | tee -a $R
      step "app detects confirmation → profile setup (date of birth, 18+)" "$UI expect 'Create your profile' 60"
      $UI shot screens/23-upgraded-setup.png
      echo "$EMAIL" > upgraded-email.txt
    else fail "confirmation email not received within 5 min"; fi
  elif $UI expect 'Too many emails' 3 >> e2e.log 2>&1; then fail "upgrade: Supabase built-in email limit reached (needs custom SMTP)"
  else fail "upgrade: no confirmation screen"; fi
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

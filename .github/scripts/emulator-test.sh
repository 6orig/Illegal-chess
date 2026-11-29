#!/usr/bin/env bash
# Smoke test: install the APK on an emulator, launch it, play a few moves, capture screenshots + logs.
set -x
mkdir -p test-out
step() { echo "$(date +%T) $*" >> test-out/progress.txt; }
step "start"

adb install -r IllegalChess.apk
# Keep the emulator awake and unlocked (a slow boot can outlast the screen timeout).
adb shell svc power stayon true
adb shell settings put system screen_off_timeout 1800000
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell input keyevent 82
# The slow software emulator often ANRs the *launcher*; hide those system dialogs so they can't cover the app.
timeout 20 adb shell settings put global hide_error_dialogs 1
timeout 20 adb shell settings put secure anr_show_background 0
step "settings done"
sleep 2
adb logcat -c
adb shell am start -W -n com.illegalchess.app/.MainActivity
logs() { adb logcat -d -s IllegalChess:I; }
# Wait (up to ~2 min) until the page reports its layout. The first WebView start on a
# software-rendered emulator can be very slow.
BOARD=""
for i in $(seq 1 24); do
  sleep 5
  if BOARD=$(logs | python3 .github/scripts/ui-coords.py board 2>/dev/null) && [ -n "$BOARD" ]; then
    echo "layout reported after $((i*5))s"; step "layout after $((i*5))s"; break
  fi
  BOARD=""
  if [ "$i" = 8 ] || [ "$i" = 16 ]; then
    echo "no layout yet, waking + relaunching"
    adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
    adb shell am start -W -n com.illegalchess.app/.MainActivity
  fi
done
sleep 2
adb exec-out screencap -p > test-out/1-launch.png
logs > test-out/app-log-start.txt
[ -n "$BOARD" ] || { echo "layout never reported"; adb logcat -d -s IllegalChess:I AndroidRuntime:E ActivityTaskManager:I > test-out/logcat.txt; exit 0; }
BOARD=$(logs | python3 .github/scripts/ui-coords.py board)
read -r X0 Y0 SQ <<< "$BOARD"
read -r PX PY < <(logs | python3 .github/scripts/ui-coords.py play)
echo "board at $X0,$Y0 square $SQ; play button at $PX,$PY"
# Dismiss any "X isn't responding" system dialog that still slipped through (Back = "Wait").
clear_anr() {
  for _ in 1 2 3; do
    if timeout 20 adb shell dumpsys window windows 2>/dev/null | grep -q "Application Not Responding"; then
      echo "ANR dialog on screen - dismissing"; adb shell input keyevent KEYCODE_BACK; sleep 1
    else return; fi
  done
}
clear_anr
sq() { echo "$((X0 + $1*SQ + SQ/2)) $((Y0 + (8-$2)*SQ + SQ/2))"; }
off() { echo "$((X0 + $1*SQ + SQ*8/10)) $((Y0 + (8-$2)*SQ + SQ*2/10))"; }
step "0. Setup"
# 0. Setup screen -> press "Play" (default: vs Chaos Carl, you are White)
adb exec-out screencap -p > test-out/0-setup.png
clear_anr
adb shell input tap $PX $PY
sleep 3
clear_anr
step "1. Friendly"
# 1. Friendly fire: knight b1 eats its own pawn on b2 (tap, tap) -> Blunder
adb shell input tap $(sq 1 1); sleep 0.6; adb shell input tap $(sq 1 2)
sleep 4
adb exec-out screencap -p > test-out/1-blunder.png
clear_anr
step "2. Blocked"
# 2. Blocked: drag the g1 knight to f3 - the g2 pawn is in the way (no jumping) -> refused + snackbar
adb shell input swipe $(sq 6 1) $(off 5 3) 500
sleep 0.4
adb exec-out screencap -p > test-out/2-blocked.png
sleep 3
clear_anr
step "3. Legal"
# 3. Legal drag: pawn d2 -> d4 (path d3 is clear)
adb shell input swipe $(sq 3 2) $(off 3 4) 500
sleep 4
adb exec-out screencap -p > test-out/3-move.png
clear_anr
step "4. Royal"
# 4. Royal self-destruction: queen d1 captures its own king on e1 -> game over
adb shell input tap $(sq 3 1); sleep 0.6; adb shell input tap $(sq 4 1)
sleep 4
adb exec-out screencap -p > test-out/4-gameover.png
step "5. Back"
# 5. Back button closes the game-over dialog
adb shell input keyevent KEYCODE_BACK
sleep 1.5
adb exec-out screencap -p > test-out/5-back.png
adb logcat -d -s IllegalChess:I AndroidRuntime:E > test-out/logcat.txt
ls -la test-out

#!/usr/bin/env bash
# Smoke test: install the APK on an emulator, launch it, play a few moves, capture screenshots + logs.
set -x
mkdir -p test-out
pip install -q pillow >/dev/null 2>&1 || python3 -m pip install -q --user pillow
adb install -r IllegalChess.apk
# Keep the emulator awake and unlocked (a slow boot can outlast the screen timeout).
adb shell svc power stayon true
adb shell settings put system screen_off_timeout 1800000
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell input keyevent 82
sleep 2
adb shell am start -W -n com.illegalchess.app/.MainActivity
# Wait (up to ~2 min) until the board is actually on screen — first WebView start on a
# software-rendered emulator can be very slow.
for i in $(seq 1 24); do
  sleep 5
  adb exec-out screencap -p > test-out/1-launch.png
  if BOARD=$(python3 .github/scripts/find-board.py test-out/1-launch.png 2>/dev/null); then
    echo "board visible after $((i*5))s"; break
  fi
  BOARD=""
  if [ "$i" = 8 ] || [ "$i" = 16 ]; then
    echo "no board yet, waking + relaunching"
    adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
    adb shell am start -W -n com.illegalchess.app/.MainActivity
  fi
done
adb logcat -d -s IllegalChess:I > test-out/app-log-start.txt
[ -n "$BOARD" ] || { echo "board never appeared"; adb logcat -d -s IllegalChess:I AndroidRuntime:E ActivityTaskManager:I > test-out/logcat.txt; exit 0; }
read -r X0 Y0 SQ <<< "$BOARD"
echo "board at $X0,$Y0 square $SQ"
sq() { echo "$((X0 + $1*SQ + SQ/2)) $((Y0 + (8-$2)*SQ + SQ/2))"; }
off() { echo "$((X0 + $1*SQ + SQ*9/10)) $((Y0 + (8-$2)*SQ + SQ/10))"; }
# 0. Setup screen -> press "Play" (default: vs Chaos Carl, you are White)
adb exec-out screencap -p > test-out/0-setup.png
read -r PX PY < <(python3 .github/scripts/find-board.py test-out/0-setup.png play)
echo "play button at $PX,$PY"
adb shell input tap $PX $PY
sleep 2
# 1. Friendly fire: white knight b1 eats its own pawn on d2 (tap, tap) -> Blunder
adb shell input tap $(sq 1 1); sleep 0.6; adb shell input tap $(sq 3 2)
sleep 4
adb exec-out screencap -p > test-out/1-blunder.png
# 2. White queen d1 -> e6 by dragging (dropped near the corner on purpose)
adb shell input swipe $(sq 3 1) $(off 4 6) 500
sleep 4
adb exec-out screencap -p > test-out/2-move.png
# 3. White pawn h2 captures the king on e8 -> Brilliant + game over
adb shell input tap $(sq 7 2); sleep 0.6; adb shell input tap $(sq 4 8)
sleep 3
adb exec-out screencap -p > test-out/3-gameover.png
# 4. Back button closes the game-over dialog
adb shell input keyevent KEYCODE_BACK
sleep 1.5
adb exec-out screencap -p > test-out/4-back.png
adb logcat -d -s IllegalChess:I AndroidRuntime:E > test-out/logcat.txt
ls -la test-out

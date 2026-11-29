#!/usr/bin/env bash
# Smoke test: install the APK on an emulator, launch it, play a few moves, capture screenshots + logs.
set -x
mkdir -p test-out
pip install -q pillow >/dev/null 2>&1 || python3 -m pip install -q --user pillow
adb install -r IllegalChess.apk
adb shell am start -W -n com.illegalchess.app/.MainActivity
sleep 15
adb exec-out screencap -p > test-out/1-launch.png
read -r X0 Y0 SQ < <(python3 .github/scripts/find-board.py test-out/1-launch.png)
echo "board at $X0,$Y0 square $SQ"
sq() { echo "$((X0 + $1*SQ + SQ/2)) $((Y0 + (8-$2)*SQ + SQ/2))"; }
off() { echo "$((X0 + $1*SQ + SQ*9/10)) $((Y0 + (8-$2)*SQ + SQ/10))"; }
# 1. White queen d1 -> e6 by dragging (dropped near the square's corner on purpose)
adb shell input swipe $(sq 3 1) $(off 4 6) 500
sleep 2
adb exec-out screencap -p > test-out/2-move.png
# 2. Black knight g8 takes the white knight on g1 (tap, tap)
adb shell input tap $(sq 6 8); sleep 0.7; adb shell input tap $(sq 6 1)
sleep 2
adb exec-out screencap -p > test-out/3-reply.png
# 3. White queen e6 captures the king on e8
adb shell input swipe $(sq 4 6) $(sq 4 8) 500
sleep 3
adb exec-out screencap -p > test-out/4-gameover.png
# 4. Back button closes the game-over dialog
adb shell input keyevent KEYCODE_BACK
sleep 1.5
adb exec-out screencap -p > test-out/5-back.png
adb logcat -d | grep -iE "chromium.*(console|Uncaught)|AndroidRuntime|FATAL" | tail -60 > test-out/logcat.txt
ls -la test-out

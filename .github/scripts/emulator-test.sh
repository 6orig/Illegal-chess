#!/usr/bin/env bash
# Smoke test: install the APK on an emulator, launch it, make a move, capture screenshots + logs.
set -x
mkdir -p test-out
adb install -r IllegalChess.apk
adb shell am start -W -n com.illegalchess.app/.MainActivity
sleep 10
adb exec-out screencap -p > test-out/1-launch.png
SIZE=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1)
W=${SIZE%x*}; H=${SIZE#*x}
DENS=$(adb shell wm density | grep -o '[0-9]*' | tail -1)
echo "screen ${W}x${H} density ${DENS}"
# Board geometry from the web layout (CSS px -> device px): board is ~(W - 12dp) wide,
# starts below the status bar + top nav (~44dp) + player bar (46dp).
SCALE=$(awk "BEGIN{print $DENS/160}")
eval $(adb shell dumpsys window | grep -o 'statusBars.*frame=\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | head -1 | sed -E 's/.*\]\[[0-9]+,([0-9]+)\].*/SB=\1/')
SB=${SB:-0}
read -r X0 Y0 SQ < <(awk -v w="$W" -v s="$SCALE" -v sb="$SB" 'BEGIN{
  cssw=w/s; size=int((cssw-12)/8)*8; left=(cssw-size)/2; top=44+46;
  printf "%d %d %d\n", left*s, sb+top*s, size/8*s }')
sq() { local f=$1 r=$2; echo "$((X0 + f*SQ + SQ/2)) $((Y0 + (8-r)*SQ + SQ/2))"; }
# White queen d1 -> h5 ... a perfectly "legal" move. Then knight g1 -> e8 to capture the king!
adb shell input swipe $(sq 3 1) $(sq 4 6) 400
sleep 2
adb exec-out screencap -p > test-out/2-move.png
adb shell input tap $(sq 6 8); sleep 0.5; adb shell input tap $(sq 6 1)   # black knight g8 -> g1
sleep 1
adb shell input swipe $(sq 4 6) $(sq 4 8) 400                            # white queen e6 x e8 (king!)
sleep 3
adb exec-out screencap -p > test-out/3-gameover.png
adb shell input keyevent KEYCODE_BACK
sleep 1
adb exec-out screencap -p > test-out/4-back.png
adb logcat -d | grep -iE "chromium|console|AndroidRuntime|illegalchess|FATAL" | tail -80 > test-out/logcat.txt
ls -la test-out

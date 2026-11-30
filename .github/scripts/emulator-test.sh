#!/usr/bin/env bash
# Smoke test: install the APK on an emulator, launch it, play a few moves, capture screenshots + logs.
set -x
mkdir -p test-out
step() { echo "$(date +%T) $*" >> test-out/progress.txt; }
step "start"
cap() { timeout 40 adb exec-out screencap -p > "test-out/$1.png" || step "screencap $1 timed out"; }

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
cap 1-launch
logs > test-out/app-log-start.txt
[ -n "$BOARD" ] || { echo "layout never reported"; adb logcat -d -s IllegalChess:I AndroidRuntime:E ActivityTaskManager:I > test-out/logcat.txt; exit 0; }
# Dismiss any "X isn't responding" system dialog that still slipped through (Back = "Wait").
clear_anr() {
  for _ in 1 2 3; do
    if timeout 20 adb shell dumpsys window windows 2>/dev/null | grep -q "Application Not Responding"; then
      echo "ANR dialog on screen - dismissing"; adb shell input keyevent KEYCODE_BACK; sleep 1
    else return; fi
  done
}
coords() { logs | python3 .github/scripts/ui-coords.py "$1"; }
# wait_layout REGEX: wait (max ~30s) until a NEW IC-LAYOUT line matching REGEX is logged.
nlay() { logs | grep 'IC-LAYOUT' | grep -cE "$1"; }
wait_layout() {
  local before=$2
  for _ in $(seq 1 "${3:-30}"); do
    [ "$(nlay "$1")" -gt "$before" ] && return 0
    sleep 1
  done
  step "timeout waiting for layout $1"; return 1
}
SETUP_RE='"play":\[[0-9]'
GAME_RE='"home":null,.*"play":null'
HOME_RE='"home":\{'

# Re-read the board position (it moves when the home screen closes).
board() { read -r X0 Y0 SQ <<< "$(coords board)"; echo "board at $X0,$Y0 square $SQ"; }
sq() { echo "$((X0 + $1*SQ + SQ/2)) $((Y0 + (8-$2)*SQ + SQ/2))"; }
off() { echo "$((X0 + $1*SQ + SQ*8/10)) $((Y0 + (8-$2)*SQ + SQ*2/10))"; }
clear_anr

# The software-rendered emulator can stall on the first paint: wait until the page is producing frames.
for _ in $(seq 1 45); do logs | grep -q "IC-FRAMES" && break; sleep 1; done
step "frames: $(logs | grep -o 'IC-FRAMES [0-9]* in 12s' | tail -1)"
sleep 2
clear_anr
# --- Home screen: pick Illegal Chess ---
step "0. Home"
cap 0-home
read -r HX HY < <(coords illegal)
B=$(nlay "$SETUP_RE"); adb shell input tap $HX $HY
wait_layout "$SETUP_RE" $B; sleep 1
board
read -r PX PY < <(coords play)
echo "play button at $PX,$PY"
cap 1-illegal-setup
clear_anr
B=$(nlay "$GAME_RE"); adb shell input tap $PX $PY
# The software-rendered emulator can drop a tap while the page is still busy: tap again if needed.
wait_layout "$GAME_RE" $B 12 || { step "retry play tap"; adb shell input tap $PX $PY; wait_layout "$GAME_RE" $B; }
sleep 1.5
board
step "1. Friendly fire"
# Friendly fire: knight b1 eats its own pawn on b2 (tap, tap) -> Blunder
adb shell input tap $(sq 1 1); sleep 0.6; adb shell input tap $(sq 1 2)
sleep 4
cap 2-illegal-blunder
clear_anr
step "2. Blocked"
# Blocked: drag the g1 knight to f3 - the g2 pawn is in the way (no jumping) -> refused + snackbar
adb shell input swipe $(sq 6 1) $(off 5 3) 500
sleep 0.4
cap 3-illegal-blocked
sleep 3

# --- Back to home, then Normal Chess vs Stockfish ---
step "3. Back to home"
# Back clears a selection first, then goes home; press until the home layout is reported.
HOMEN=$(logs | grep -c '"home":{')
for _ in 1 2 3; do
  adb shell input keyevent KEYCODE_BACK
  # Back on the home screen would leave the app, so wait long enough for the home layout to be logged.
  for _ in $(seq 1 12); do sleep 1; [ "$(logs | grep -c '"home":{')" -gt "$HOMEN" ] && break 2; done
done
step "home reported: $(logs | grep -c '"home":{') (was $HOMEN)"
cap 4-home-again
read -r NX NY < <(coords normal)
B=$(nlay "$SETUP_RE"); adb shell input tap $NX $NY
wait_layout "$SETUP_RE" $B; sleep 1
board
read -r PX PY < <(coords play)
cap 5-normal-setup
clear_anr
step "4. Normal: play vs Stockfish"
B=$(nlay "$GAME_RE"); adb shell input tap $PX $PY
wait_layout "$GAME_RE" $B; sleep 1.5
board
# 1. e4 (drag), then wait for Stockfish's reply and the coach
adb shell input swipe $(sq 4 2) $(off 4 4) 500
for _ in $(seq 1 25); do logs | grep -q "IC-SF bestmove" && break; sleep 1; done
step "after e4: $(logs | grep -c 'IC-SF bestmove') stockfish replies, $(logs | grep -c 'IC-SF review') reviews"
sleep 2
cap 6-normal-stockfish
clear_anr
step "5. Normal: illegal move refused"
# Try an illegal move: bishop f1 -> f3 (bishops move diagonally) -> refused with a message
adb shell input tap $(sq 5 1); sleep 0.6; adb shell input tap $(sq 5 3)
sleep 0.5
cap 7-normal-illegal
sleep 2
# 2. Nf3 and Stockfish's second reply
adb shell input tap $(sq 6 1); sleep 0.6; adb shell input tap $(sq 5 3)
sleep 9
cap 8-normal-move2
clear_anr

# --- New modes: Streak, then Online (create a room through the public brokers) ---
step "6. Streak + Online"
MODES_RE='"modes":\{"streak":\['
B=$(nlay "$MODES_RE")
if read -r TX TY _ < <(coords newtab); then
  adb shell input tap $TX $TY
  wait_layout "$MODES_RE" $B 12 || { step "retry tab tap"; adb shell input tap $TX $TY; wait_layout "$MODES_RE" $B; }
fi
sleep 1
if read -r SX SY _ < <(coords modes.streak); then
  B=$(nlay '"modes"'); adb shell input tap $SX $SY; wait_layout '"modes"' $B; sleep 1.2
fi
cap 9-streak
HOST_RE='"host":\['
if read -r OX OY _ < <(coords modes.online); then
  B=$(nlay "$HOST_RE"); adb shell input tap $OX $OY; wait_layout "$HOST_RE" $B; sleep 1
fi
read -r HX HY VH _ < <(coords host) || true
if [ -n "${HY:-}" ] && [ "$HY" -gt $((VH - 120)) ]; then
  # Create-room button is below the fold: scroll the page up and re-read its position.
  B=$(nlay "$HOST_RE"); adb shell input swipe 700 1900 700 1000 400; wait_layout "$HOST_RE" $B; sleep 0.5
  read -r HX HY VH _ < <(coords host) || true
fi
step "host button at ${HX:-?},${HY:-?} (viewport $VH)"
cap 10-online
if [ -n "${HX:-}" ]; then
  adb shell input tap $HX $HY
  for _ in $(seq 1 20); do logs | grep -q "IC-NET links [1-9]" && break; sleep 1; done
  sleep 1.5
  step "online: $(logs | grep 'IC-NET links' | tail -1)"
  cap 11-online-room
fi
timeout 30 adb logcat -d -s IllegalChess:I AndroidRuntime:E ActivityManager:E > test-out/logcat.txt
grep -c "IC-SF bestmove" test-out/logcat.txt && step "stockfish replied" || step "NO stockfish reply"
step "done"
ls -la test-out

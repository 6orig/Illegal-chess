"""Turn the app's logcat layout lines into device-pixel coordinates.
  adb logcat -d -s IllegalChess:I | ui-coords.py board  -> "X0 Y0 SQ"
  adb logcat -d -s IllegalChess:I | ui-coords.py play   -> "X Y"
  adb logcat -d -s IllegalChess:I | ui-coords.py normal -> "X Y" (home screen card; also "illegal")
The web page logs `IC-LAYOUT {json}` (CSS px) and MainActivity logs `IC-WEBVIEW x y density`.
"""
import json, re, sys

text = sys.stdin.read()
wv = re.findall(r"IC-WEBVIEW (\d+) (\d+)", text)
layouts = [json.loads(m) for m in re.findall(r"IC-LAYOUT (\{.*\})", text)]
if not layouts:
    sys.exit(1)
wx, wy = (int(wv[-1][0]), int(wv[-1][1])) if wv else (0, 0)
what = sys.argv[1] if len(sys.argv) > 1 else "board"
if what in ("illegal", "normal"):
    lay = next((l for l in reversed(layouts) if l.get("home")), None)
    if not lay or not lay["home"].get(what):
        sys.exit(1)
    d = lay["dpr"]
    x, y = lay["home"][what]
    print(round(wx + x * d), round(wy + y * d))
elif what == "play":
    lay = next((l for l in reversed(layouts) if l.get("play")), None)
    if not lay:
        sys.exit(1)
    d = lay["dpr"]
    print(round(wx + lay["play"][0] * d), round(wy + lay["play"][1] * d))
else:
    lay = layouts[-1]
    d = lay["dpr"]
    x, y, w = lay["board"]
    print(round(wx + x * d), round(wy + y * d), round(w * d / 8))

"""Locate UI in a screenshot by color.
  find-board.py shot.png        -> "X0 Y0 SQ" of the chessboard (device px)
  find-board.py shot.png play   -> "X Y" center of the big green Play button
"""
import sys
from PIL import Image

img = Image.open(sys.argv[1]).convert("RGB")
W, H = img.size
px = img.load()

def near(c, k, tol=30):
    return sum(abs(a - b) for a, b in zip(c, k)) < tol

if len(sys.argv) > 2 and sys.argv[2] == "play":
    GREEN = (129, 182, 76)
    rows = [y for y in range(H - 1, int(H * 0.3), -2) if sum(near(px[x, y], GREEN) for x in range(0, W, 4)) > W / 4 * 0.6]
    if not rows:
        sys.exit(1)
    # contiguous block nearest the bottom
    block = [rows[0]]
    for y in rows[1:]:
        if block[-1] - y <= 4:
            block.append(y)
        else:
            break
    print(W // 2, (block[0] + block[-1]) // 2)
    sys.exit(0)

COLORS = [(235, 236, 208), (115, 149, 82), (245, 246, 130), (185, 202, 67)]
is_board = lambda c: any(near(c, k) for k in COLORS)
best = None
for y in range(int(H * 0.15), int(H * 0.8), 4):
    xs = [x for x in range(W) if is_board(px[x, y])]
    if len(xs) > W * 0.5:
        best = (min(xs), max(xs))
        break
if best is None:
    sys.exit(1)
left, right = best
ys = [y for y in range(H) if is_board(px[left + 2, y])]
print(left, min(ys), (right - left + 1) // 8)

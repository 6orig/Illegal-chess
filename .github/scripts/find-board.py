"""Locate the chessboard in a screenshot by its square colors. Prints: X0 Y0 SQ (device px)."""
import sys
from PIL import Image

img = Image.open(sys.argv[1]).convert("RGB")
W, H = img.size
px = img.load()
COLORS = [(235, 236, 208), (115, 149, 82), (245, 246, 130), (185, 202, 67)]

def is_board(c):
    return any(sum(abs(a - b) for a, b in zip(c, k)) < 30 for k in COLORS)

best = None
for y in range(int(H * 0.15), int(H * 0.8), 4):
    xs = [x for x in range(W) if is_board(px[x, y])]
    if len(xs) > W * 0.5:
        best = (min(xs), max(xs))
        break
if best is None:
    sys.exit(1)
left, right = best
size = right - left + 1
col = left + 2
ys = [y for y in range(H) if is_board(px[col, y])]
top = min(ys)
print(left, top, size // 8)

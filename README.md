# ♞ Illegal Chess

It looks like chess.com, but there are no rules: **every piece can move to every square.**
Pawns teleport, kings fly, and knights go wherever they want. Capture the enemy king to win.

## Play

It's a static site with no build step and no dependencies. Serve the folder and open it:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Features

- A board, player bars, clocks, eval bar, move list and game-over screen in the chess.com style
- **Any piece → any square.** Drag or tap to move
- Win by **capturing the king** (no check, no checkmate)
- **Kill your own pieces** (friendly fire, on by default). Tap or drag onto your own piece
- **Play vs AI**: pick a bot, set its **strength (level 1–10, about 150 to 3000 Elo)** and your color, then press **Play**
  - 🌀 Chaos Carl: pure randomness
  - 🦖 Pawnzilla: pawns everywhere, loves promoting
  - 🍪 Friendly Fire Fiona: eats her own pieces
  - 🐝 Queen Bee: the queen does everything
  - 🥷 The Assassin: spots your king earlier than the others
  - Strength sets how often the bot notices it can just take your king, and how sensible its other moves are
- **Live AI Coach**: every move is graded **Brilliant !! / Great ! / Good ✓ / OK / Miss ✕ / Blunder ??**, with a comment and the best move. After the game you get a review table with each side's accuracy
  - Brilliant: captures the king · Great: takes the queen · Good: takes a rook/bishop/knight or promotes · OK: takes a pawn · Miss: captures nothing while the king was there for the taking · Blunder: kills your own piece
- **Modern piece sets**: Fresca (default), Cardinal, Maestro, Staunty, California, Caliente, Chessnut, or Classic
- Pass & Play mode, with an optional "anarchy" mode (no turns)
- Pawn promotion, castling (when it would be legal), takebacks, resign/draw, flip the board
- Browse moves with ← →, right-click to mark squares, right-drag to draw arrows
- Clocks: 1 / 3 / 10 min or no clock. Sounds are generated in the browser
- Works on phones, and there's an Android APK (below)

## Files

- `index.html`: page layout
- `css/style.css`: chess.com-style theme
- `js/game.js`: game flow, rendering, input, UI
- `js/engine.js`: the AI (bots and strength levels) and the move reviewer (coach)
- `css/pieces.css`, `pieces/`: piece sets (see `ASSETS-LICENSE.md`)
- `img/bots/`: bot and coach portraits

## 📱 Android app (APK)

**Download:** [Latest APK release](https://github.com/realmenotenigg1a-ai/Illegal-chess/releases/tag/apk-latest). Open `IllegalChess.apk` on your phone and allow "install unknown apps" if asked. It works offline and needs Android 5.0 or newer.

How it's built:
- `android/` holds a small native app that shows the game in a full-screen WebView. The web files are copied into the APK, so no internet is needed.
- `android/build.sh` builds the APK with the plain Android SDK tools (no Gradle needed).
- `.github/workflows/android.yml` runs on every push that changes the game. It builds the APK, publishes it to the **apk-latest** release, and then installs it on an Android 14 emulator to test it.
- **Signing:** builds use the debug key in the repo (`android/debug.p12`, password `android`). Updates install over each other, but the key isn't secret, so it's fine for sharing with friends and not for the Play Store. To use your own key, add the repo secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.

To build locally (needs a JDK and the Android SDK): `ANDROID_HOME=/path/to/sdk android/build.sh`

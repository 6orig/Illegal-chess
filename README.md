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

- A board, player bars, clocks, move list and game-over screen in the chess.com style
- **Any piece → any square.** Drag or click to move
- Win by **capturing the king** (no check, no checkmate)
- **Pass & Play** or play against the **Computer**:
  - 🌀 Chaos Bot: picks completely random moves
  - 🦊 Sneaky Bot: notices your king about 30% of the time
  - 😈 Ruthless Bot: always captures your best piece (good luck)
- House rules:
  - **Take turns**: turn it off for anarchy, where anyone moves anything at any time
  - **Friendly fire**: capture your own pieces (capturing your own king loses)
  - Move hints (dots on every square, because every square is legal)
- Moves that would be illegal in real chess get a red **!?** badge. Capturing a king is a **!!** brilliant
- Pawn promotion, castling (when it would be legal), takebacks, resign/draw, flip the board
- Browse moves with ← →, right-click to mark squares, right-drag to draw arrows
- Clocks: 1 / 3 / 10 / 30 min or no clock. Sounds are generated in the browser
- Works on phones too

## Files

- `index.html`: page layout
- `css/style.css`: chess.com-style theme
- `js/game.js`: game logic, bots, rendering, input
- `js/pieces.js`: piece graphics (see `ASSETS-LICENSE.md`)

## 📱 Android app (APK)

**Download:** [Latest APK release](https://github.com/realmenotenigg1a-ai/Illegal-chess/releases/tag/apk-latest). Open `IllegalChess.apk` on your phone and allow "install unknown apps" if asked. It works offline and needs Android 5.0 or newer.

How it's built:
- `android/` holds a small native app that shows the game in a full-screen WebView. The web files are copied into the APK, so no internet is needed.
- `android/build.sh` builds the APK with the plain Android SDK tools (no Gradle needed).
- `.github/workflows/android.yml` runs on every push that changes the game. It builds the APK, publishes it to the **apk-latest** release, and then installs it on an Android 14 emulator to test it.
- **Signing:** builds use the debug key in the repo (`android/debug.p12`, password `android`). Updates install over each other, but the key isn't secret, so it's fine for sharing with friends and not for the Play Store. To use your own key, add the repo secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.

To build locally (needs a JDK and the Android SDK): `ANDROID_HOME=/path/to/sdk android/build.sh`

# ♞ Illegal Chess

Chess where **every piece can move to every square**, in a straight line, as long as the path is clear.
Pawns slide across the board, kings fly, but **nothing jumps over or through other pieces**. If your
king hides behind a wall of pawns, the enemy has to break through that wall first. Capture the enemy
king to win. The UI uses **Material You (Material Design 3)**.

## Play

It's a static site with no build step and no dependencies. Serve the folder and open it:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Features

- **Any piece → any square, but no passing through pieces.** A piece travels in a straight line from its
  square to the target (at any angle), and every square that line crosses must be empty.
  A blocked move is refused: the blocking pieces flash red and a message tells you what's in the way
  - Optional house rule **Knights can jump**: knights may hop over pieces again
- **Material You design**: dynamic colour (on Android 12+ it follows your wallpaper), 8 seed colours,
  light / dark / system mode, a Material You or Classic board, Roboto Flex, M3 shapes, ripples and motion
- **Polished animations**: pieces arc across the board, the board deals in at the start, captures throw
  sparks, capturing a king sends out a shockwave and shakes the board, plus confetti on a win and smooth
  dialogs, tabs and sliders. You can turn animations off in Theme (the app also respects "reduce motion")
- Win by **capturing the king** (no check, no checkmate)
- **Kill your own pieces** (friendly fire, on by default). Tap or drag onto your own piece
- **Play vs AI**: pick a bot, set its **strength (level 1–10, about 150 to 3000 Elo)** and your color, then press **Play**
  - 🌀 Chaos Carl: pure randomness
  - 🦖 Pawnzilla: pawns everywhere, loves promoting
  - 🍪 Friendly Fire Fiona: eats her own pieces
  - 🐝 Queen Bee: the queen does everything
  - 🥷 The Assassin: spots your king earlier than the others
  - Strength sets how often the bot notices an open line to your king and how far ahead it searches
    (levels 7–10 look 2–4 moves ahead)
- **Live AI Coach**: every move is graded **Brilliant !! / Great ! / Good ✓ / OK / Miss ✕ / Blunder ??**, with a comment and the best move. After the game you get a review table with each side's accuracy
  - Brilliant: captures the king · Great: an unstoppable attack or taking the queen · Good: wins material or promotes · OK: a safe move · Miss: you could have taken the king · Blunder: opens a line to your own king, or kills your own piece for nothing
- **Modern piece sets**: Fresca (default), Cardinal, Maestro, Staunty, California, Caliente, Chessnut, or Classic
- Pass & Play mode, with an optional "anarchy" mode (no turns)
- Pawn promotion, castling (when it would be legal), takebacks, resign/draw, flip the board
- Browse moves with ← →, right-click to mark squares, right-drag to draw arrows
- Clocks: 1 / 3 / 10 min or no clock. Sounds are generated in the browser
- Works on phones, and there's an Android APK (below)

## Files

- `index.html`: page layout
- `css/style.css`: Material 3 styles and animations
- `js/theme.js`: Material You theming (seed colours, light/dark, board style, motion)
- `js/m3color.js`: Google's material-color-utilities, bundled
- `js/game.js`: game flow, rendering, input, animations, UI
- `js/engine.js`: the path rules (blocking), the AI (bots and strength levels) and the move reviewer (coach)
- `fonts/`: Roboto Flex · `img/logo.svg`: the logo
- `css/pieces.css`, `pieces/`: piece sets (see `ASSETS-LICENSE.md`)
- `img/bots/`: bot and coach portraits

## 📱 Android app (APK)

**Download:** [Latest APK release](https://github.com/realmenotenigg1a-ai/Illegal-chess/releases/tag/apk-latest). Open `IllegalChess.apk` on your phone and allow "install unknown apps" if asked. It works offline and needs Android 5.0 or newer.

How it's built:
- `android/` holds a small native app that shows the game in a full-screen WebView. The web files are copied into the APK, so no internet is needed. On Android 12+ it passes your wallpaper colour to the game (Material You), follows dark mode, tints the system bars, and has an adaptive and themed icon. The back button closes dialogs first.
- `android/build.sh` builds the APK with the plain Android SDK tools (no Gradle needed).
- `.github/workflows/android.yml` runs on every push that changes the game. It builds the APK, publishes it to the **apk-latest** release, and then installs it on an Android 14 emulator to test it.
- **Signing:** builds use the debug key in the repo (`android/debug.p12`, password `android`). Updates install over each other, but the key isn't secret, so it's fine for sharing with friends and not for the Play Store. To use your own key, add the repo secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.

To build locally (needs a JDK and the Android SDK): `ANDROID_HOME=/path/to/sdk android/build.sh`

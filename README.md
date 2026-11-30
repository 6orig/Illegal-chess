# ♞ illChess

**Chess, but make it illegal.** In illChess **every piece can move to any square**, as long as nothing is
in the way. Capture the king to win. Prefer the real thing? There's a Normal Chess mode against
**Stockfish 19** as well.

**📱 [Download the Android app (APK)](https://github.com/realmenotenigg1a-ai/Illegal-chess/releases/tag/apk-latest)**
Open `illChess.apk` on your phone and allow "install unknown apps" if asked. It runs offline on Android 5.0 and newer.

---

## ✨ New in 2.0

- **New name:** Illegal Chess is now **illChess**.
- **Floating liquid-glass bar** for Home, Play, Online, Settings and Credits. The glass refracts what's
  behind it like Apple's Liquid Glass, and its highlight follows your finger. Choose **Minimal** if you
  want it to take up less space; it also shrinks while you scroll.
- **Real multiplayer from the home screen.** **Quick match** pairs you with a random player, or you can
  create a private room and send a friend the code.
- **Pick your design:** Material You (Google), Liquid Glass (Apple), One UI (Samsung), Fluent (Microsoft)
  or Glyph (Nothing).
- **Theme everything:** 9 boards (including a **glass board**), 8 piece sets, app colours, light/dark mode,
  and **your home-screen icon colour** (Android).
- **Trash talk levels:** Normal (friendly), Middle (cheeky) and Strong (savage). Bots **speak their lines
  out loud**, each with its own voice. The bubbles now sit in the player strip, so they never cover the board.
- **Graphics modes:** Auto, **Budget** (flat and smooth on any phone), Balanced and **Ultra**, which turns
  on every effect. Ultra shows a warning because it will probably lag on budget and mid-range phones.
- **Trophies & stats:** 13 trophies to unlock, such as *Traitor*, *Peasant revolt* and *Fish fryer*.
- **Haptics** on taps, moves and captures, plus springy, Apple-style press animations everywhere.
- Lots of bug fixes and layout fixes for small phones.

> ⚠️ **Multiplayer has not been fully tested yet.** It works in our automated tests, but it hasn't had
> much real-world use. Please [open an issue](https://github.com/realmenotenigg1a-ai/Illegal-chess/issues)
> if something breaks.

## How to play

### Illegal Chess
- **Any piece can go to any square**, moving in a straight line at any angle.
- **No jumping:** every square the line crosses must be empty. If the enemy king hides behind pawns,
  you have to smash through them first. The optional house rule *Knights can jump* turns jumping back on for knights.
- **Capture the king to win.** There is no check or checkmate.
- **Friendly fire:** you can capture your own pieces. It's on by default.
- Pawns that reach the last rank promote to a piece you choose.

### Normal Chess
Full chess rules (castling, en passant, promotion and every draw rule) against **Stockfish 19**, which runs
offline on your device. It has 10 levels, from about 400 to 3200 Elo.

### Game modes
| Mode | What it is |
| --- | --- |
| **vs AI** | Pick a bot and its strength (levels 1–10), then press Play. |
| **🔥 Streak** | Beat bot after bot, each one level stronger. One loss ends the streak. |
| **🌐 Online** | Quick match with a random player, or a private room with a 6-letter code. |
| **Pass & Play** | Two players on one device. |

### The bots
🌀 Chaos Carl · 🦖 Pawnzilla · 🍪 Friendly Fire Fiona · 🐝 Queen Bee · 🗡️ The Assassin · 🐟 Stockfish.
Each one has its own playing style, trash-talk personality and voice.

### Also included
A move coach that grades every move (Brilliant, Great, Good, OK, Miss, Blunder), an eval bar, arrows and
square marks, a move list with opening names, takebacks, flipping the board, clocks, draw offers, resigning
and rematches.

## Run it on a computer

illChess is a static site with no build step. Serve the folder over HTTP (Stockfish won't load from
`file://`):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Project layout

| Path | What's inside |
| --- | --- |
| `index.html` | Page layout, dialogs and icons |
| `css/style.css`, `css/glass.css`, `css/play.css`, `css/v2.css` | Material base, glass layer and home screen, game modes, and the 2.0 bar, settings and design systems |
| `js/game.js` | Game flow, rendering, input, animations and settings |
| `js/engine.js` | Illegal Chess rules, the bots and the move coach |
| `js/normal.js`, `js/sf.js`, `js/sf/` | Normal Chess and the Stockfish 19 WebAssembly build |
| `js/theme.js`, `js/m3color.js` | Themes, boards, design systems and graphics modes |
| `js/net.js`, `js/mqtt-lite.js` | Online play over public MQTT relays |
| `js/trash.js` | Trash-talk lines and bot voices |
| `android/` | The Android app (a WebView wrapper built without Gradle) |

## Android build

- `android/build.sh` builds the APK with the plain Android SDK tools: `ANDROID_HOME=/path/to/sdk android/build.sh`
- On every push, GitHub Actions builds the APK, publishes it to the
  [apk-latest](https://github.com/realmenotenigg1a-ai/Illegal-chess/releases/tag/apk-latest) release,
  checks the online relays and smoke-tests the app on an Android emulator.
- Builds are signed with the debug key in the repo (`android/debug.p12`, password `android`). That's fine
  for sharing with friends, but not for the Play Store. To use your own key, add the secrets
  `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.

## Open source: fork it, just credit us

illChess is **open source** under the [MIT License](LICENSE). You're free to **fork it, change it, remix it
and publish your own version**, as long as you **credit us**: keep the copyright notice and link back to
this repository, for example "Based on illChess by realmenotenigg1a-ai".

Bundled third-party parts keep their own licences (see [ASSETS-LICENSE.md](ASSETS-LICENSE.md)):
- Stockfish is GPL v3.
- Some piece sets are CC BY-NC-SA, which means non-commercial use only.
- chess.js is BSD-2.

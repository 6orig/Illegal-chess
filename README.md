# ♞ illChess

**Chess, but make it illegal.** In illChess **every piece can move to any square**, as long as nothing is
in the way. Capture the king to win. Prefer the real thing? There's a Normal Chess mode against
**Stockfish 19** as well.

**📱 [Download the Android app (APK)](https://github.com/6orig/Illegal-chess/releases/tag/apk-latest)**
Open `illChess.apk` on your phone and allow "install unknown apps" if asked. It runs offline on Android 5.0 and newer.

---

## 🎅 New in 2.9 — WORLD GONE MAD
- **13 new chaos powers** in the Chaos drawer (now 4 × 6), each with its own cinematic, screen shake, particles, flashes and loud synth SFX:
  - **Santa Claus**: a sleigh drops gift bombs. Pieces they hit explode in gore, some gifts keep ticking, and a hit king is **injured**.
  - **Gorilla Rampage**: ground-pound wipes everything within 3 squares (kings excepted).
  - **Pac-Man**: chomps 5 squares in a straight line, with wrap-around.
  - **Orbital Laser**: vaporises a piece and leaves a molten crater.
  - **Carpet Bomb**: a jet bombs a whole rank or file, with fire and smoke.
  - **Lightning Storm**: 5 bolts that leave skeletons behind.
  - **Tsunami**: pushes every piece 2 squares; anything pushed off the edge drowns.
  - **Earthquake**: cracks open lava pits for 3 turns.
  - **Zombie Outbreak**: fallen pieces rise and wander, infecting or eating pieces they touch.
  - **Chainsaw Berserker**: charges 4 squares, slicing through pieces.
  - **Landmines**: 4 hidden mines.
  - **Tornado**: a vortex now roams for 3 turns, throwing pieces around.
  - **Solar Flare**: sets the enemy half on fire; pieces that don't move burn to ash.
- **Living board hazards**: gifts, lava, mines, burning pieces, a roaming vortex and zombies tick every turn. They work with takebacks, and the bot plays around them.
- **Injured king**: limps (1 square, then rests a turn). The only cure is eating one of his own pieces, with a chomp and blood. Two bites heal him.
- **Pass & Play redesign**: the board is dead centre and each player has their own power dock on their side (Black's is rotated to face them). The floating bar tucks away while you play.
- Smoother cinematics: moving props run on the GPU, blood is drawn as real droplets, and titles wrap on small phones.

## 🌪️ New in 2.8 — MAXIMUM CHAOS

- **Bigger explosions everywhere**: every blast is about 45% larger, with a white flash and screen shake.
- **Nuke flashbang**: a long full-screen white-out plus a heavy 2-second shake.
- **Heart attacks ❤️‍🩹**: every non-king piece exactly 2 squares from the nuke has a **40% chance** to die of a heart attack (heartbeat, ECG flatline, falls over). This hits both sides.
- **Chaos drawer** (new *Chaos* button under the board) with 11 new powers:

| Power | Cooldown | What it does |
| --- | --- | --- |
| ⚡ Lightning | 5 | Strikes an enemy and chains to up to 3 more nearby |
| ✈️ Airstrike | 8 | Bombs an entire rank: 60% per piece, friend or foe |
| ☄️ Meteors | 6 | 7 random meteor impacts |
| 🌋 Earthquake | 6 | Pieces fall into cracks or get shoved around |
| 🕳️ Black Hole | 9 | Swallows the area and pulls survivors in |
| 🌪️ Tornado | 6 | Spins the 3×3 ring and flings the centre piece |
| 🧠 Mind Control | 9 | An enemy piece switches sides |
| 🧬 Clone | 5 | Duplicates one of your pieces |
| 💀 Necromancy | 7 | Raises your 2 best fallen pieces |
| 💥 Kamikaze | 5 | Your piece blows itself up and takes its neighbours with it |
| 🎰 Roulette | 4 | A random power, but 25% of the time it backfires |

Kings are immune to everything except Final Strike. Bots use the chaos powers too.

## ☢️ New in 2.7

- **Powers bar under the board** (Illegal chess vs a bot or Pass & Play). Each power uses your turn and has a cooldown counted in your own turns. Kings are immune to everything except the Final Strike.
  - **Sniper** (4-turn cooldown): a high-tech crosshair tracks across the board, locks on, and fires an unblockable shot that blasts the piece apart.
  - **Death Note** (7-turn cooldown): the notebook opens, your target's name is written in, and the piece dissolves into shadow. Counts as 2 kills.
  - **Nuke** (cooldown you pick in More options, 2 to 20 turns): pick target coordinates, a siren and countdown, an incoming missile, then a flashbang that vaporises every piece within 1 square, yours included, with a mushroom cloud.
  - **Death counter**: every elimination (captures, won clashes, powers) is tallied. At 10 kills the **Final Strike** unlocks: an orbital beam on the enemy king that ends the game.
  - Bots use powers too.
- **Clash mode** now triggers on 10% of adjacent captures. **1 in 100 clashes wipes the whole board**, and whoever won the clash wins the game.
- **More realistic fighting:** jabs, hooks, uppercuts and heavy hits with lean, squash and recoil, hit-stop on big blows, parries when both players strike at once, chips flying off pieces and dust at their feet.
- **Realistic explosions** (new shared FX engine): a fireball, rolling smoke, debris that bounces on the floor, sparks, a heat flash and shockwaves. Pre-rendered sprites and a particle cap keep it fast.

## ☄️ New in 2.6

- **Clashes are rarer and more special:** only 30% of captures next to your piece turn into a fight.
- **VS and K.O. cutscenes:** every clash opens with a VS splash screen, and knockouts get a freeze-frame zoom before the loser is blasted away.
- **Power meter + METEOR STORM:** every hit charges a meter (at any health). When it's full, call down a cutscene: red sky, letterbox, camera zoom and five meteors.
- **Four ultimates at low health** (all with cooldowns): NOVA, PHANTOM, plus
  - **TIME STOP**: an inverting shockwave freezes the world for 2.5 s. They can't act, your hits pile up and all land at once (+25%) when time resumes. It cuts straight through a Phantom stance.
  - **DRAIN**: a life-steal beam that takes 22 HP and heals you by the same amount (a Phantom counters it).
- Bots use every move.
- **Bigger floating-bar circle** with new settings (Settings → Glass → Bar circle): **size**, **width** and **refraction strength**. It still never leaves the bar.
- Faster clashes: cached HUD updates, capped particles and on-screen numbers, a shorter intro.

## ⚔️ New in 2.5

- **Clash mode.** In Illegal chess (vs a bot or Pass & Play), capturing a piece right next to you starts a tap fight. Both sides hammer the screen; whoever drains the other's health bar wins the square. Lose it and your attacker is gone. Hits, crits, combos, shockwaves and explosions included. Bigger pieces hit a little harder. Pass & Play splits the screen so both players tap at once.
- **Ultimate state.** Drop to low health and two moves unlock, each with a cooldown so you can't spam them:
  - **NOVA**: a charged huge hit with a big explosion that finishes a weakened opponent.
  - **PHANTOM**: a 3 second counter stance. If they attack you during it, time slows, the screen goes black, you warp behind them and land a one hit K.O.
  Bots use both, and at higher levels they learn to stop attacking into your Phantom.
- **Cleaner UI.** The New game tab is shorter (all extra rules, Clash mode, trash talk and sound fold into one **More options** section), the game tools sit in one toolbar right under the board, stats are compact pills, the mode banner hides while you play, and the home screen drops its duplicate Settings button.
- Turn Clash mode off any time in **More options**.

## ✨ New in 2.4

- **Piece editor (Illegal Chess):** draw your own pieces with a pen, body brush, fill bucket, eraser, colours, mirror drawing and undo, or start from 14 preset designs (crown, ghost, wizard, skull, cat and more). Then mark the squares it can move to on an empty board: move + capture, move only, or capture only, with symmetry and quick patterns (king, knight, camel, zebra, amazon…). Turn on **Jumps over pieces** to let it leap, or leave it off so pieces in its path block it. Try it on a mini board, save it, and spawn it from the spawn bar (tap **+** to make one, long-press a custom piece to edit it). Black versions are coloured automatically.
- **Much less lag:** the Apple liquid-glass effect was rebuilt and is about 600× cheaper, decorative animations pause when they are not on screen, the bot now thinks in a background thread so the app never freezes, and a frame-rate governor turns heavy effects off automatically if your phone struggles.
- **Low budget mode:** Settings → Performance → **Low budget** switches off every animation, shadow, blur and effect for very old or slow phones.
- Fixed the game screen being slightly wider than small phones.

## ✨ New in 2.3

- **Board games:** Checkers, Connect 4, Tic-tac-toe, Dots & Boxes, Snakes & Ladders and Ludo. Each one has an AI with three levels, and you can also pass the phone to a friend.
- **Spawn pieces (Illegal Chess):** instead of moving, drop a pawn, knight, bishop, rook or queen on any empty square. Bots spawn too, and each one has its own style: Queen Bee breeds queens, Pawnzilla spawns pawns, and The Assassin drops pieces that attack your king. You can switch spawning off in the game options.
- **3D board:** tap the cube button (or press D) to tilt the board into real perspective, with standing, shaded pieces and a thick board edge.
- **Circular reveal:** every tap on the floating bar grows a circle out of your finger until it fills the screen and shows the section you picked.
- **Every design owns the whole look.** Apple, One UI and Fluent use their own system accent colours instead of Material's tonal palette. Material-only details (ripples, tonal swatches, cookie shapes) only appear with Material You. On Apple, cards, tiles, buttons and controls are all refracting liquid glass, with a reflection that moves as you scroll or tilt the phone.
- **Online fixes:** a new relay (shiftr.io) on the standard HTTPS port 443, so mobile networks and Wi-Fi that block unusual ports can still connect. Blocked connections now time out and retry after 9 seconds instead of hanging.
- **Fixes:** the floating-bar circle is clamped inside the bar, and pieces no longer get stuck or vanish after a two-finger touch.

## ✨ New in 2.2

- **Puzzles**: 10,572 real puzzles from lichess.org games (public domain), with a puzzle rating, streaks, hints, show solution, 17 themes (mate in 1/2/3+, fork, pin, skewer, sacrifice…), three difficulty levels, a **Daily puzzle** and **Puzzle Rush** (3 minutes, 3 mistakes, getting harder).
- **Learn**: an interactive tutorial with 26 lessons on the real board, from how each piece moves to castling, en passant, promotion, checkmate patterns, tactics (fork, pin, skewer, mate in 2) and the Illegal Chess rules.
- **History**: every finished game is saved. Replay it move by move (auto-play, slider), copy the PGN or the moves.
- **Liquid Glass, done properly**: each glass surface gets its own displacement map, ray-traced with Snell's law through a squircle bezel (IOR 1.5). Three refraction passes with slightly different strengths give real **chromatic aberration** at the rim, plus a baked specular highlight. The nav lens magnifies what it passes over. (Chromium / Android WebView; other browsers fall back to frosted glass.)
- **19 new piece sets** (27 in total) and **6 photographic board textures** (Maple, Marble, Slate, Leather, Felt, Steel).
- **Sound packs**: Classic, 8-bit, Piano, Futuristic and Arcade.
- 3 new trophies. Fixed: Home / Play / Online in the floating bar now work while Settings or About is open.

## ✨ New in 2.1

- **Each design is a full design system with its own look and features:**
  - **Apple:** Liquid Glass everywhere, SF type, large titles, iOS switches and push transitions.
  - **Google:** Material You tonal surfaces and an indicator pill.
  - **Samsung One UI:** tall headers you can reach with your thumb, rounded card groups and bottom pop-ups.
  - **Microsoft Fluent:** Mica and Acrylic surfaces, small corners and accent underlines.
  - **Nothing:** black, white and red only, dot-matrix type, a dotted board, and **Glyph light strips**
    that flash around the board on moves and captures.
- **Drag the glass circle** in the floating bar: hold it and slide left or right. It magnifies the
  buttons it passes over like a lens, and opens the one you let go on.
- **Settings and About are full-screen pages.**
- **Time theme:** the app follows the clock in your time zone. It's warm in the morning, clear at midday,
  golden in the evening and dark at night.
- **Smoother:** the old Ultra mode is now **Flagship** and much lighter. Heavy refraction is limited to
  the floating bar, and the wallpaper stays still unless you're in Flagship mode.
- **Easier online:**
  - **Quick match** works with one tap from the home screen.
  - Room codes are copied for you automatically.
  - Joining starts as soon as you type or paste a code.
  - You get a player name automatically.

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
> much real-world use. Please [open an issue](https://github.com/6orig/Illegal-chess/issues)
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
  [apk-latest](https://github.com/6orig/Illegal-chess/releases/tag/apk-latest) release,
  checks the online relays and smoke-tests the app on an Android emulator.
- Builds are signed with the debug key in the repo (`android/debug.p12`, password `android`). That's fine
  for sharing with friends, but not for the Play Store. To use your own key, add the secrets
  `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.

## Open source: fork it, just credit us

illChess is **open source** under the [MIT License](LICENSE). You're free to **fork it, change it, remix it
and publish your own version**, as long as you **credit us**: keep the copyright notice and link back to
this repository, for example "Based on illChess by 6orig".

Bundled third-party parts keep their own licences (see [ASSETS-LICENSE.md](ASSETS-LICENSE.md)):
- Stockfish is GPL v3.
- Some piece sets are CC BY-NC-SA, which means non-commercial use only.
- chess.js is BSD-2.

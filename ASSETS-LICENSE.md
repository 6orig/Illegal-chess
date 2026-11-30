# Third-party assets

## Chess pieces (`pieces/`)

The piece sets come from the [lichess.org](https://github.com/lichess-org/lila) project (`public/piece/`).
Each set keeps its original author's license:

| Set | Author | License |
| --- | --- | --- |
| fresca, cardinal, maestro, staunty | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| california | Jerry S. | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| caliente | [avi](https://github.com/avi-0/caliente) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| chessnut | [Alexis Luengas](https://github.com/LexLuengas/chessnut-pieces) | [Apache 2.0](https://github.com/LexLuengas/chessnut-pieces/blob/master/LICENSE.txt) |
| cburnett ("Classic") | [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett) | [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt) |

### Piece sets added in 2.2 (also from lichess `public/piece/`)

| Set | Author | License |
| --- | --- | --- |
| fantasy, spatial, celtic | [Maurizio Monge](https://github.com/maurimo/chess-art) | [MIT](https://github.com/maurimo/chess-art/blob/main/LICENSE) |
| rhosgfx | [RhosGFX](https://rhosgfx.itch.io/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| shapes | [flugsio](https://github.com/flugsio/chess_shapes) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| kiwen-suwi | [neverRare](https://github.com/neverRare) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| firi | [James Faure](https://github.com/jfaure/Firi-pieceset) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| totoy | Kosal Sen | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| papercut | [Nikolay Anzarov](https://nikoichu.itch.io/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| merida | Armando Hernandez Marroquin | [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt) |
| mpchess | [Maxime Chupin](https://github.com/chupinmaxime) | [GPLv3+](https://www.gnu.org/licenses/gpl-3.0.txt) |
| icpieces, gioco, tatiana, dubrovny | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| anarcandy | [caderek](https://github.com/caderek) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| cooke | [fejfar](https://github.com/fejfar) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| horsey | cham, michael1241 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| xkcd | [Randall Munroe](https://xkcd.com/about) | [CC BY-NC-SA 2.5](https://xkcd.com/license.html) |

**Note:** the CC BY-NC-SA sets are **non-commercial only**. If you ever want to sell this game or
put ads in it, switch the default to `chessnut` or `cburnett`, or remove the NC sets.

## Chess engine and rules

| Asset | Source | License |
| --- | --- | --- |
| `js/sf/stockfish-19-lite-single.{js,wasm}` | [Stockfish 19](https://github.com/official-stockfish/Stockfish) compiled to WebAssembly by [stockfish.js](https://github.com/nmrugg/stockfish.js) (npm `stockfish@19.0.1`) | [GPL v3](js/sf/COPYING.txt) |
| `js/vendor/chess.min.js` | [chess.js 1.4.0](https://github.com/jhlywa/chess.js) by Jeff Hlywa, bundled with esbuild | [BSD-2-Clause](https://github.com/jhlywa/chess.js/blob/master/LICENSE) |

Stockfish is free software under the GPL v3. The complete source is available from the links above.
If you distribute the APK, you must also offer that source (linking to the upstream repositories is the
usual way).

## Material You (Material Design 3)

| Asset | Source | License |
| --- | --- | --- |
| `js/m3color.js` (dynamic colour: HCT, tonal palettes, scheme generation) | bundled from Google's [material-color-utilities](https://github.com/material-foundation/material-color-utilities) | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| `fonts/roboto-flex.woff2` | [Roboto Flex](https://github.com/googlefonts/roboto-flex) by Google | [SIL Open Font License 1.1](https://openfontlicense.org) |
| Inline UI icons in `index.html` | paths from [Material Symbols](https://github.com/google/material-design-icons) by Google | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |

## Bot portraits, coach and app icon

`img/bots/*.svg` are original flat vector illustrations drawn for this project (hand-written SVG shapes, no AI imagery, no third-party art). The Stockfish fish is a cartoon fish, not the official Stockfish logo. The logo and app icon (`img/logo.svg`,
`android/res/`) combine an M3 "cookie" shape with the Fresca knight (above) and a "!?" badge.

## Online play

Online games have no server of their own. Moves are relayed through free public MQTT brokers over secure
WebSockets: [EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) (`broker.emqx.io`),
[HiveMQ](https://www.hivemq.com/mqtt/public-mqtt-broker/) (`broker.hivemq.com`) and
[Eclipse Mosquitto](https://test.mosquitto.org/) (`test.mosquitto.org`), plus two relays on the standard
HTTPS port 443: [Eclipse IoT](https://mqtt.eclipseprojects.io/) (`mqtt.eclipseprojects.io`) and
[shiftr.io](https://www.shiftr.io/try) (`public.cloud.shiftr.io`). They are used at the same time,
so the game keeps working if one of them is down. These are public test services, so anyone who knows a
room code could read that room's moves. Nothing personal is sent except the name you type.
`js/mqtt-lite.js` is a small MQTT client written for this project.

## Fonts for the Nothing design (`fonts/doto-*`, `fonts/space-mono-*`)

| Font | Source | License |
| --- | --- | --- |
| Doto | [The Doto Project Authors](https://github.com/oliverlalan/Doto) via @fontsource/doto | [SIL OFL 1.1](https://openfontlicense.org) |
| Space Mono | Colophon Foundry / Google Fonts via @fontsource/space-mono | [SIL OFL 1.1](https://openfontlicense.org) |

## Puzzles (`data/puzzles.json`)

10,572 puzzles from the [lichess.org puzzle database](https://database.lichess.org/#puzzles), released into the
public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). Taken from the samples in
[Ali-Raza764/chess_puzzles_api](https://github.com/Ali-Raza764/chess_puzzles_api) and
[kagisearch/llm-chess-puzzles](https://github.com/kagisearch/llm-chess-puzzles) (MIT), filtered by popularity.
One tutorial lesson ("Mate in 2") uses lichess puzzle `00dpQ`.

## Sound packs (`sounds/`)

| Pack | Source | License |
| --- | --- | --- |
| nes ("8-bit"), piano, futuristic, sfx ("Arcade") | [Enigmahack](https://github.com/Enigmahack) via lichess `public/sound/` | [AGPLv3+](https://www.gnu.org/licenses/agpl-3.0.html) |

The "Classic" pack is synthesised live with the Web Audio API (no files).

## Board textures (`boards/`)

The six textured boards (maple, marble, slate, leather, felt, metal) were made for this project: the material
photos were AI-generated and then cut into squares and tinted with a script. No third-party images.

## Board games (`js/games.js`, `css/games.css`)

Checkers, Connect 4, Tic-tac-toe, Dots & Boxes, Snakes & Ladders and Ludo, their AIs, board drawings and
sounds were all written for this project and are covered by the project's MIT + attribution licence.
The games themselves are traditional and not owned by anyone.

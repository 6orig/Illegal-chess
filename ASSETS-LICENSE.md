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
[Eclipse Mosquitto](https://test.mosquitto.org/) (`test.mosquitto.org`). They are used at the same time,
so the game keeps working if one of them is down. These are public test services, so anyone who knows a
room code could read that room's moves. Nothing personal is sent except the name you type.
`js/mqtt-lite.js` is a small MQTT client written for this project.

## Fonts for the Nothing design (`fonts/doto-*`, `fonts/space-mono-*`)

| Font | Source | License |
| --- | --- | --- |
| Doto | [The Doto Project Authors](https://github.com/oliverlalan/Doto) via @fontsource/doto | [SIL OFL 1.1](https://openfontlicense.org) |
| Space Mono | Colophon Foundry / Google Fonts via @fontsource/space-mono | [SIL OFL 1.1](https://openfontlicense.org) |

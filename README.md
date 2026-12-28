# Family Games Night

A self-hosted, browser-based party game for family and friends. Run the game on a TV, use the host page to control rounds and scores, and let players join from phones to buzz in, vote, and submit answers.

The game collection mixes trivia and classic party games with South African music, brands, and landmarks, plus phone-based party rounds, chaos games, and Mzansi dance challenges.

## Run locally

Requirements: Node.js 18 or newer.

```sh
npm install
npm start
```

Open the TV screen at `http://localhost:3000/`. The server prints the host-remote and player-buzzer addresses; phones must use the same Wi-Fi or LAN as the computer running the server. On Windows, `Family Games Night.bat` provides start, stop, and restart options.

Use **Restart Night** in the TV header to clear scores and round progress while keeping the configured teams. Players joining from the buzzer page mid-game receive the current team list.

## Run checks

```sh
npm test
```

The smoke test checks game data and assets, HTTP routes and QR generation, host game wiring, phone voting, and buzzer relay behavior.

## Project layout

- `public/` — TV, host, and buzzer pages, browser JavaScript, styles, and images
- `src/` — HTTP and WebSocket server
- `data/` — game data served to the browser
- `scripts/` — smoke tests and data/image-pack maintenance tools
- `dist/` — generated packs and archives, excluded from Git

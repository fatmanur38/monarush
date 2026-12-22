# MonaRush

**[Play in your browser](https://monarush.vercel.app/) · [Check multiplayer](https://monarush.vercel.app/?check=1) · [Inspect a testnet round](docs/MONAD-LAUNCH.md)**

[![MonaRush cover art showing a yellow taxi and a white sedan racing through Kayseri](assets/monarush-cover.jpg)](https://monarush.vercel.app/)

We wanted to race our friends through the streets we walk every day. Our first course starts on İstasyon Caddesi, cuts through Cumhuriyet Meydanı and heads toward Forum Kayseri.

It’s a 250-metre sprint for **2–10 players** (up to 4 on Monad Testnet). You have 200 MKR to spend before the lights go out. Do you buy more nitro or keep a shield for the first bend? You can plant a mine there yourself, but you’ll have to remember where you put it. **Your own traps can hit you.**

## Race a friend

The interface is in Turkish. For a first race, open [MonaRush](https://monarush.vercel.app/) on two computers and pick **Hızlı yarış** on both. This mode runs online without a wallet.

1. Enter your names. One player selects **Yarış oluştur** and shares the eight-character code. The other selects **Yarışa katıl** and enters it.
2. Spend up to **200 MKR** on upgrades and equipment. Pick a trap, a preferred spot and a different backup spot. Mark yourself ready so the host can lock the round.
3. Drive through all six gates in order. Three pickup boxes sit along the route. If you miss a gate, turn back and cross it going forward.
4. At the results screen the host can start a rematch. Try swapping strategies and keeping the same cars.

| Action | Key |
| --- | --- |
| Accelerate, brake or reverse | W / S |
| Steer | A / D |
| Handbrake | Space |
| Use a pickup | F |
| Bomb / shield | 1 / 2 |
| Nitro | Shift |
| Look behind | C |
| Horn / flash headlights | H / L |

**Just exploring?** Choose **Birlikte sür** for a two-player free drive. Use **Konuma git** to jump to another street or choose a destination on the globe. Free driving works beyond Kayseri. Competitive races currently use one [fixed course](server/route.mjs).

| Cumhuriyet Meydanı from above | Street-level driving |
| :---: | :---: |
| ![The square, castle gardens and tram line](assets/kayseri-meydan-havadan.jpg) | ![View toward the clock tower](assets/kayseri-meydan.jpg) |

## What happens when two drivers pick the same spot?

In [testnet round 2](contracts/deployments/round-v2-1797683951795.json), both drivers picked **slot 4**. One wanted to plant a mine. The other wanted to put up a barrier.

| Driver | Equipment and upgrades | Spent | Where the trap landed |
| --- | --- | ---: | --- |
| A | Engine, turbo, one bomb, two nitro charges | 200 MKR | Mine in slot 4 |
| B | Armor, tires, two shields | 160 MKR | Barrier in backup slot 14 |

In **Monad Testnet** mode, both players first submit a commitment that hides their choices. Once the commitment window closes, they reveal their plans. The contract checks each plan against its commitment, enforces the budget and resolves placements while keeping a path open. The server checks the resulting layout before the countdown.

[Open the round](https://testnet.monadscan.com/tx/0xd0aa66facfc5de2e219e7c0557725f86d579be46b1fa688b75b59aecd0c3a2a4) · [See the resolution](https://testnet.monadscan.com/tx/0xf34295a9f76813dfface2db6517ae24d77a563e7458aa8fca3e39c519a14a15a) · [All six receipts](docs/MONAD-LAUNCH.md)

**MKR resets each race.** It’s a non-transferable strategy budget. Buying a car gives you the same 200 MKR as everyone else. Test MON pays for network fees, the yellow taxi and billboard rentals.

### Run a testnet round

Each player needs a separate wallet with test MON on **Monad Testnet (10143)**. Choose **Monad Testnet** before joining and prepare your choices before the host opens the round. Both drivers should confirm in parallel. You have **20 seconds to commit** and **10 seconds to reveal**. One participant then submits the resolution.

| Contract | What it records | Testnet address |
| --- | --- | --- |
| RaceRoomV2 | Commitments, revealed strategies, budgets and trap placements | [`0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324`](https://testnet.monadscan.com/address/0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324) |
| VehicleGarage | Which wallet owns the [yellow taxi](docs/VEHICLE-MARKET.md) | [`0x9a0f0473027e7852558dde80cba5b2531d183f00`](https://testnet.monadscan.com/address/0x9a0f0473027e7852558dde80cba5b2531d183f00) |
| BillboardMarket | One-day rentals for three [trackside billboards](docs/BILLBOARD-MARKET.md) | [`0x50733b900801bf09efe41452005f58788d5b6b19`](https://testnet.monadscan.com/address/0x50733b900801bf09efe41452005f58788d5b6b19) |

## Run locally

Use Node.js 22.23.5, npm and a browser with WebGL. The map needs an internet connection. Quick Race runs without a wallet or contract deployment.

```bash
git clone https://github.com/fatmanur38/monarush.git
cd monarush
npm ci
npm --prefix contracts ci
npm run dev
```

Open the URL printed by Vite. For a second computer on the same network, run `npm run dev -- --host 0.0.0.0` and open the network URL on both devices.

```bash
npm run lint
npm test          # Builds the game first, then runs the Node tests
npm start         # Serves the build and WebSocket rooms on port 3000 by default
```

For Solidity tests and wallet setup, see the [contract guide](contracts/README.md) and [testnet setup](docs/MONAD-TESTNET.md).

## Where the race runs

- **Browser** — React and TypeScript handle the lobby and garage. MapLibre and Three.js draw the streets and vehicles. [Driving physics](src/lib/drivePhysics.ts) run locally.
- **Room server** — [Node and WebSockets](server/rooms.mjs) relay car positions. The [race server](server/race.mjs) checks gate crossings, awards pickups and records finishes. Rooms live in memory. A restart clears them.
- **Monad** — The testnet contracts settle pre-race decisions and purchases. The contract binds the slot layout. Road geometry, steering and finish times stay off-chain.

For a split deployment, point `VITE_MULTIPLAYER_URL` at the server’s secure `/multiplayer` endpoint and allow the frontend origin on the server. Run one room server instance. See the [deployment guide](docs/DEPLOYMENT.md) for Vercel and Render.

## Credits

Built by **Fatmanur Ergen** and **Hayrullah Oruç** for Monad Blitz Kayseri.

We started with an existing OpenWorld build that already had free driving, Kayseri scenery and two-player rooms. For MonaRush we added competitive races, the strategy system, traps and pickups, and the three Monad contracts above.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. The Toyota Corolla E170 is adapted from [Blender Boy’s model](https://sketchfab.com/3d-models/toyota-corolla-e170-2017-d87af59849814c5cb35a0c233f2c2f19) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [free driving, model changes and full data credits](FREE-DRIVE.md).

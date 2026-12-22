# Kayseri Meydan sprint · WebSocket integration with rulesVersion 2

The example files show legacy packets. See [V2 economy](../docs/MKR-CONTRACTS.md) for current fields. Connect to the same origin at `/multiplayer`. [race-examples.json](race-examples.json) contains full JSON messages keyed by the example names below. Send one value at a time, never the outer object. These are snapshots of different phases, not a replay script. IDs, signature, wallets, salt, transaction hashes and timestamps are illustrative. Never reuse the example salt. [layout.json](layout.json) is a separate four-seat fixture.

## Join and identity

| Example | Direction | Contract |
| --- | --- | --- |
| createLocal, createTestnet | client → server | `join`, create=true, race=true, name, state and explicit mode. Display **YEREL SİMÜLASYON** for local. Testnet requires server MONAD_CONTRACT. |
| join | client → server | Send the eight-digit hex room code, name, race=true and desired mode. Change the example mode to testnet for a testnet room. A mismatched explicit mode fails. |
| welcome | server → client | Save id and room. players contains names and poses. Track joined.player, state.id/state.state and left.id for peer changes. |
| state | client → server | Send at 10 Hz. lng/lat in degrees, heading clockwise from north and wheelAngle in radians, signed speed in m/s, boolean braking. |

Join within 5 s. Names are trimmed to 24 characters. At most ten seats before lock, four in a testnet room (contract limit). A rejected join sends `{"type":"error","message":"…"}` and closes. Creating without race=true uses the free drive path, also ten seats. Legacy race creation defaults to local when mode is absent. Joining without mode inherits the room mode. Always compare race:lobby.mode to the requested mode. Never reconnect in local mode after a testnet failure.

`ping {t}` returns `pong {t}` to the sender. `bump {to,dx,dy,v,spin}` tells one other player that the sender's car hit theirs: dx/dy is the velocity change in m/s (east, north), v the resulting speed along it, spin in rad/s clockwise. The server forwards `bump` without `to` only to the target, within 60 m, at most every 80 ms and, in a race room, only while both are racing.

The ordinary join, welcome, state, ping and bump messages have no race envelope. Every race:* packet has version 1, a numeric socket roundId from the latest race:lobby (initially 0) and a unique eventId string of 1–64 characters. Use a new UUID per request. Wrong rounds and duplicates are ignored. Budget 1024 event IDs per seat per round, 4096 bytes per packet and 45 messages/s including poses. The server derives the actor from the socket.

## Lobby and private choices

| Example | Direction | Contract |
| --- | --- | --- |
| lobby | server → room | race:lobby carries rulesVersion=2, phase, mode, trackId, trackHash, challenge, players, deadline and serverNowMs. Testnet includes the public contract address in contract. wallet, createdHash and chainRoundId appear when known. Verify createdHash against the Created receipt and the configured address. Keep names from welcome/joined. First connected seat is host. |
| wallet | client → server | Testnet only. race:wallet sends the address and personal_sign signature over UTF-8 `MONARUSH <challenge> <welcome.id>` with single spaces. Wait for the wallet to appear in the seat list. |
| ready | client → server | race:ready sets ready=true or false for the matching trackId. |
| lockLocal, lockTestnet | host → server | race:lock requires at least 2 ready players. Testnet also requires all wallets and the createRound transaction hash. |
| commit | client → server | Local race:commit sends only the digest in phase commit. |
| reveal | client → server | Local race:reveal sends trapType, primarySlot, fallbackSlot, strategy and salt in phase reveal. |
| resolved | client → server | Testnet race:resolved sends the resolve transaction hash in phase resolving. |
| verificationFailed | server → room | race:verificationFailed identifies the requesting player. Show the error, check receipts, and retry with a fresh eventId only in the correct phase. Invalid requests can also be ignored. Wait for authoritative state. |

Times are Unix milliseconds on the socket, including deadline (null without timer). Estimate server time from serverNowMs and elapsed monotonic time. Phases are lobby → commit → reveal → resolving → countdown → racing → finished. Cancellation can skip phases. Start no timer from a button click.

**Local.** Commit ends as soon as every active seat has sent its digest, after 8 s at the latest. Reveal lasts up to 10 s and resolves early when all active choices verify. Generate a random 32-byte salt locally. Hash the UTF-8 bytes of compact `JSON.stringify([2,roundId,trackHash,welcome.id,engine,turbo,tires,armor,bombs,nitros,shields,trapType,primarySlot,fallbackSlot,salt])` with SHA-256. Reveal the ten integer fields as a nested strategy. Its last three fields must match the outer choice. A legacy local reveal without strategy uses the original digest `[roundId,trackHash,welcome.id,trapType,primarySlot,fallbackSlot,salt]` and buys only the trap. Encode salt and digest as lowercase 0x-prefixed 64 hex digits. Keep salt private until reveal. Missing reveals are DNF. Fewer than two active reveals cancel the round.

**Testnet.** Follow the [wallet and receipt handoff](../contracts/README.md). Host sends createRound with lobby wallets in order, then lockTestnet. Socket roundId and contract chainRoundId are independent, including when either is zero. Verify the Created receipt, ordered participants, rules and track. Use commitmentV2 and v2Abi from contracts/adapter.mjs with RaceRoomV2. Both ends require version 2. The contract reveal takes the entire StrategyV1 tuple. Socket race:commit and race:reveal are ignored in testnet. Read commitments and revealedChoices from getRound. Lobby flags alone do not report on-chain progress. Contract deadlines are in seconds. Allow for finality and wallet delays. After reveal deadline, any participant can resolve and submit resolved within the 60 s verification window. Never synthesize a layout on failure.

## Layout, driving and results

| Example | Direction | Contract |
| --- | --- | --- |
| layoutLocal, layoutTestnet | server → room | race:layout includes mode, trackHash, placements, strategies, mkrBalances, energy balances by socket ID and txHash (null locally). Testnet includes chainRoundId. Map chain seat indices to lobby IDs. |
| ack | client → server | race:ack only after matching trackHash and mode. On testnet verify finalized Resolved receipt and read layout, energies, round and choices independently. Slot zero means no placement. All active players must ack within 15 s of layout. |
| start | server → room | race:start gives startsAtMs and serverNowMs. Place cars at the start and freeze controls for the 3 s countdown. Lobby spawn positions can be too far back. |
| pickup, box | client → server, server → room | race:pickup requests one boxId within 6 m with an empty inventory. First accepted pickup triggers race:box. Hide until respawnsAtMs (8 s). |
| inventory | server → room | race:inventory carries playerId, stock (bombs, nitros, shields), item (null or itemId and kind), energy, shield and nitroAt (earliest paid nitro time). Track state by playerId. |
| use, nitro | client → server | F sends race:use with the current itemId. Use "loadout:bomb" or "loadout:shield" for purchased stock. Shift sends "nitro" (one purchased nitro first, otherwise 15 energy, shared 5 s cooldown). Both use and pickup require an accepted pose less than 500 ms old. |
| effect | server → room | Apply race:effect once to targetId until endsAtMs. Kinds are mine, ice, barrier, bomb, nitro and absorbed. Shield absorbs one non-nitro hit. Armor shortens negative effects by 25%. Box kinds are bomb (others within 20 m), shield and boost (free 2 s nitro). |
| progress | server → room | race:progress gives playerId, nextGate and elapsedMs. Do not submit client progress or finish claims. |
| finish | server → room | race:finish reason is complete, timeout (180 s) or cancelled. standings lists finishers by server arrival, then DNF entries. Disconnects during racing count as DNF. |
| rematch | host → server | race:rematch uses the finished roundId. Clear choices, timers, inventory and wallet proofs. Wait for a new lobby with incremented roundId and fresh challenge. |

## Fixed geometry and gate semantics

[track.json](track.json) is the common track, derived from public/kayseri-centre.json © OpenStreetMap contributors, ODbL. SHA-256 of compact JSON in file key order gives `0x3e2aa6ab4c40dc559cb9c59cda4fab74c6372abe5bc425080da5304edbc9448f`. The hash identifies the legacy strategy layout. The physical route is off-chain. Use point and frame in [route.mjs](route.mjs) for the İstasyon–Meydan sprint toward Forum.

Gates 1–6 lie at 0, 50, 100, 150, 200 and 250 m. Box IDs 0–2 index boxes. slotId = 3 × (gateId − 1) + area, area 0–2 indexes offsets. Choose distinct primary and fallback integers 3–14. Start and finish are protected. Trap types 1 mine, 2 ice, 3 barrier cost 10, 15, 20 from 100 only on placement. Own traps apply too.

**nextGate is the 1-based ID of the next required gate.** Initially 1. The first accepted racing pose counts gate 1 exactly once, on either side of the line, and emits 2. Spawn within 8 m of start (seats 5–10: of their own grid place, rows of two 4.5 m apart) and at most 5 m laterally. Movement credit starts at 5 m, accrues at the verified speed limit divided by 1000 per ms and caps at 45 m. The limit in m/s is min(150, 500/3.6 + 3 × engine + (boost active ? 2 × turbo : 0)). Rejected poses consume no credit and never advance progress. Each subsequent forward crossing of the required gate within ±5 m emits 3, 4, 5, 6 and finally 7. **6 means approach the finish. Only 7 means finished.** A teleport to the last checkpoint can exceed movement credit. There is no server-side recovery message in v1.

### Drawn tracks

The creator of a local race may add `track: {path, name}` to `join`. path is 2–200 points `[x, y]` in metres east and north of track.origin. cleanPath in [route.mjs](route.mjs) rounds it to 0.1 m and rejects paths outside the modelled centre, shorter than 250 m, longer than 3 km or doubling back. The server answers `Pist geçersiz. Yeniden çiz.` and closes. Testnet rooms refuse a track because the contract knows the standard one only.

race:lobby then repeats the cleaned `track`, with trackId `custom` and trackHash = SHA-256 of compact `{"trackId":"custom","path":…}`. Clients rebuild the course with layCourse(path) and must get the same hash. Gates stand about 110 m apart (at least 6), so nextGate runs up to the gate count plus one. race:progress carries `done: true` at the finish on every track. Trap slots stay 3–14 on four of the gates (`rows`). A gate counts within 14 m of its centre. The time limit is 180 s or the length at 6 m/s, whichever is longer. A rematch keeps the track.

Testnet verification failures include the submitted txHash when valid and a reason.
For retry (RPC, finality or busy) and roster changes, keep the proof for its ordered
wallet list. Resubmit only the proof with a fresh eventId. For expired (verified
commit deadline passed) or invalid (unusable proof), discard only the matching
create proof. A new createRound always requires another explicit wallet action.

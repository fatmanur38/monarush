# Sivas v1

Use join with create=true and race=true for four seats. Keep ordinary join and state poses. Read track.json (Sivas Bulvarı segment derived from public/kayseri-centre.json © OpenStreetMap contributors, ODbL). Distances in metres east/north from origin, 111320 per degree latitude, longitude scaled by cos(origin latitude). Gates and boxes are distances along direction from startMeters. Offset positive left. Gate IDs 1–6, box IDs 0–2, slotId = 3*(gateId-1)+area (0–2), gates 1 and 6 protected. Trap types 1 mine, 2 ice, 3 barrier. Track hash is SHA256 of compact JSON in file key order.

Every race message includes version 1, type, numeric roundId from race:lobby and unique string eventId. Times are Unix milliseconds. Local mode must show YEREL SİMÜLASYON.

- race:ready {ready,trackId}, first seat sends race:lock when all ready.
- race:lobby {phase,players,trackId,deadline,serverNowMs} on transitions.
- Local race:commit {digest} then race:reveal {trapType,primarySlot,fallbackSlot,salt}. SHA256 hex with 0x prefix of JSON.stringify([roundId,trackHash,playerId,trapType,primarySlot,fallbackSlot,salt]), random 32 byte hex salt with 0x. Never send salt before reveal. Contract mode uses ABI instead.
- Check race:layout (see layout.json), send race:ack {trackHash} only after verification. Spawn at startMeters. race:start {startsAtMs,serverNowMs}.
- race:pickup {boxId}, race:use {itemId} or itemId "nitro" for Shift. Listen to race:inventory, race:effect, race:progress and race:finish per docs/ARCHITECTURE.md. Host sends race:rematch after finished.

race:box carries boxId, playerId and respawnsAtMs. race:inventory carries playerId, energy, shield, nitroAt and item (null or {itemId,kind}). Kinds are bomb, shield and boost. race:effect may carry mine, ice, barrier, absorbed, bomb or nitro. Send state at 10 Hz, first racing pose within 8 m of the start. nextGate is the 1-based ID of the next required gate. It starts at 1. The first accepted racing pose (within 8 m of start, lateral offset at most 5 m, movement credit applies) counts gate 1 once and emits nextGate 2. Forward crossings of gates 2–6 emit 3–7. Only 7 means finished. Results are ordered by server arrival with DNF entries last. See ../contracts/README.md for testnet messages and receipt checks.

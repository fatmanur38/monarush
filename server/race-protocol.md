# Sivas v1

Use join with create=true and race=true for four seats. Keep ordinary join and state poses. Read track.json (Sivas Bulvarı segment derived from public/kayseri-centre.json © OpenStreetMap contributors, ODbL). Distances in metres east/north from origin, 111320 per degree latitude, longitude scaled by cos(origin latitude). Gates and boxes are distances along direction from startMeters. Offset positive left. Gate IDs 1–6, box IDs 0–2, slotId = 3*(gateId-1)+area (0–2), gates 1 and 6 protected. Trap types 1 mine, 2 ice, 3 barrier. Track hash is SHA256 of compact JSON in file key order.

Every race message includes version 1, type, numeric roundId from race:lobby and unique string eventId. Times are Unix milliseconds. Local mode must show YEREL SİMÜLASYON.

- race:ready {ready,trackId}, first seat sends race:lock when all ready.
- race:lobby {phase,players,trackId,deadline,serverNowMs} on transitions.
- Local race:commit {digest} then race:reveal {trapType,primarySlot,fallbackSlot,salt}. SHA256 hex with 0x prefix of JSON.stringify([roundId,trackHash,playerId,trapType,primarySlot,fallbackSlot,salt]), random 32 byte hex salt with 0x. Never send salt before reveal. Contract mode uses ABI instead.
- Check race:layout (see layout.json), send race:ack {trackHash} only after verification. Spawn at startMeters. race:start {startsAtMs,serverNowMs}.
- race:pickup {boxId}, race:use {itemId} or itemId "nitro" for Shift. Listen to race:inventory, race:effect, race:progress and race:finish per docs/ARCHITECTURE.md. Host sends race:rematch after finished.

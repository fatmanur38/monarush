# MONARUSH contracts

Use the [launch guide](../docs/MONAD-LAUNCH.md) for RaceRoomV2, VehicleGarage and BillboardMarket. The legacy script/Deploy.s.sol and verify-deploy.mjs target RaceRoom V1. Keep V1 records separate.

## Local regression tests

From contracts/ run npm ci, forge test --gas-report, then node smoke.mjs. Smoke launches disposable Anvil on localhost port 18547 and exercises four accounts, compares the contract layout and energy with server/chaos.mjs and reports gas and two-confirmation wall time. No testnet keys required. The fixed graph and track hash in src/ChaosEngine.sol correspond to server/track.json. Any track edit requires a new hash, contract, fixture and client release. Refresh RaceRoom.abi.json after building with

```sh
node -e 'console.log(JSON.stringify(require("./out/RaceRoom.sol/RaceRoom.json").abi,null,2))' > RaceRoom.abi.json
```

## Browser handoff

Import adapter and commitmentV2 from contracts/adapter.mjs. Pass the public contract address to adapter(address, undefined, false, 2). Use a viem wallet client with a selected account, injected wallet provider and chain 10143. Every write requires approval. Do not export wallet keys.

1. Create a room with race=true and mode="testnet". Sign the exact UTF-8 message "MONARUSH " + lobby.challenge + " " + welcome.id with personal_sign. Send race:wallet with wallet address and signature. Wait for lobby.players to show the correct wallets. Send race:ready. Every race message uses the socket roundId, independent from chainRoundId.
2. Host calls api.write(wallet,'createRound',[players.map(p=>p.wallet)]) in lobby order, then race:lock with txHash set to the returned hash. The server checks finalized Created and immutable metadata. Verify api.read(chainRoundId) against lobby seats, rules and track before committing.
3. Use commitmentV2(api.chainId,address,chainRoundId,trackHash,wallet.account.address,strategy) once per round. Keep strategy and returned salt in memory. Call api.write(wallet,'commit',[BigInt(chainRoundId),digest]) within 20 seconds of creation. During the next 10 seconds use api.write(wallet,'reveal',[BigInt(chainRoundId),strategy,salt]). Clear secrets after use. Read chain state for commit/reveal flags. Never send these choices through the testnet room socket.
4. After reveal deadline any player can call api.write(wallet,'resolve',[BigInt(chainRoundId)]) and send race:resolved with txHash in resolving. Retry race:resolved with a fresh eventId on race:verificationFailed after finality. After 60 seconds the room cancels. Missing reveals are DNF. Check api.receipt(txHash,'Resolved') and api.read(chainRoundId) against race:layout before race:ack. Zero slot means no placement. Only server timing determines finishing order.

Local development follows server/race-protocol.md. A network failure never selects local mode.

## V1 timing regression fixtures

The server follows the contract deadlines. Commit must be included before creation +20 s. Reveal must be included from +20 s inclusive to +30 s exclusive. A wallet click does not guarantee inclusion. Room creation confirmation, finality and server receipt verification all consume commit time. Late lock receipts cannot open a new window. The 60 s resolving timeout and 15 s layout acknowledgement timeout are separate.

Run `forge test --match-test 'test(Two|Four)'` in contracts. These are synthetic block timestamps with a 3 s initial lock delay and serial approvals. Each step includes signing, RPC and inclusion. Reveal steps start at the commit deadline.

| Seats | Commit step | Reveal step | Revealed | Outcome |
|---|---|---|---|---|
| 2 | 8 s | 4 s | 2 | Last commit at +19 s |
| 2 | 5 s | 5 s | 1 | Second reveal at +30 s rejected, cancelled |
| 4 | 4 s | 2 s | 4 | All accepted |
| 4 | 5 s | 2 s | 3 | Fourth commit at +23 s rejected |
| 4 | 4 s | 4 s | 2 | Last two reveals missed, DNF |

Do not rely on 20/10 for manual approvals. Prepare choices before lock and use independent wallets in parallel. Display remaining time from chain deadlines, refresh block time before reveal simulation, and reserve room for inclusion. For a future deployment with manual wallets, trial 60/45 s and measure receipt percentiles before choosing constants. The current contract still uses 20/10. Anvil smoke uses parallel unlocked accounts and advances block time. It cannot measure human approval latency.

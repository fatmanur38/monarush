# RaceRoom v1

From contracts/ run npm ci, forge test --gas-report, then node smoke.mjs. Smoke launches disposable Anvil on localhost port 18547 and exercises four accounts, compares the contract layout and energy with server/chaos.mjs and reports gas and two-confirmation wall time. No testnet keys required. The fixed graph and track hash in src/ChaosEngine.sol correspond to server/track.json. Any track edit requires a new hash, contract, fixture and client release. Refresh RaceRoom.abi.json after building with

```sh
node -e 'console.log(JSON.stringify(require("./out/RaceRoom.sol/RaceRoom.json").abi,null,2))' > RaceRoom.abi.json
```

## Testnet deployment

Use a funded test-only encrypted Foundry account named monarush. Check [Monad network settings](https://docs.monad.xyz/developer-essentials/testnet) before broadcast. Use a private server environment for custom RPC endpoints. No secrets in Vite settings.

```sh
export MONAD_RPC_URL=https://testnet-rpc.monad.xyz
test "$(cast chain-id --rpc-url "$MONAD_RPC_URL")" = 10143 &&
forge script script/Deploy.s.sol:Deploy --rpc-url "$MONAD_RPC_URL" --account monarush --broadcast
```

Verify deployed code and set MONAD_CONTRACT to its address on the game server. Supply the same public address to the browser adapter. For production install both root and contracts npm dependencies. No address is bundled. Preserve transaction links under https://testnet.monadscan.com/tx/ and record receipt gasUsed and elapsedMs from write. Anvil measurements do not estimate Monad throughput.

## Browser handoff

Import adapter and commitment from contracts/adapter.mjs. Pass the public contract address to adapter(address). Use a viem wallet client with a selected account, injected wallet provider and chain 10143. Every write requires approval. Do not export wallet keys.

1. Create a room with race=true and mode="testnet". Sign the exact UTF-8 message "MONARUSH " + lobby.challenge + " " + welcome.id with personal_sign. Send race:wallet with wallet address and signature. Wait for lobby.players to show the correct wallets. Send race:ready. Every race message uses the socket roundId, independent from chainRoundId.
2. Host calls api.write(wallet,'createRound',[players.map(p=>p.wallet)]) in lobby order, then race:lock with txHash set to the returned hash. The server checks finalized Created and immutable metadata. Verify api.read(chainRoundId) against lobby seats, rules and track before committing.
3. Use commitment(api.chainId,address,chainRoundId,trackHash,wallet.account.address,choice) once per round. Keep choice and returned salt in memory. Call api.write(wallet,'commit',[BigInt(chainRoundId),digest]) within 20 seconds of creation. During the next 10 seconds use api.write(wallet,'reveal',[BigInt(chainRoundId),choice,salt]). Clear secrets after use. Read chain state for commit/reveal flags. Never send these choices through the testnet room socket.
4. After reveal deadline any player can call api.write(wallet,'resolve',[BigInt(chainRoundId)]) and send race:resolved with txHash in resolving. Retry race:resolved with a fresh eventId on race:verificationFailed after finality. After 60 seconds the room cancels. Missing reveals are DNF. Check api.receipt(txHash,'Resolved') and api.read(chainRoundId) against race:layout before race:ack. Zero slot means no placement. Only server timing determines finishing order.

Local development follows server/race-protocol.md. A network failure never selects local mode.

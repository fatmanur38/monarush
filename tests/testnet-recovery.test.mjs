import test from 'node:test';
import assert from 'node:assert/strict';
import { Race } from '../server/race.mjs';
import { trackHash } from '../server/chaos.mjs';
import { Network } from '../src/race/network.ts';
import examples from '../server/race-examples.json' with { type: 'json' };

const first = '0x' + '11'.repeat(32),
  second = '0x' + '22'.repeat(32);
test('lock reports transient failures, invalid rounds and expired commit deadlines without advancing the lobby', async () => {
  const events = [],
    participants = ['A', 'B'];
  const race = new Race(
    new Map(participants.map((id) => [id, {}])),
    (p) => events.push(p),
    () => 20000,
  );
  const round = {
    trackHash,
    participants,
    rulesVersion: 1,
    status: 1,
    commitDeadline: 20n,
    revealDeadline: 30n,
  };
  let timeout = true;
  race.loadChain = async () => ({
    receipt: async () => {
      if (timeout) throw Error('RPC timeout');
      return { roundId: 0n };
    },
    read: async () => round,
  });
  for (const id of participants) {
    race.join(id);
    Object.assign(race.seats.get(id), { wallet: id, ready: true });
  }
  const lock = async (txHash = first) => {
    await race.handle('A', {
      type: 'race:lock',
      eventId: crypto.randomUUID(),
      version: 1,
      roundId: 0,
      txHash,
    });
    return events.at(-1);
  };
  assert.equal((await lock()).reason, 'retry');
  timeout = false;
  assert.equal((await lock()).reason, 'expired');
  assert.equal(events.at(-1).txHash, first);
  round.status = 0;
  assert.equal((await lock()).reason, 'retry');
  round.status = 2;
  assert.equal((await lock()).reason, 'invalid');
  round.status = 1;
  round.commitDeadline = 40n;
  round.trackHash = 'bad';
  assert.equal((await lock()).reason, 'invalid');
  round.trackHash = trackHash;
  assert.equal(race.phase, 'lobby');
  assert.equal((await lock(second)).phase, 'commit');
  assert.equal(race.createdHash, second);
});

function fixture() {
  const sent = [];
  let receive;
  const link = new Network(
    {
      listenRace(fn) {
        receive = fn;
        return () => {};
      },
      getSnapshot: () => ({ id: 'A', peers: [{ id: 'B' }] }),
      sendRace: (...args) => sent.push(args),
    },
    'testnet',
    'A',
  );
  const lobby = {
    ...examples.lobby,
    mode: 'testnet',
    players: examples.lobby.players.map((p) => ({ ...p, wallet: p.id })),
  };
  receive(lobby);
  let writes = 0;
  link.wallet = { create: async () => (++writes === 1 ? first : second) };
  link.prepare(true, { trapType: 1, primarySlot: 4, fallbackSlot: 7 });
  function fail(reason, txHash = first) {
    receive({
      type: 'race:verificationFailed',
      playerId: 'A',
      roundId: 0,
      eventId: crypto.randomUUID(),
      reason,
      txHash,
    });
  }
  return { link, sent, fail, writes: () => writes, receive, lobby };
}
test('only a matching terminal rejection unlocks a new explicit createRound', async () => {
  const { link, sent, fail, writes } = fixture();
  await Promise.all([link.action(), link.action()]);
  assert.equal(writes(), 1);
  fail('retry');
  await link.action();
  assert.equal(writes(), 1);
  assert.equal(sent.at(-1)[2].txHash, first);
  fail('expired');
  assert.match(link.read().error, /süre/i);
  assert.equal(writes(), 1);
  await link.action();
  assert.equal(writes(), 2);
  assert.equal(sent.at(-1)[2].txHash, second);
  fail('expired', first);
  fail('retry', second);
  await link.action();
  assert.equal(writes(), 2);
  link.close();
});

test('wallet failures leave actions retryable without exposing RPC payloads', async () => {
  const { link, writes } = fixture();
  const create = link.wallet.create;
  for (const [cause, expected] of [
    [{ code: 4001 }, /reddedildi/],
    [Error('Wrong wallet network'), /10143/],
    [Error('Cüzdan hesabı değişti.'), /Hesap değişti/],
    [Error('RPC timeout'), /RPC yanıt vermedi/],
  ]) {
    link.wallet.create = async () => {
      throw Error('private calldata', { cause });
    };
    await link.action();
    assert.match(link.read().error, expected);
    assert.doesNotMatch(link.read().error, /private/);
    assert.equal(link.mode, 'testnet');
    assert.ok(!link.read().busy);
    assert.equal(link.submitted, undefined);
  }
  link.wallet.create = create;
  await link.action();
  assert.equal(writes(), 1);
  assert.deepEqual(link.read().transactions, { [first]: 'createRound' });
  link.close();
});

test('waiting for server verification blocks duplicate lock packets and rematch clears transactions', async () => {
  const { link, sent, receive, lobby } = fixture();
  await link.action();
  await link.action();
  assert.equal(sent.filter(([, action]) => action === 'lock').length, 1);
  receive({
    ...lobby,
    eventId: 'commit',
    phase: 'commit',
    chainRoundId: 0,
    createdHash: first,
  });
  assert.equal(link.read().waitingUntil, undefined);
  let commits = 0;
  link.wallet.act = async () => {
    commits++;
    return second;
  };
  link.wallet.status = async () => {
    throw Error('timeout');
  };
  await link.action();
  await link.action();
  assert.equal(commits, 1);
  assert.equal(link.read().transactions[second], 'commit');
  receive({ ...lobby, eventId: 'rematch', challenge: 'new', roundId: 1 });
  assert.equal(link.read().transactions, undefined);
  assert.equal(link.submitted, undefined);
  link.close();
});

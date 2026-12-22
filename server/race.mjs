import { budget, cost, strategyOf, localPayload } from './strategy.mjs'
import { verifyRound } from './chain.mjs'
import { randomUUID, randomInt } from 'node:crypto'
import track from './track.json' with { type: 'json' }
import { solve, hash, valid, trackHash } from './chaos.mjs'

import { clears, frame, layCourse } from './route.mjs'
const { origin } = track
const hex = (v) => typeof v === 'string' && /^0x[0-9a-f]{64}$/.test(v)
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
function project({ lng, lat }) {
  return {
    x: (lng-origin[0])*111320*Math.cos(origin[1]*Math.PI/180),
    y: (lat-origin[1])*111320,
  }
}

export class Race {
  /** `custom` is a cleaned { path, name } drawn by the host. */
  constructor(players, send, now = Date.now, custom) {
    this.custom = custom
    this.course = layCourse(custom?.path)
    this.trackId = custom ? 'custom' : track.trackId
    this.trackHash = custom ? hash({ trackId: this.trackId, path: custom.path }) : trackHash
    this.players = players
    this.send = send
    this.now = now
    this.roundId = 0
    this.reset()
  }
  reset() {
    this.phase = 'lobby'
    this.deadline = null
    this.seats = new Map()
    this.respawn = []
    this.results = []
    this.layout = null
    this.createdHash = undefined
    this.chainRoundId = undefined
    this.pending = false
    this.challenge = randomUUID()
  }
  join(id) {
    this.seats.set(id, { id, ready: false, seen: new Set(), nextGate: 1 })
    this.sync()
  }
  emit(type, data) {
    this.send({
      version: 1,
      type: 'race:' + type,
      roundId: this.roundId,
      eventId: randomUUID(),
      ...data,
    })
  }
  sync() {
    const players = Array.from(this.seats.values(), (p) => ({
      id: p.id,
      ready: p.ready,
      wallet: p.wallet,
      committed: !!p.digest,
      revealed: !!p.choice,
      dnf: !!p.dnf,
    }))
    this.emit('lobby', {
      phase: this.phase,
      rulesVersion: 2,
      mode: this.loadChain ? 'testnet' : 'local',
      challenge: this.challenge,
      contract: this.loadChain ? process.env.MONAD_CONTRACT : undefined,
      createdHash: this.createdHash,
      chainRoundId: this.chainRoundId,
      players,
      trackId: this.trackId,
      trackHash: this.trackHash,
      track: this.custom,
      deadline: this.deadline,
      serverNowMs: this.now(),
    })
  }
  transition(phase, ms) {
    this.phase = phase
    this.deadline = ms ? this.now() + ms : null
    this.sync()
  }
  /** Cars collide only while both are still racing. */
  canTouch(a, b) {
    if (this.phase !== 'racing') return false
    return [a, b].every((id) => {
      const p = this.seats.get(id)
      return p && !p.dnf && !p.done
    })
  }
  active() {
    return [...this.seats.values()].filter((p) => !p.dnf && !p.done)
  }
  finish(reason) {
    this.transition('finished')
    this.emit('finish', {
      reason,
      standings: [
        ...this.results,
        ...[...this.seats.values()]
          .filter((p) => !p.done)
          .map((p) => ({ playerId: p.id, dnf: true })),
      ],
    })
  }
  leave(id) {
    const p = this.seats.get(id)
    if (!p) return
    if (this.phase === 'lobby') this.seats.delete(id)
    else if (!p.done) p.dnf = true
    this.sync()
    if (this.phase === 'racing') {
      if (!this.active().length) this.finish('complete')
    } else if (
      !['lobby', 'finished'].includes(this.phase) &&
      this.active().length < 2
    )
      this.finish('cancelled')
  }
  tick() {
    // Browsers seal their choice on their own. Once every seal is in, nobody
    // can change anything, so there is nothing left to wait for.
    if (
      !this.loadChain &&
      this.phase === 'commit' &&
      this.active().every((p) => p.digest)
    )
      return this.transition('reveal', 10000)
    if (!this.deadline || this.now() < this.deadline) return
    if (this.loadChain && this.phase === 'commit')
      return this.transition('reveal', Math.max(1, this.revealEnd - this.now()))
    if (this.loadChain && this.phase === 'reveal')
      return this.transition('resolving', 60000)
    switch (this.phase) {
      case 'commit':
        this.transition('reveal', 10000)
        break
      case 'reveal':
        this.resolve()
        break
      case 'countdown':
        this.transition('racing', this.course.timeLimit)
        break
      case 'racing':
        this.finish('timeout')
        break
      default:
        this.finish('cancelled')
    }
  }
  async chainAction(p, m, host) {
    const seats = this.seats
    const current = () => this.seats === seats && seats.get(p.id) === p
    const fail = (reason) => {
      if (current())
        this.emit('verificationFailed', {
          playerId: p.id,
          reason,
          txHash: hex(m.txHash) ? m.txHash : undefined,
        })
    }
    if (p.busy) return fail('retry')
    p.busy = true
    try {
      const api = await this.loadChain()
      if (!current()) return
      if (m.type === 'race:wallet' && this.phase === 'lobby' && !p.wallet) {
        const wallet = await api.authenticate(
          'MONARUSH ' + this.challenge + ' ' + p.id,
          m.wallet,
          m.signature,
        )
        if (
          !current() ||
          this.phase !== 'lobby' ||
          this.active().some((s) => s.wallet === wallet)
        )
          return
        p.wallet = wallet
        this.sync()
        return
      }
      const creating = m.type === 'race:lock'
      if (!hex(m.txHash)) return fail('invalid')
      if (this.pending) return fail('retry')
      const players = [...seats.values()]
      if (creating) {
        if (
          !host ||
          this.phase !== 'lobby' ||
          players.length < 2 ||
          !players.every((s) => s.ready && s.wallet)
        )
          return fail('roster')
      } else if (
        m.type !== 'race:resolved' ||
        this.phase !== 'resolving' ||
        this.layout
      )
        return
      this.pending = p
      const r = await verifyRound(api, m.txHash, players, this.chainRoundId)
      if (!current() || this.phase !== (creating ? 'lobby' : 'resolving'))
        return
      if (creating) {
        if (
          players.length !== seats.size ||
          !players.every((s) => s.ready && seats.get(s.id) === s)
        )
          return fail('roster')
        if (r.status !== 1) return fail('invalid')
        const remaining = Number(r.commitDeadline) * 1000 - this.now()
        if (remaining <= 0) return fail('expired')
        this.createdHash = m.txHash
        this.chainRoundId = r.id
        this.revealEnd = Number(r.revealDeadline) * 1000
        this.transition('commit', remaining)
      } else {
        if (r.status === 3) return this.finish('cancelled')
        if (r.status !== 2) return
        const placements = [],
          balances = {}
        players.forEach((s, i) => {
          const c = r.revealedChoices[i],
            { slot, energy } = r.resolvedLayout[i]
          if (!c.trapType) s.dnf = true
          else {
            s.choice = c
            if (r.rulesVersion === 2) s.strategy = r.strategies[i]
          }
          balances[s.id] = energy
          if (slot)
            placements.push({
              playerId: s.id,
              slotId: slot,
              trapType: c.trapType,
              primary: slot === c.primarySlot,
            })
        })
        this.resolve({
          trackHash,
          placements,
          balances,
          mode: 'testnet',
          txHash: m.txHash,
          chainRoundId: r.id,
        })
      }
    } catch (error) {
      fail(error?.code === 'INVALID_PROOF' ? 'invalid' : 'retry')
    } finally {
      p.busy = false
      if (this.pending === p) this.pending = false
    }
  }
  resolve(verified) {
    for (const p of this.seats.values()) if (!p.choice) p.dnf = true
    if (this.active().length < 2) return this.finish('cancelled')
    const choices = new Map(
      [...this.seats.values()]
        .filter((p) => p.choice)
        .map((p) => [p.id, p.choice]),
    )
    this.layout =
      verified ?? solve(this.roundId, [...this.seats.keys()], choices)
    const strategies = {},
      mkrBalances = {}
    for (const p of this.seats.values()) {
      if (p.strategy) strategies[p.id] = p.strategy
      mkrBalances[p.id] = p.strategy ? budget - cost(p.strategy) : 0
    }
    Object.assign(this.layout, { trackHash: this.trackHash, strategies, mkrBalances })
    for (const p of this.active()) {
      p.energy = this.layout.balances[p.id]
      const { bombs = 0, nitros = 0, shields = 0 } = p.strategy ?? {}
      p.stock = { bombs, nitros, shields }
    }
    this.transition('resolving', 15000)
    this.emit('layout', { mode: 'local', txHash: null, ...this.layout })
  }
  handle(id, m) {
    this.tick()
    const p = this.seats.get(id),
      now = this.now()
    if (
      !p ||
      m.version !== 1 ||
      m.roundId !== this.roundId ||
      typeof m.eventId !== 'string' ||
      !m.eventId.length ||
      m.eventId.length > 64 ||
      p.seen.has(m.eventId) ||
      p.seen.size >= 1024
    )
      return
    p.seen.add(m.eventId)
    const host = id === this.players.keys().next().value
    if (this.loadChain) {
      if (['race:commit', 'race:reveal'].includes(m.type)) return
      if (['race:wallet', 'race:lock', 'race:resolved'].includes(m.type))
        return this.chainAction(p, m, host)
    }
    if (this.phase === 'finished' && host && m.type === 'race:rematch') {
      this.roundId++
      this.reset()
      for (const key of this.players.keys()) this.join(key)
    } else if (this.phase === 'lobby') {
      if (
        m.type === 'race:ready' &&
        m.trackId === this.trackId &&
        typeof m.ready === 'boolean'
      ) {
        p.ready = m.ready
        this.sync()
      }
      if (
        m.type === 'race:lock' &&
        host &&
        this.seats.size >= 2 &&
        this.active().every((s) => s.ready)
      )
        this.transition('commit', 8000)
    } else if (p.dnf || p.done) return
    else if (
      this.phase === 'commit' &&
      m.type === 'race:commit' &&
      !p.digest &&
      hex(m.digest)
    ) {
      p.digest = m.digest
      this.sync()
    } else if (
      this.phase === 'reveal' &&
      m.type === 'race:reveal' &&
      !p.choice &&
      valid(m) &&
      hex(m.salt)
    ) {
      const { trapType, primarySlot, fallbackSlot, salt } = m
      let strategy
      try {
        strategy = strategyOf(m)
      } catch {
        return
      }
      // V1 local digests cannot grant any upgrades or equipment.
      const payload =
        m.strategy === undefined
          ? [
              this.roundId,
              this.trackHash,
              id,
              trapType,
              primarySlot,
              fallbackSlot,
              salt,
            ]
          : localPayload(this.roundId, this.trackHash, id, strategy, salt)
      if (hash(payload) !== p.digest) return
      p.strategy = strategy
      p.choice = { trapType, primarySlot, fallbackSlot }
      this.sync()
      if (this.active().every((s) => s.choice)) this.resolve()
    } else if (
      this.phase === 'resolving' &&
      this.layout &&
      m.type === 'race:ack' &&
      m.trackHash === this.trackHash
    ) {
      p.ack = true
      if (this.active().every((s) => s.ack)) {
        this.startsAtMs = now + 3000
        this.transition('countdown', 3000)
        for (const seat of this.active()) this.inventory(seat)
        this.emit('start', { startsAtMs: this.startsAtMs, serverNowMs: now })
      }
    } else if (this.phase === 'racing' && p.pos && now - p.at < 500) {
      this.equipment(p, m, now)
    }
  }
  inventory(p) {
    this.emit('inventory', {
      playerId: p.id,
      item: p.item ?? null,
      energy: p.energy,
      stock: { ...p.stock },
      shield: !!p.shield,
      nitroAt: p.nitroAt ?? 0,
    })
  }
  effect(actorId, target, effect, ms) {
    if (target.shield && effect !== 'nitro') {
      target.shield = false
      effect = 'absorbed'
      this.inventory(target)
    }
    if (effect === 'nitro') target.boostUntil = this.now() + ms
    else if (effect !== 'absorbed' && target.strategy?.armor) ms = (ms * 3) / 4
    this.emit('effect', {
      actorId,
      targetId: target.id,
      effect,
      endsAtMs: this.now() + ms,
    })
  }
  equipment(p, m, now) {
    const i = m.boxId
    if (
      m.type === 'race:pickup' &&
      !p.item &&
      Number.isInteger(i) &&
      i >= 0 &&
      i < this.course.boxMarks.length &&
      !(this.respawn[i] > now) &&
      distance(p.pos, this.course.at(this.course.boxMarks[i])) <= 6
    ) {
      this.respawn[i] = now + 8000
      p.item = {
        itemId: randomUUID(),
        kind: ['bomb', 'shield', 'boost'][randomInt(3)],
      }
      this.emit('box', {
        boxId: i,
        playerId: p.id,
        respawnsAtMs: this.respawn[i],
      })
    } else if (m.type === 'race:use') {
      if (m.itemId === 'nitro') {
        if (p.nitroAt > now) return
        if (p.stock.nitros > 0) p.stock.nitros--
        else if (p.energy >= 15) p.energy -= 15
        else return
        p.nitroAt = now + 5000
        this.effect(p.id, p, 'nitro', 2000)
      } else {
        let kind
        if (m.itemId === 'loadout:bomb' || m.itemId === 'loadout:shield') {
          kind = m.itemId === 'loadout:bomb' ? 'bomb' : 'shield'
          const key = kind === 'bomb' ? 'bombs' : 'shields'
          if (p.stock[key] <= 0 || (kind === 'shield' && p.shield)) return
          p.stock[key]--
        } else if (p.item && m.itemId === p.item.itemId) {
          kind = p.item.kind
          p.item = null
        } else return
        if (kind === 'shield') p.shield = true
        if (kind === 'boost') this.effect(p.id, p, 'nitro', 2000)
        if (kind === 'bomb')
          for (const t of this.active()) {
            if (t !== p && t.pos && distance(t.pos, p.pos) <= 20)
              this.effect(p.id, t, 'bomb', 1500)
          }
      }
    } else return
    this.inventory(p)
  }
  pose(id, state) {
    this.tick()
    if (this.phase !== 'racing') return true
    const p = this.seats.get(id)
    if (!p || p.dnf || p.done) return false
    const now = this.now(),
      pos = project(state)
    // Match drivePhysics. Turbo affects acceleration, not maximum speed.
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return false
    const limit = (500 / 3.6) * (1 + 0.08 * (p.strategy?.engine ?? 0))
    if (
      state.speed !== undefined &&
      (!Number.isFinite(state.speed) || Math.abs(state.speed) > limit)
    )
      return false
    // Rear rows start further back, so measure the first pose from the seat.
    const seat = [...this.seats.keys()].indexOf(id)
    const { at, grid, marks, rows, custom } = this.course
    const prev = p.pos ?? (seat < 4 && !custom ? at(0) : grid(seat))
    // Bounded distance credit absorbs packet jitter without a per-packet speed bonus.
    const credit = Math.min(
      45,
      (p.credit ?? 5) + (limit / 1000) * (now - (p.at ?? this.startsAtMs)),
    )
    const moved = distance(prev, pos)
    // The first sample is a spawn, not a segment crossing from a synthetic x=0.
    const spawn = !p.pos
    if (moved > credit || (spawn && (moved > 8 || Math.abs(frame(pos, prev).side) > 5)))
      return false
    p.credit = credit - moved
    p.at = now
    p.pos = pos
    const gate = at(marks[p.nextGate - 1])
    const a = frame(prev, gate), b = frame(pos, gate)
    if (spawn || clears(a, b, this.course)) {
      const crossed = !spawn && a.along < 0
      const y = crossed ? a.side - (b.side-a.side)*a.along/(b.along-a.along) : b.side
      for (const trap of this.layout.placements) {
        if (
          rows[Math.floor(trap.slotId / 3) - 1] === p.nextGate - 1 &&
          Math.abs(y - track.offsets[trap.slotId % 3]) <= 1.5
        )
          this.effect(
            trap.playerId,
            p,
            ['', 'mine', 'ice', 'barrier'][trap.trapType],
            1500,
          )
      }
      const result = { playerId: id, elapsedMs: now - this.startsAtMs }
      const done = ++p.nextGate > marks.length
      this.emit('progress', { ...result, nextGate: p.nextGate, done })
      if (done) {
        p.done = true
        this.results.push(result)
        if (!this.active().length) this.finish('complete')
      }
    }
    return true
  }
}

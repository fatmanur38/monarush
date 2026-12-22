import { traps as types, type Layout } from '../adapter.ts';
import {
  localPosition,
  crosses,
  relative,
  standard,
  type Course,
  type Pos,
} from '../track.ts';
import type { LocalBus } from '../local';
import type { BikeState } from '../../lib/BikeController';
import { MAX_SPEED } from '../../lib/drivePhysics.ts';

function nearBox(s: BikeState, box: Pos) {
  const { along, side } = relative(s, box);
  return Math.hypot(along, side) <= 6;
}
export function equipment(
  link: LocalBus,
  layout: Layout,
  s: BikeState,
  { boxes, slots }: Course = standard,
) {
  const available = boxes.map(() => 0);
  const traps = layout.placements.map((t) => ({
    ...slots.find((p) => p.slotId === t.slotId)!,
    kind: types[t.trapType].name,
    active: true,
  }));
  const items = ['Kalkan', 'Bomba', 'Nitro'];
  let item = '',
    shield = false,
    energy = layout.balances[link.id],
    boost = 0,
    cooldown = 0,
    ice = 0,
    slow = 0,
    last = 0,
    notice = '',
    until = 0,
    used = 0;
  const host = !link.peer || link.id < link.peer;
  const say = (text: string) => {
    notice = text;
    until = Date.now() + 1600;
  };
  function impact(kind: string) {
    if (shield) {
      shield = false;
      say('Kalkan korudu');
      return;
    }
    say(kind + '!');
    if (kind === 'Buz') ice = Date.now() + 1200;
    else {
      s.speed *= kind === 'Bariyer' ? 0.1 : 0.38;
      slow = Date.now() + 700;
    }
  }
  function pickup(i: number, remote: boolean) {
    const now = Date.now();
    if (available[i] > now) return;
    available[i] = now + 8000;
    link.send({
      type: 'race:effect',
      effect: remote ? 'grant' : 'taken',
      boxId: i,
      endsAtMs: available[i],
    });
    if (!remote) {
      item = items[i % items.length];
      say(item + ' aldın');
    }
  }
  const off = link.listen((e) => {
    if (e.type === 'race:pickup' && host && e.boxId !== undefined)
      pickup(e.boxId, true);
    if (e.type !== 'race:effect') return;
    if (e.boxId !== undefined && e.endsAtMs) {
      available[e.boxId] = e.endsAtMs;
      if (e.effect === 'grant' && !item) {
        item = items[e.boxId % items.length];
        say(item + ' aldın');
      }
    }
    if (e.position && e.effect) {
      if (e.effect === 'Bomba') {
        const { along, side } = relative(s, e.position);
        if (Math.hypot(along, side) < 35) impact('Bomba');
      }
    }
  });
  function key(code: string) {
    const now = Date.now();
    if (code.startsWith('Shift')) {
      if (now < cooldown || energy < 15) {
        say(energy < 15 ? 'Enerji yetersiz' : 'Nitro doluyor');
        return;
      }
      energy -= 15;
      cooldown = now + 5000;
      boost = now + 2000;
      say('Nitro');
    }
    if (code !== 'KeyF' || !item) return;
    if (item === 'Kalkan') shield = true;
    else if (item === 'Nitro') boost = now + 2000;
    else {
      const position = localPosition(s);
      link.send({ type: 'race:effect', effect: item, position });
    }
    say(item + ' kullanıldı');
    used++;
    item = '';
  }
  function move(prev: BikeState, now: number) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (now < boost) s.speed = Math.min(MAX_SPEED, s.speed + 17 * dt);
    if (now < ice) s.slip = 0.22;
    if (now < slow) s.speed *= Math.exp(-dt);
    for (const t of traps) {
      if (t.active && crosses(relative(prev, t), relative(s, t), 1.5)) {
        t.active = false;
        impact(t.kind);
      }
    }
    if (!item)
      boxes.forEach((box, i) => {
        if (now >= available[i] && nearBox(s, box)) {
          if (host) pickup(i, false);
          else link.send({ type: 'race:pickup', boxId: i });
        }
      });
  }
  return {
    move,
    key,
    available,
    traps,
    off,
    read: (now: number) => ({
      item,
      energy,
      shield,
      used,
      boost: now < boost,
      notice: now < until ? notice : '',
      wait: Math.max(0, Math.ceil((cooldown - now) / 1000)),
    }),
  };
}

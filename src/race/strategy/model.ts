import type { Plan, TrapType } from '../adapter.ts';
import { MAX_SPEED } from '../../lib/drivePhysics.ts';

export type StrategyV1 = {
  engine: number;
  turbo: number;
  tires: number;
  armor: number;
  bombs: number;
  nitros: number;
  shields: number;
  trapType: number;
  primarySlot: number;
  fallbackSlot: number;
};
export type Stock = Pick<StrategyV1, 'bombs' | 'nitros' | 'shields'>;
export const budget = 200;
export const products = {
  engine: { price: 50, max: 2, name: 'Motor', effect: 'Azami hız +%8' },
  turbo: { price: 40, max: 2, name: 'Turbo', effect: 'Hızlanma +%12' },
  tires: { price: 30, max: 1, name: 'Lastikler', effect: 'Yol tutuşu +%15' },
  armor: {
    price: 40,
    max: 1,
    name: 'Zırh',
    effect: 'Olumsuz etki süresi −%25',
  },
  bombs: {
    price: 35,
    max: 2,
    name: 'Bomba',
    effect: 'Yakındaki rakipleri yavaşlatır',
  },
  nitros: {
    price: 25,
    max: 3,
    name: 'Nitro',
    effect: 'Enerji harcamadan hızlan',
  },
  shields: { price: 30, max: 2, name: 'Kalkan', effect: 'Bir darbeyi emer' },
} as const;
export type Product = keyof typeof products;
export const trapPrices = { 1: 25, 2: 20, 3: 30 } as const;
const keys = Object.keys(products) as Product[];
export const blank: StrategyV1 = {
  engine: 0,
  turbo: 0,
  tires: 0,
  armor: 0,
  bombs: 0,
  nitros: 0,
  shields: 0,
  trapType: 1,
  primarySlot: 5,
  fallbackSlot: 10,
};
export const presets = {
  SPEEDSTER: { ...blank, engine: 2, turbo: 2, trapType: 2 },
  SABOTEUR: {
    ...blank,
    bombs: 2,
    nitros: 1,
    shields: 1,
    turbo: 1,
    trapType: 3,
  },
  DEFENDER: { ...blank, armor: 1, shields: 2, tires: 1, turbo: 1, trapType: 3 },
  BALANCED: { ...blank, engine: 1, turbo: 1, bombs: 1, nitros: 2 },
} satisfies Record<string, StrategyV1>;

function within(v: unknown, min: number, max: number) {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}
export function cost(s: StrategyV1) {
  return keys.reduce(
    (sum, k) => sum + products[k].price * s[k],
    trapPrices[s.trapType as TrapType] as number,
  );
}
export function validStrategy(value: unknown): value is StrategyV1 {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const s = value as StrategyV1;
  return (
    Object.keys(s).length === keys.length + 3 &&
    keys.every(
      (k) => Object.hasOwn(s, k) && within(s[k], 0, products[k].max),
    ) &&
    Object.hasOwn(s, 'trapType') &&
    Object.hasOwn(s, 'primarySlot') &&
    Object.hasOwn(s, 'fallbackSlot') &&
    within(s.trapType, 1, 3) &&
    within(s.primarySlot, 3, 14) &&
    within(s.fallbackSlot, 3, 14) &&
    s.primarySlot !== s.fallbackSlot &&
    cost(s) <= budget
  );
}
export function planFor(s: StrategyV1 = presets.BALANCED): Plan {
  if (!validStrategy(s)) throw Error('Geçersiz yarış stratejisi');
  const trapType = s.trapType as TrapType;
  return {
    trapType,
    primarySlot: s.primarySlot,
    fallbackSlot: s.fallbackSlot,
    strategy: { ...s, trapType },
  };
}
export function modifiers(s: StrategyV1) {
  return {
    maxSpeedMultiplier: 1 + s.engine * 0.08,
    accelerationMultiplier: 1 + s.turbo * 0.12,
    gripMultiplier: 1 + s.tires * 0.15,
  };
}
export function stats(s: StrategyV1) {
  const m = modifiers(s);
  return [
    [
      'Azami hız',
      Math.round(MAX_SPEED * 3.6 * m.maxSpeedMultiplier) + ' km/h',
      m.maxSpeedMultiplier / 1.16,
    ],
    [
      'Hızlanma',
      '+' + Math.round((m.accelerationMultiplier - 1) * 100) + '%',
      s.turbo / 2,
    ],
    [
      'Yol tutuşu',
      '+' + Math.round((m.gripMultiplier - 1) * 100) + '%',
      s.tires,
    ],
    ['Etki süresi', s.armor ? '−25%' : '0%', s.armor],
  ] as const;
}

import { products, type Stock } from './model.ts';

export function stockFrom(value: unknown): Stock | undefined {
  if (!value || typeof value !== 'object') return;
  const stock = value as Stock;
  for (const k of ['bombs', 'nitros', 'shields'] as const) {
    if (
      !Number.isInteger(stock[k]) ||
      stock[k] < 0 ||
      stock[k] > products[k].max
    )
      return;
  }
  return { bombs: stock.bombs, nitros: stock.nitros, shields: stock.shields };
}

export function itemForKey(code: string, stock?: Stock, box?: string) {
  switch (code) {
    case 'ShiftLeft':
    case 'ShiftRight':
    case 'Shift':
      return 'nitro';
    case 'KeyF':
      return box;
    case 'Digit1':
    case 'Numpad1':
      return stock?.bombs ? 'loadout:bomb' : undefined;
    case 'Digit2':
    case 'Numpad2':
      return stock?.shields ? 'loadout:shield' : undefined;
  }
}
export const stockLabels = [
  ['bombs', '1', 'Bomba'],
  ['shields', '2', 'Kalkan'],
  ['nitros', 'Shift', 'Nitro'],
] as const;

export const creatives = [
  { id: 1, name: 'MONARUSH', file: 'monarush' },
  { id: 2, name: 'MAKAROCOIN', file: 'makarocoin' },
  { id: 3, name: 'ERU Blockchain', file: 'eru' },
  { id: 4, name: 'FATOKILL', file: 'fatokill' },
  { id: 5, name: 'Better Call Saul', file: 'better-call-saul' },
] as const;
export function artwork(id: number) {
  const item = creatives.find((c) => c.id === id) ?? creatives[0];
  return '/billboards/' + item.file + '.svg';
}
export const zones = [
  {
    id: 1,
    name: 'Start Zone',
    fraction: 0.08,
    offset: -15,
    width: 7.4,
    fallback: 1,
    price: 5n * 10n ** 15n,
  },
  {
    id: 2,
    name: 'Mid Race',
    fraction: 0.52,
    offset: -15,
    width: 10,
    fallback: 5,
    price: 8n * 10n ** 15n,
  },
  {
    id: 3,
    name: 'Finish Zone',
    fraction: 0.97,
    offset: -17,
    width: 11,
    fallback: 1,
    price: 10n ** 16n,
  },
] as const;

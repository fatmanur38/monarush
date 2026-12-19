const effects = new Map([
  ['Mayın', 'Mayına yakalandın'],
  ['Buz', 'Buzda kayıyorsun'],
  ['Bariyer', 'Bariyere çarptın'],
  ['Bomba', 'Bomba isabet etti'],
  ['Nitro', 'Nitro aktif'],
  ['Nitro kullanıldı', 'Nitro aktif'],
]);
export function raceNotice(notice: string) {
  return effects.get(notice.replace(/!$/, '')) ?? notice;
}
export function countdown(ms: number) {
  return ms < 0 ? Math.ceil(-ms / 1000) : ms < 900 ? 'GO!' : null;
}

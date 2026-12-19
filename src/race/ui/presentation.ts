import type { Result } from '../protocol';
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


export function standings(results: Result[], id: string, reason?: string) {
  const cancelled = reason === 'cancelled';
  const winner = cancelled
    ? undefined
    : results.find((r) => !r.dnf && r.elapsedMs != null);
  const index = results.findIndex((r) => r.playerId === id);
  const mine = results[index];
  const title = cancelled
    ? 'Yarış iptal edildi'
    : !mine
      ? 'Yarış sonuçları'
      : mine.dnf || mine.elapsedMs == null
        ? 'Bitiremedin'
        : winner === mine
          ? 'Kazandın'
          : index + 1 + '. sıradasın';
  return { title, winner, cancelled };
}

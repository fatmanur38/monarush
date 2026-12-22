import type { XY } from '../lib/district';
import { customCourse, type CustomTrack } from './track';

/** A drawn track with the taps it came from, so it can be changed later. */
export interface SavedTrack extends CustomTrack {
  taps: XY[];
}
const KEY = 'monarush.track';
export function savedTrack(): SavedTrack | undefined {
  try {
    const track = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return customCourse(track) && Array.isArray(track.taps) ? track : undefined;
  } catch {
    return undefined;
  }
}
export function saveTrack(track?: SavedTrack) {
  try {
    if (track) localStorage.setItem(KEY, JSON.stringify(track));
    else localStorage.removeItem(KEY);
  } catch {
    /* Private windows keep the track for this visit only. */
  }
}
export const kilometres = (m: number) =>
  m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';

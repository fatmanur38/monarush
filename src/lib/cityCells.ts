import { CELL, cellOf, inCentre, localXY, roadSegments, type District, type Segment } from './district.ts';

const AHEAD = 900; // m, loaded before the car gets there
const KEEP = 2600;

/** Kayseri around the surveyed centre, loaded in cells as the car moves.
 * Drawing, roads and collisions all compare `version` to notice new ones. */
class CityCells {
  version = 0;
  parts: { data: District; segments: Segment[] }[] = [];
  private known?: Set<string>;
  private open = new Map<string, { data: District; segments: Segment[] } | null>();
  private busy = false;
  private retryAt = 0;

  /** Whether the detailed model holds this place, even if nothing stands there. */
  covers(lng: number, lat: number) {
    return inCentre(lng, lat) || this.open.has(cellOf(...localXY(lng, lat)));
  }

  /** Called every frame. Loads at most one batch at a time. */
  update(x: number, y: number, now = performance.now()) {
    if (this.busy || now < this.retryAt) return;
    const wanted: string[] = [];
    for (let i = Math.floor((x - AHEAD) / CELL); i <= (x + AHEAD) / CELL; i++)
      for (let j = Math.floor((y - AHEAD) / CELL); j <= (y + AHEAD) / CELL; j++) {
        const key = i + '_' + j;
        if (!this.open.has(key)) wanted.push(key);
      }
    if (!wanted.length) return;
    this.busy = true;
    this.load(wanted, x, y)
      .catch(() => {
        this.retryAt = performance.now() + 5000;
      })
      .finally(() => {
        this.busy = false;
      });
  }

  private async load(keys: string[], x: number, y: number) {
    const get = async (name: string) => {
      const response = await fetch(import.meta.env.BASE_URL + 'kayseri/' + name + '.json');
      if (!response.ok) throw new Error('Kayseri ' + name);
      return response.json();
    };
    this.known ??= new Set((await get('index')).cells as string[]);
    const loaded = await Promise.all(
      keys.map(async (key) => {
        if (!this.known!.has(key)) return null;
        const data = (await get(key)) as District;
        return { data, segments: roadSegments(data) };
      }),
    );
    keys.forEach((key, i) => this.open.set(key, loaded[i]));
    for (const key of this.open.keys()) {
      const [i, j] = key.split('_').map(Number);
      if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) > KEEP) this.open.delete(key);
    }
    this.replace([...this.open.values()].filter((c) => c !== null));
  }

  replace(parts: CityCells['parts']) {
    this.parts = parts;
    this.version++;
  }
}
export const cityCells = new CityCells();

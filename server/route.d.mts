type XY = { x: number; y: number };
export function point(distance: number, offset?: number): XY & { heading: number };
export function frame(s: XY, p: XY & {heading:number}): {along:number; side:number};
export function grid(seat: number): XY & { heading: number };
export const limits: { west: number; east: number; south: number; north: number; shortest: number; longest: number; points: number };
export function cleanPath(raw: unknown): [number, number][] | null;
export function cleanName(name: unknown): string;
export function layCourse(path?: [number, number][] | null): {
  custom: boolean;
  path: [number, number][];
  marks: number[];
  boxMarks: number[];
  rows: number[];
  reach: number;
  timeLimit: number;
  at: typeof point;
  grid: typeof grid;
};
export function clears(
  a: { along: number; side: number },
  b: { along: number; side: number },
  course: { custom: boolean; reach: number },
): boolean;

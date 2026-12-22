type XY = { x: number; y: number };
export function point(distance: number, offset?: number): XY & { heading: number };
export function frame(s: XY, p: XY & {heading:number}): {along:number; side:number};
export function grid(seat: number): XY & { heading: number };

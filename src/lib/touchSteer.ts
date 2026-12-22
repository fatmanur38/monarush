const DEAD = 0.1;

/** Thumb position across the steering pad to a steering amount from -1 to 1.
 * Full lock comes before the edge; small offsets give gentle corrections. */
export function touchSteer(x: number, left: number, width: number) {
  const offset = (x - left - width / 2) / (width * 0.4);
  const reach = Math.min(1, Math.abs(offset));
  if (!(reach > DEAD)) return 0;
  return Math.sign(offset) * ((reach - DEAD) / (1 - DEAD)) ** 1.35;
}

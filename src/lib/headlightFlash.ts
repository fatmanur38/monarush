// A tap completes one double flash, even between animation frames.
// Holding the control repeats it with a short gap between pairs.
export class HeadlightFlash {
  private sources = new Set<string>();
  private started: number | null = null;

  set(source: string, pressed: boolean, now: number) {
    if (pressed) {
      if (!this.sources.size) this.started = now;
      this.sources.add(source);
    } else {
      this.sources.delete(source);
    }
  }

  reset() {
    this.sources.clear();
    this.started = null;
  }

  sample(now: number) {
    if (this.started === null) return { flash: false, highBeam: false };
    const elapsed = Math.max(0, now - this.started);
    if (!this.sources.size && elapsed >= 650) {
      this.started = null;
      return { flash: false, highBeam: false };
    }
    const phase = elapsed % 1000;
    return { flash: true, highBeam: phase < 240 || (phase >= 390 && phase < 650) };
  }
}

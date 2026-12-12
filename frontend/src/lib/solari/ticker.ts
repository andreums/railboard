// Derivado de destinoteca (https://github.com/oierlauzi/destinoteca).
// Copyright (c) 2026 Oier Lauzirika Zarrabeitia and contributors.
// Licencia MIT; ver frontend/src/lib/solari/LICENSE.

// De src/lib/player/ticker.ts.

export interface Ticker {
  subscribe(fn: (now: number) => void): () => void;
}

/** Driven by requestAnimationFrame; stops asking for frames while nobody listens. */
export class FrameTicker implements Ticker {
  private readonly listeners = new Set<(now: number) => void>();
  private handle: number | undefined;

  subscribe(fn: (now: number) => void): () => void {
    this.listeners.add(fn);
    this.schedule();
    return () => {
      this.listeners.delete(fn);
      if (this.listeners.size === 0 && this.handle !== undefined) {
        cancelAnimationFrame(this.handle);
        this.handle = undefined;
      }
    };
  }

  private schedule(): void {
    if (this.handle !== undefined || this.listeners.size === 0) return;
    this.handle = requestAnimationFrame((now) => {
      this.handle = undefined;
      for (const fn of [...this.listeners]) fn(now);
      this.schedule();
    });
  }
}

/** Advanced by hand. For tests. */
export class ManualTicker implements Ticker {
  private readonly listeners = new Set<(now: number) => void>();
  private at = 0;

  subscribe(fn: (now: number) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  advance(ms: number): void {
    this.at += ms;
    for (const fn of [...this.listeners]) fn(this.at);
  }
}

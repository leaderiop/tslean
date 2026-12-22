// `input.ts` with `orNow` wrong where it reads no clock: excluding the clock paths must not hide it (T-P6-60).
export function orNow(t: number | undefined): number {
  return t === undefined ? Date.now() : t > 2 ? t + 1 : t
}

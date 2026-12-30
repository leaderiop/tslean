// code: refused TSL-E253
export function e253(): number {
  const n = 1
  // @ts-ignore TypeScript reports the write. JavaScript throws here when it runs.
  n = 2
  return n
}

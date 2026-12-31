// code: refused TSL-E253
export function e253(): number {
  const n = 1
  // @ts-ignore TypeScript reports the write. JavaScript throws here when it runs.
  n = 2
  return n
}

// code: refused TSL-E254
export function e254(width: bigint): string {
  // @ts-ignore TypeScript reports the argument. JavaScript throws here when it runs.
  return "ab".padEnd(width)
}

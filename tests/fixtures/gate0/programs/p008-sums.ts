// floating sums
export function total(xs: readonly number[]): number { let s = 0; for (const x of xs) s += x; return s }
export function total2(xs: readonly number[]): number { return xs.reduce((a, b) => a + b, 0) }
export function mean(xs: readonly number[]): number { return total(xs) / xs.length }
export function steps(): number { let n = 0; for (let x = 0; x < 1; x += 0.1) n++; return n }
export function countdown(x: number): number { let n = 0; while (x > 0 && n < 50) { x -= 0.25; n++ } return n }
export function eq(): boolean { return 0.1 + 0.2 === 0.3 }
export function inc(x: number): number { let y = x; y++; ++y; y--; return y }
export function post(x: number): string { let y = x; const a = y++; const b = ++y; return `${a} ${b} ${y}` }

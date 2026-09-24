// `Math.max(a, b)` / `Math.min(a, b)`, exactly two arguments — qadi's own
// `join`/`meet` idiom (SecurityLabel.ts).
export const clampRange = (a: number, b: number): number => Math.max(Math.min(a, b), 0)

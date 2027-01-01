export function label(n: number): number { let c = 0; outer: for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { if (j === 2) continue outer; if (i === 3) break outer; c += 10 * i + j } c += 1000 } return c }
export function labelW(n: number): number { let i = 0; let c = 0; a: while (i < n) { i++; let j = 0; do { j++; if (j === i) continue a; if (i > 4) break a; c++ } while (j < 3); c += 100 } return c }
export function dw(n: number): number { let i = 0; do { i += 2 } while (i < n); return i }
export function early(xs: readonly number[]): number { for (let i = 0; i < xs.length; i++) { const x = xs[i]!; if (x < 0) return i } return -1 }
export function nest(xss: readonly (readonly number[])[]): number { let s = 0; for (const xs of xss) { for (const x of xs) { if (x === 0) break; s += x } s *= 2 } return s }
export function sw(xs: readonly string[]): string { let s = ""; for (const x of xs) { switch (x) { case "skip": continue; case "stop": return s + "."; case "a": s += "A"; break; default: s += x } s += "," } return s }
export function swDefFirst(x: string): string { switch (x) { default: return "d"; case "a": return "A" } }
export function swBlock(x: string): number { let n = 0; switch (x) { case "a": { const k = 1; n += k; break } case "b": { const k = 2; n += k; break } } return n }
export function setLoop(xs: readonly number[]): number { let n = 0; for (const x of new Set(xs)) n = n * 10 + x; return n }
export function condUpd(n: number): number { let i = 0; let k = 0; for (; i < n; i = i + (k % 2 === 0 ? 1 : 2)) k++; return i * 100 + k }
export function forNo(): number { let i = 0; for (;;) { i++; if (i > 4) break } return i }
export function boundOnce(xs: readonly number[]): number { const a = [...xs]; let n = 0; for (let i = 0; i < a.length; i++) { if (a.length < 6) a.push(i); n++ } return n * 10 + a.length }

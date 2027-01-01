// writes to a list while it is read
export function grow(): number { const a = [1, 2]; let n = 0; for (const x of a) { n += x; if (a.length < 5) a.push(x) } return n }
export function each(): number { const a = [1, 2]; let n = 0; a.forEach((x) => { n += x; if (a.length < 5) a.push(x) }); return n }
export function skip(): string { const a = [1, 2, 3, 4]; const out: number[] = []; for (const x of a) { out.push(x); a.shift() } return out.join() }
export function idx(xs: readonly number[]): readonly number[] { const a = [...xs]; for (let i = 0; i < a.length; i++) if (a[i]! % 2 === 0) a.splice(i, 1); return a }
export function back(xs: readonly number[]): readonly number[] { const a = [...xs]; for (let i = a.length - 1; i >= 0; i--) if (a[i]! % 2 === 0) a.splice(i, 1); return a }
export function setGrow(): number { const s = new Set([1]); let n = 0; for (const x of s) { n++; if (x < 5) s.add(x + 1) } return n }
export function setDel(): string { const s = new Set([1, 2, 3]); const out: number[] = []; for (const x of s) { out.push(x); s.delete(x + 1) } return out.join() }
export function mapRe(): string { const m = new Map([["a", 1], ["b", 2]]); const out: string[] = []; for (const [k] of m) { out.push(k); if (out.length < 4) { m.delete(k); m.set(k, 0) } } return out.join() }
export function queue(n: number): number { const q = [n]; let c = 0; while (q.length > 0) { const x = q.shift()!; c++; if (x > 0 && c < 100) { q.push(x - 1); q.push(x - 2) } } return c }
export function rebind(): string { let a = [1, 2]; const out: number[] = []; for (const x of a) { out.push(x); a = [9, 9, 9] } return out.join() + a.length }

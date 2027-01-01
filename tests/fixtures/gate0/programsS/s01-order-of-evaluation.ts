/** ECMA-262 13.15.2, 13.3.8, 13.2.4, 13.2.8.6: what is read first, and what an argument sees of a write in a later one. */
export function indexFirst(): string { const xs = [1, 2, 3]; let i = 0; xs[i] = (i = 2, 9); return xs.join() }
export function compoundIndex(): string { const xs = [1, 2, 3]; let i = 0; xs[i]! += (i = 2, 10); return `${xs.join()} ${i}` }
export function compoundReadsFirst(): number { let x = 1; x += (x = 5); return x }
export function compoundMinus(a: number): number { let x = a; x -= (x = 5, x * 2); return x }
export function compoundText(): string { let s = "a"; s += (s = "b", s + "c"); return s }
export function sumReadsFirst(): number { let x = 1; return x + (x = 5) + x }
export function postfix(): string { let i = 1; const r = i++ + i++; return `${r} ${i}` }
export function prefixPostfix(): string { let i = 1; const r = i++ + ++i * i--; return `${r} ${i}` }
export function selfPostfix(): number { let i = 1; i = i++; return i }
export function baseFirst(): string { const a = { n: 1 }, b = { n: 2 }; let o = a; o.n = (o = b, 7); return `${a.n} ${b.n} ${o.n}` }
export function pushSeesNothing(): string { const xs: number[] = []; xs.push(xs.length, xs.push(7), xs.length); return xs.join() }
export function pushAt(): string { const xs: number[] = [1]; xs[xs.length] = xs.push(8); return xs.join() }
export function spreadThenPush(): string { const xs = [1]; const ys = [...xs, xs.push(2), ...xs]; return ys.join() }
export function spreadInCall(): number { const xs = [1, 5]; return Math.max(...xs, xs.push(9), ...xs) }
export function spreadObjectThenWrite(): string { const o = { n: 1 }; const p = { ...o, m: (o.n = 3), ...o }; const q = { ...o, k: (o.n = 4) }; return JSON.stringify([p, q]) }
export function templateOrder(): string { const log: string[] = []; const f = (s: string): string => { log.push(s); return s }; const t = `${f("a")}-${f("b")}` + f("c"); return `${t} ${log.join("")}` }
export function chained(): string { let a = 0, b = 0; const xs = [0, 0]; a = xs[a] = b = 1; return `${a} ${b} ${xs.join()}` }
export function swap(): string { let a = 1, b = 2; [a, b] = [b, a]; return `${a} ${b}` }
export function swapIndex(): string { const xs = [1, 2, 3]; let i = 0; [i, xs[i]] = [2, 9]; return `${i} ${xs.join()}` }
export function swapElements(): string { const xs = [1, 2, 3]; [xs[0], xs[2]] = [xs[2]!, xs[0]!]; return xs.join() }
export function defaultsInOrder(): string { const log: number[] = []; const d = (n: number): number => { log.push(n); return n }; const { a = d(1), b = d(2), c = d(a + b) }: { a?: number; b?: number; c?: number } = { b: 7 }; return `${a} ${b} ${c} ${log.join()}` }
export function paramDefaults(n: number): string { let k = 0; const f = (a: number, b: number = (k++, a + 1), c: number = (k++, b * 2)): number => a + b + c; return `${f(n)} ${f(n, 1)} ${f(n, 1, 1)} ${f(n, undefined, 1)} ${k}` }
export function ternaryOrder(b: boolean): string { const log: string[] = []; const f = (s: string): string => { log.push(s); return s }; const r = (b ? f("x") : f("y")) + ((b && f("z")) || f("w")); return `${r} ${log.join("")}` }
export function nullishOnce(): string { let n = 0; const d: { v?: number } = {}; const o = (): { v?: number } => { n++; return d }; o().v ??= 5; o().v ??= 6; return `${d.v} ${n}` }
export function orAssignSkips(): string { let n = 0; const o = { v: 1, w: 0 }; o.v ||= (n++, 5); o.w ||= (n++, 5); o.v &&= (n++, 0); return `${o.v} ${o.w} ${n}` }
export function shortChain(x: { readonly f?: { readonly g: readonly number[] } }): string { let n = 0; const r = x.f?.g.slice(n++).map((v) => v + n++).length; return `${r} ${n}` }
export function argsThenThrow(): string { const log: number[] = []; const f = (a: number, b: number): number => { if (a > b) throw new Error("x"); return a }; try { f((log.push(1), 2), (log.push(2), 1)); log.push(3) } catch { log.push(4) } return log.join() }
export function comparisonOrder(): string { const log: number[] = []; const f = (n: number): number => { log.push(n); return n }; const r = f(3) < f(2) === f(1) > f(0); return `${r} ${log.join()}` }
export function keysOfLiteral(): string { let i = 0; const o: Record<string, number> = { [`k${i++}`]: i++, [`k${i++}`]: i++ }; return JSON.stringify(o) }
export function returnInCondition(n: number): number { let x = n; if ((x = x * 2) > 10 && (x = x + 1) > 20) return x; return -x }
export function commaInLoop(): string { const out: string[] = []; for (let i = 0, j = 10; i < j; i += 3, j -= 2) out.push(`${i}:${j}`); return out.join() }
export function whileAssign(xs: readonly number[]): number { const ys = [...xs]; let v: number | undefined, s = 0; while ((v = ys.shift()) !== undefined) s = s * 2 + v; return s }

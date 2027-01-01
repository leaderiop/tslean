/** ECMA-262 7.4.11, 27.5, 27.1.4: a generator runs only as far as it is asked, and is closed when the loop ends early. */
function* upTo(n: number, log: string[]): Generator<number, string> { try { for (let i = 0; i < n; i++) { log.push(`y${i}`); yield i } return "end" } finally { log.push("closed") } }
export function lazy(n: number): string { const log: string[] = []; for (const x of upTo(n, log)) log.push(`g${x}`); return log.join() }
export function closedByBreak(): string { const log: string[] = []; for (const x of upTo(5, log)) if (x === 1) break; return log.join() }
export function closedByPattern(): string { const log: string[] = []; const [a, b] = upTo(5, log); return `${a} ${b} ${log.join()}` }
export function closedByThrow(): string { const log: string[] = []; try { for (const x of upTo(3, log)) if (x === 1) throw new Error("t") } catch { log.push("caught") } return log.join() }
export function closedByReturn(): string { const log: string[] = []; const f = (): number => { for (const x of upTo(3, log)) if (x === 1) return x; return -1 }; return `${f()} ${log.join()}` }
export function notClosedByFull(): string { const log: string[] = []; const [a, b, c] = upTo(2, log); return `${a} ${b} ${c} ${log.join()}` }
export function stepByStep(): string { const log: string[] = []; const g = upTo(2, log); log.push("made"); const a = g.next(), b = g.next(), c = g.next(), d = g.next(); return `${[a, b, c, d].map((r) => `${r.value}/${r.done}`).join()} ${log.join()}` }
export function helpers(n: number): string { const log: string[] = []; const r = upTo(n, log).filter((x) => x % 2 === 0).map((x) => x * 10).take(2).toArray(); return `${r.join()} ${log.join()}` }
export function dropped(n: number): string { const log: string[] = []; return `${[...upTo(5, log).drop(Math.abs(Math.trunc(n)) % 4 || 0)].join()} ${log.length}` }
export function halfSpread(): string { const g = upTo(4, []); g.next(); return `${[...g].join()}|${[...g].length}` }
function* both(): Generator<number> { yield* [1, 2]; const t = yield* upTo(1, []); yield t.length }
export function delegated(): string { return [...both()].join() }
function* echo(): Generator<number, void, number> { let x = 0; while (x < 100) x = (yield x * 2) + 1 }
export function sent(a: number): string { const g = echo(); return [g.next(7).value, g.next(a).value, g.next(3).value].join() }
export function mapEntriesAfter(): string { const m = new Map([[1, "a"]]); const it = m.entries(); m.set(2, "b"); return [...it].map(([k, v]) => `${k}${v}`).join() }
export function keysAfter(): string { const xs = [1, 2]; const it = xs.values(); xs.push(3); const first = it.next().value; xs.unshift(0); return `${first} ${[...it].join()}` }
export function matchIterator(s: string): string { let t = ""; for (const m of s.matchAll(/(\d)([a-z])?/g)) t += `${m.index}:${m[1]}${m[2] ?? "-"};`; return t }

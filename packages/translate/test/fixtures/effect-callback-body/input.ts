import { Effect } from "effect"

/** T-P6-343: a function handed to a row of `Effect`, whatever way it is written: a block, a default, a pattern, a name. */

export interface L {
  readonly v: number | undefined
  readonly n: number
}
export interface V {
  readonly v: number | undefined
}
export type A = { readonly _tag: "A"; readonly v: number }
export type U = A | { readonly _tag: "C"; readonly v: number }

const failing = (u: U): Effect.Effect<number, U> => Effect.map(Effect.fail(u), () => 1)
const lost = (l: L): Effect.Effect<number, L> => Effect.map(Effect.fail(l), () => 1)

// A block, in each row.
export const block = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x) => { return x.v ?? 0 })
export const blockFlat = (l: L): Effect.Effect<number> => Effect.flatMap(Effect.succeed(l), (x) => { return Effect.succeed(x.v ?? 0) })
export const blockCatch = (l: L): Effect.Effect<number> => Effect.catch(lost(l), (x) => { return Effect.succeed(x.v ?? 0) })
export const blockTag = (u: U): Effect.Effect<number, U> => Effect.catchTag(failing(u), "A", (x) => { const w = x.v + 1; return Effect.succeed(w) })
export const early = (n: number): Effect.Effect<string> => Effect.map(Effect.succeed(n), (x) => { if (x > 1) return "big"; const y = x + 1; return `small${y}` })
const wide = (a: A): U => a
export const earlyFlat = (n: number): Effect.Effect<number, U> => Effect.flatMap(Effect.succeed(n), (x): Effect.Effect<number, U> => { const f = wide({ _tag: "A", v: x }); if (x > 1) return Effect.fail(f); return Effect.succeed(x + 1) })
export const listFlat = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (...xs: readonly number[]) => Effect.succeed(xs.length))
export const listNameFlat = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), countAll)
export const loop = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => { let s = 0; for (const i of [1, 2, 3]) { if (i > x) break; s += i } return s })
export const loopFlat = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (x) => { for (const i of [1, 2, 3]) { if (i === x) return Effect.succeed(i * 10) } return Effect.succeed(-1) })
export const unread = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), () => { const y = n * 2; return y })
export const converted = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: V) => { return x.v ?? 7 })
export const captured = (n: number, m: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (x) => { const y = x + m; return Effect.map(Effect.succeed(y), (z) => { const q = z + y; return q + n }) })
export const asFunction = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), function (x) { return x + 1 })

// A default and a pattern.
export const byDefault = (n: number | undefined): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number = 5) => x + 1)
export const byDefaultFlat = (n: number | undefined): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (x: number = 5) => Effect.succeed(x + 1))
export const pattern = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), ({ v }) => v ?? 0)
export const patternTwo = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), ({ v, n: m }) => (v ?? 9) + m)
export const patternWider = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), ({ v }: V) => v ?? 0)
export const patternCatch = (l: L): Effect.Effect<number> => Effect.catch(lost(l), ({ n }) => Effect.succeed(n))
export const patternTag = (u: U): Effect.Effect<number, U> => Effect.catchTag(failing(u), "A", ({ v }) => Effect.succeed(v))
export const patternPair = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed([n, 3] as const), ([a, b]) => a * b)

// A name.
const read = (x: V): number => x.v ?? 0
const readL = (x: L): number => x.v ?? 0
const next = (x: number): Effect.Effect<number> => Effect.succeed(x + 1)
function plus(x: number, y = 4): number { return x + y }
const checked = (x: number): number => { if (x > 100) throw new Error("large"); return x + 1 }
const one = (): number => 1
export const byName = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), readL)
export const byNameWider = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), read)
export const byNameFlat = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), next)
export const byNameCatch = (l: L): Effect.Effect<number> => Effect.catch(lost(l), (x) => next(x.n))
export const byNameThrows = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), checked)
export const byNameTwo = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), plus)
export const byNameNone = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), one)
export const inGen = (l: L): Effect.Effect<number> =>
  Effect.gen(function* () {
    const a = yield* Effect.map(Effect.succeed(l), (x) => { const y = x.v ?? 0; return y + 1 })
    const b = yield* Effect.map(Effect.succeed(l), readL)
    return a * 10 + b
  })

// What a row hands over is one value: a further parameter is absent.
export const further = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x, y?: number) => x + (y ?? 50))
export const furtherDefault = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x, y = 60) => x + y)
export const furtherRest = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x, ...r: readonly number[]) => x + r.length)
export const furtherCatch = (l: L): Effect.Effect<number> => Effect.catch(lost(l), (x, y?: number) => Effect.succeed(x.n + (y ?? 70)))
export const furtherTag = (u: U): Effect.Effect<number, U> => Effect.catchTag(failing(u), "A", (x, y?: number) => Effect.succeed(x.v + (y ?? 80)))
const countAll = (...xs: readonly number[]): Effect.Effect<number> => Effect.succeed(xs.length)
const all = (...xs: readonly number[]): number => xs.length
const held: (x: number) => number = (x) => x * 3
const recover = (x: L): Effect.Effect<number> => Effect.succeed(x.n)
const recoverA = (x: A): Effect.Effect<number> => Effect.succeed(x.v + 2)
export const byNameRest = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), all)
export const byNameConstant = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), held)
export const byNameHandler = (l: L): Effect.Effect<number> => Effect.catch(lost(l), recover)
export const byNameTag = (u: U): Effect.Effect<number, U> => Effect.catchTag(failing(u), "A", recoverA)
// The names that the emission makes do not meet the program's.
export const names = (made: number, x: number): Effect.Effect<number> => Effect.flatMap(Effect.map(Effect.succeed(made), held), (svc) => { const y = svc + made; return Effect.succeed(y * x) })
// A call that throws in a block is a defect, and what stands after it does not run.
export const blockThrows = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (x) => { const y = checked(x); return Effect.succeed(y) })
export const caughtNot = (n: number): Effect.Effect<number> => Effect.catch(Effect.map(Effect.succeed(n), checked), () => Effect.succeed(-1))

// A function that gives nothing, and one whose value the row succeeds with at a wider type.
const log = (x: number): void => { checked(x) }
export const nothing = (n: number): Effect.Effect<void> => Effect.map(Effect.succeed(n), (x) => { if (x > 1) return; checked(x) })
export const nothingCalled = (n: number): Effect.Effect<void> => Effect.map(Effect.succeed(n), (x) => log(x))
export const nothingByName = (n: number): Effect.Effect<void> => Effect.map(Effect.succeed(n), log)
export const nothingFlat = (n: number): Effect.Effect<void> => Effect.flatMap(Effect.succeed(n), (x) => { return Effect.map(Effect.succeed(x), (z) => { log(z) }) })
interface P { readonly a: number; readonly b: number }
interface Q { readonly a: number }
const pair = (x: number): P => ({ a: x, b: 1 })
export const wider = (n: number): Effect.Effect<number> => Effect.map(Effect.map<number, never, never, Q>(Effect.succeed(n), pair), (q) => q.a)
export const widerBlock = (n: number): Effect.Effect<number> => Effect.map(Effect.map<number, never, never, number | undefined>(Effect.succeed(n), (x) => { return x + 1 }), (y) => y ?? 0)

// A list and a set that the block makes, and a block that is left at its end.
export const builds = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => { const xs: number[] = []; for (let i = 0; i < 3; i++) { xs.push(i * x) } const last = xs.pop(); return xs.length + (last ?? 0) })
export const sets = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (x) => { const s = new Set<number>(); s.add(x); s.add(2); return Effect.succeed(s.size) })
export const falls = (n: number): Effect.Effect<number> => Effect.map(Effect.map(Effect.succeed(n), (x): number | undefined => { if (x > 1) { return x } }), (y) => y ?? -5)

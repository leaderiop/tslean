/** T-P6-91 (EL-COMP-013 §3): a function the program is given is one Lean function of its arguments in the model, so
 * `f() - f()` is 0 or NaN for every `f`. Each call of one relies, located, on the function answering equal calls
 * equally; a function whose body is in the program relies on nothing here (`known*`). */
import { Context, Effect } from "effect"

export interface Box { readonly now: () => number }
type Fn = () => number

// 1. The program calls a function it is given: a parameter, a field, an element, what such a function answers.
export const viaFn = (f: () => number): number => f() - f()
export const caller = (f: () => number): number => viaFn(f)
export const viaField = (b: Box): number => { const now = b.now; return now() }
export const viaPattern = ({ now }: Box): number => now()
export const viaElement = (fs: readonly Fn[]): number => { let t = 0; for (const g of fs) { t = t + g() } return t }
export const viaLambda = (fs: readonly Fn[]): readonly number[] => fs.map((f) => f())
export const viaOptional = (f?: Fn): number => f?.() ?? 0
export const viaAnswer = (f: () => () => number): number => { const g = f(); return g() }
export const viaChoice = (c: boolean, f: Fn): number => { const g = c ? () => 1 : f; return g() }
export const viaOtherChoice = (c: boolean, f: Fn): number => { const g = c ? f : () => 1; return g() }
export const viaFallback = (f: Fn | undefined): number => { const g = f ?? (() => 1); return g() }
export const viaSecond = (f: Fn, c: boolean): number => { const own: Fn | undefined = c ? () => 1 : undefined; const g = own ?? f; return g() }
export const viaShadowed = (fs: readonly Fn[]): number => { const g = () => 1; let t = g(); for (const g of fs) { t = t + g() } return t }
export const viaAssigned = (f: Fn): number => { let g = () => 1; g = f; return g() }
export const pick = (f: Fn, c: boolean): Fn => { if (c) { return f } const own = () => { return 2 }; return own }
export const viaPicked = (f: Fn): number => { const g = pick(f, true); return g() }
export const pass = (g: Fn): Fn => g
export const viaPassed = (f: Fn): number => { const g = pass(f); return g() }
export const viaLocal = (f: Fn): number => { const make = () => f; const g = make(); return g() }
export const countdown = (f: Fn, n: number): number => n === 0 ? f() : countdown(f, n - 1)
export const viaReassigned = (f: Fn, c: boolean): number => { if (c) { f = () => 1 } return f() - f() }
export function viaReassignedDeclaration(f: Fn, c: boolean): number { if (c) { f = () => 1 } return f() }
export const callsReassigned = (f: Fn): number => viaReassigned(f, false)
export const viaReassignedLoop = (fs: readonly Fn[], c: boolean): number => { let t = 0; for (let g of fs) { if (c) { g = () => 1 } t = t + g() } return t }
export const viaOrAssigned = (f: Fn | undefined): number => { f ??= () => 1; return f() }
export const viaReplaced = (f: Fn, c: boolean): number => { let g = f; if (c) { g = () => 1 } return g() }
export const viaCast = (f: Fn | undefined): number => { const g = f as Fn; return g() }
export const viaEitherMaker = (f: Fn, c: boolean): number => { const a = () => () => 1; const b = () => f; const h = c ? a : b; const g = h(); return g() }
export const pickLate = (f: Fn, c: boolean): Fn => { if (c) { return one } return f }
export const viaPickedLate = (f: Fn): number => { const g = pickLate(f, false); return g() }
export const makeG = (f: Fn): Fn => { const g = f; return g }
export const viaSameLocal = (f: Fn): number => { const g = makeG(f); return g() }

// 2. A library member calls the operand; one it only stores is not called.
export const viaSort = (xs: readonly number[], by: (a: number, b: number) => number): readonly number[] => [...xs].sort(by)
export const viaOptionalSort = (xs: readonly number[], by: ((a: number, b: number) => number) | undefined): readonly number[] => [...xs].sort(by)
export const viaReassignedSort = (xs: readonly number[], by: (a: number, b: number) => number, c: boolean): readonly number[] => { if (c) { by = (a, b) => a - b } return [...xs].sort(by) }
export const viaReplace = (s: string, f: (m: string) => string): string => s.replace("a", f)
export const stores = (f: Fn): number => { const fs: Fn[] = []; fs.push(f); return fs.length }
export const storesTwo = (f: Fn): number => { const fs: Fn[] = []; fs.push(f, f); return fs.length }

// 3. Functions of the program: a lambda, a declaration, what one of them answers.
export const one = (): number => 1
export const constant = (n: number): Fn => () => n
export const nested = (n: number): Fn => n === 0 ? one : nested(n - 1)
export const PICKED: Fn = one
export const knownLambda = (): number => { const g = () => 1; return g() - g() }
export const knownDeclaration = (): number => { const g = one; return g() + one() }
export const knownAnswer = (): number => { const g = constant(1); const h = nested(3); return g() + h() }
export const knownLocalAnswer = (): number => { const make = () => { const own = () => 3; return own }; const g = make(); return g() }
export const knownAssigned = (): number => { let g = () => 1; g = () => 2; return g() }
export const knownOptional = (c: boolean): number => { const g: Fn | undefined = c ? () => 1 : undefined; return g?.() ?? 0 }
export const knownNull = (): number => { let g: Fn | null = null; g = () => 1; return g() }
export const knownLate = (c: boolean): number => { let g: Fn; if (c) { g = () => 1 } else { g = one } return g() }
export const knownCast = (): number => { const g = (() => 1) as Fn; return g() }
export const knownCycle = (): number => { let g = () => 1; const h = g; g = h; return g() }
export const keeps = (f: Fn): Fn => { const inner = () => { return f }; const h = inner(); return () => h() }
export const knownOuter = (f: Fn): number => { const g = keeps(f); return g() }
export const knownConstant = (): number => PICKED()
export const knownCallback = (xs: readonly number[]): readonly number[] => [...xs].sort((a, b) => a - b)
export const knownArgument = (): number => viaFn(() => 1)

// 4. Port operations and Effect values.
export interface ClockShape {
  readonly read: () => number
  readonly now: () => Effect.Effect<number>
  readonly tick: Effect.Effect<number>
  readonly getter: () => () => number
}
export const Clock = Context.Service<ClockShape>("Clock")
export const portTwice = Effect.gen(function* () { const c = yield* Clock; return c.read() - c.read() })
export const portEffect = Effect.gen(function* () { const c = yield* Clock; return yield* c.now() })
export const portValue = Effect.gen(function* () { const c = yield* Clock; const now = c.now; return yield* now() })
export const portField = Effect.gen(function* () { const c = yield* Clock; return yield* c.tick })
export const portAnswer = Effect.gen(function* () { const c = yield* Clock; const g = c.getter(); return g() })
export const runsGiven = (e: Effect.Effect<number>) => Effect.gen(function* () { return yield* e })
export const mapsGiven = (e: Effect.Effect<number>, f: (n: number) => number) => Effect.map(e, f)
export const mapsReassigned = (e: Effect.Effect<number>, c: boolean) => { if (c) { e = Effect.succeed(1) } return Effect.map(e, (n) => n) }
export const allGiven = (e: Effect.Effect<number>) => Effect.all([Effect.succeed(1), e])
export const callbackGiven = (e: Effect.Effect<number>) => Effect.flatMap(Effect.succeed(1), () => e)
export const eitherCallbackGiven = (e: Effect.Effect<number>, c: boolean) => { const k = c ? () => Effect.succeed(1) : () => e; return Effect.flatMap(Effect.succeed(1), k) }
export const callbackGivenLate = (e: Effect.Effect<number>, c: boolean) => Effect.flatMap(Effect.succeed(1), () => { if (c) { return Effect.succeed(1) } return e })
export const reducesGiven = (es: readonly Effect.Effect<number>[], e: Effect.Effect<number>) => Effect.gen(function* () { return yield* es.reduce((a, b) => b, e) })
export const listsGiven = (xs: readonly number[], e: Effect.Effect<number>): readonly Effect.Effect<number>[] => xs.map(() => e)
export const failsGiven = (f: Fn) => Effect.fail(f)
export const knownMap = () => Effect.map(Effect.succeed(1), (n) => n + 1)
export const same = (e: Effect.Effect<number>) => e
export const runsSame = (e: Effect.Effect<number>) => Effect.gen(function* () { return yield* same(e) })
export const runsLocal = (e: Effect.Effect<number>) => Effect.gen(function* () { const h = () => e; return yield* h() })
export const holdsGiven = (f: Fn) => Effect.succeed(f)
export const returnsGiven = (e: Effect.Effect<number>) => Effect.gen(function* () { yield* Effect.succeed(1); return e })
export const knownEffect = () => Effect.flatMap(Effect.succeed(1), (n) => Effect.succeed(n + 1))
export const knownRun = () => Effect.gen(function* () { return yield* knownEffect() })
export const bindsGiven = (k: (n: number) => Effect.Effect<number>) => Effect.flatMap(Effect.succeed(1), k)
export interface Answers { readonly k: Asks }
export type Asks = (n: number) => Effect.Effect<number>
export const bindsNamed = (a: Answers) => Effect.flatMap(Effect.succeed(1), a.k)

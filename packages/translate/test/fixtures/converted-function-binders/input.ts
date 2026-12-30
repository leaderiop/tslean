type Unary = (n: number) => number
type Binary = (a: number, b: number) => number
type Thunk = () => number
interface Point { readonly x: number; readonly y: number }
interface Place { readonly x: number; readonly y: number | undefined }

// The new name is never called.
export function renamed(v: number): number { const f = (): number => 1; const g: Unary = f; return v }
export function stored(v: number): number {
  const f = (): number => 1
  const h = (): number => 2
  let g: Unary = f
  g = h
  return v
}
export function renamedTwice(v: number): number { const f = (): number => 1; const g: Unary = f; const h: Binary = g; return v }
export function keepsOne(v: number): number { const f = (n: number): number => n + v; const g: Binary = f; return v }
export function ofFunction(v: number): number { const f = (): number => 1; const g: (cb: Unary) => number = f; return v }
export function ofRecord(v: number): number { const f = (): number => 1; const g: (p: Point, all: readonly Point[]) => number = f; return v }
export function ofUnion(v: number): number { const f = (): number => 1; const g: (p: string | number | undefined) => number = f; return v }
export function throwing(v: number): number { const f = (): number => { throw new RangeError("no") }; const g: Unary = f; return v }
export function inTry(v: number): number {
  try { const f = (): number => 1; const g: Unary = f; if (v > 1) throw new RangeError("big"); return v } catch { return -1 }
}
export function inClosure(v: number): number { const k = (): number => { const f = (): number => 1; const g: Unary = f; return v }; return k() }

export function list(v: number): number { const f = (): number => 1; const gs: readonly Unary[] = [f]; return v }
export function listCopy(v: number): number { const fs: readonly Thunk[] = [() => 1, () => v]; const gs: readonly Unary[] = fs; return gs.length }
export function mapCopy(v: number): number { const f = (): number => 1; const fs = new Map<string, Thunk>([["a", f]]); const gs: ReadonlyMap<string, Unary> = fs; return gs.size + v }
export function mapOfMaps(v: number): number { const fs = new Map<string, readonly Thunk[]>([["a", [() => 1]]]); const gs: ReadonlyMap<string, readonly Unary[]> = fs; return gs.size + v }
export function tuple(v: number): number { const f = (): number => 1; const g: readonly [Unary, number] = [f, v]; return g[1] }
export function tupleCopy(v: number): number { const f: readonly [Thunk, number] = [() => 1, v]; const g: readonly [Unary, number] = f; return g[1] }
export function option(v: number): number { const f = (): number => 1; const g: Unary | undefined = f; return v }
export function optionCopy(v: number): number { const f: Thunk | undefined = v > 1 ? () => 1 : undefined; const g: Unary | undefined = f; return g === undefined ? 0 : 1 }
export function field(v: number): number { const f = (): number => 1; const g: { readonly run: Unary; readonly at: number } = { run: f, at: v }; return g.at }
export function fieldCopy(v: number): number { const f: { readonly run: Thunk; readonly at: number } = { run: () => 1, at: v }; const g: { readonly run: Unary; readonly at: number } = f; return g.at }

const total = (xs: readonly number[]): number => { let s = 0; for (const x of xs) s = s + x; return s }
export function restIntoTwo(v: number): number { const f = (...xs: readonly number[]): number => total(xs); const g: Binary = f; return v }
export function restDropsNone(v: number): number { const f = (a: number, ...xs: readonly number[]): number => a + total(xs); const g: (a: number, b: number, c: number) => number = f; return v }
export function restIntoRest(v: number): number { const f = (...xs: readonly number[]): number => total(xs); const g: (a: number, ...xs: readonly number[]) => number = f; return v }
export function restOfOptions(v: number): number { const f = (...xs: readonly (number | undefined)[]): number => xs.length; const g: Binary = f; return v }

export function parameterIntoOption(v: number): number { const f = (n: number | undefined): number => n ?? 7; const g: Unary = f; return v }
export function parameterIntoRecord(v: number): number { const f = (p: Place): number => p.x; const g: (p: Point) => number = f; return v }
export function parameterIntoUnion(v: number): number { const f = (p: string | number | boolean): number => (typeof p === "number" ? p : 0); const g: (p: string | number) => number = f; return v }
export function parameterIntoList(v: number): number { const f = (ps: readonly (number | undefined)[]): number => ps.length; const g: (ps: readonly number[]) => number = f; return v }
export function parameterFunction(v: number): number { const f = (cb: Unary): number => cb(v); const g: (cb: Thunk) => number = f; return v }
export function resultIntoOption(v: number): number { const f = (): number => 1; const g: (n: number) => number | undefined = f; return v }
export function resultFunction(v: number): number { const f = (): Thunk => () => v; const g: (n: number) => Unary = f; return v }
export function resultRecord(v: number): number { const f = (): Point => ({ x: v, y: 1 }); const g: (n: number) => Place = f; return v }

// The same, called.
export function renamedCalled(v: number): number { const f = (): number => v + 1; const g: Unary = f; return g(5) }
export function storedCalled(v: number): number { const f = (): number => 1; const h = (): number => v; let g: Unary = f; if (v > 1) g = h; return g(5) }
export function renamedTwiceCalled(v: number): number { const f = (): number => v; const g: Unary = f; const h: Binary = g; return h(8, 9) }
export function keepsOneCalled(v: number): number { const f = (n: number): number => n + v; const g: Binary = f; return g(3, 4) }
export function ofFunctionCalled(v: number): number { const f = (): number => v; const g: (cb: Unary) => number = f; return g((n) => n * 2) }
export function throwingCalled(v: number): number { const f = (): number => { if (v > 1) throw new RangeError("no"); return v }; const g: Unary = f; return g(1) }
export function inTryCalled(v: number): number {
  try { const f = (): number => { if (v > 1) throw new RangeError("no"); return v }; const g: Unary = f; return g(1) } catch { return -1 }
}
export function listCalled(v: number): number { const f = (): number => v; const gs: readonly Unary[] = [f, (n) => n]; let s = 0; for (const g of gs) s = s + g(10); return s }
export function listCopyCalled(v: number): number { const fs: readonly Thunk[] = [() => 1, () => v]; const gs: readonly Unary[] = fs; let s = 0; for (const g of gs) s = s * 10 + g(3); return s }
export function mapCopyCalled(v: number): number { const f = (): number => v; const fs = new Map<string, Thunk>([["a", f]]); const gs: ReadonlyMap<string, Unary> = fs; const g = gs.get("a"); return g === undefined ? -1 : g(4) }
export function tupleCalled(v: number): number { const f = (): number => v + 1; const g: readonly [Unary, number] = [f, v]; const [run, at] = g; return run(4) + at }
export function optionCalled(v: number): number { const f: Thunk | undefined = v > 1 ? () => v : undefined; const g: Unary | undefined = f; return g === undefined ? 0 : g(9) }
export function fieldCalled(v: number): number { const f = (): number => v; const g: { readonly run: Unary } = { run: f }; const run = g.run; return run(4) }
export function restIntoTwoCalled(v: number): number { const f = (...xs: readonly number[]): number => total(xs); const g: Binary = f; return g(v, 4) }
export function restDropsNoneCalled(v: number): number { const f = (a: number, ...xs: readonly number[]): number => a * 10 + total(xs); const g: (a: number, b: number, c: number) => number = f; return g(v, 4, 5) }
export function restIntoRestCalled(v: number): number { const f = (...xs: readonly number[]): number => total(xs); const g: (a: number, ...xs: readonly number[]) => number = f; return g(v, 4, 5) }
export function parameterIntoOptionCalled(v: number): number { const f = (n: number | undefined): number => n ?? 7; const g: Unary = f; return g(v) }
export function parameterIntoRecordCalled(v: number): number { const f = (p: Place): number => p.x + (p.y ?? 0); const g: (p: Point) => number = f; return g({ x: v, y: 3 }) }
export function parameterIntoUnionCalled(v: number): number { const f = (p: string | number | boolean): number => (typeof p === "number" ? p : 0); const g: (p: string | number) => number = f; return g(v) + g("a") }
export function parameterFunctionCalled(v: number): number { const f = (cb: Unary): number => cb(v); const g: (cb: Thunk) => number = f; return g(() => 6) }
export function resultIntoOptionCalled(v: number): number { const f = (): number => v; const g: (n: number) => number | undefined = f; return g(2) ?? 0 }
export function resultFunctionCalled(v: number): number { const f = (): Thunk => () => v; const g: (n: number) => Unary = f; const h = g(1); return h(2) }
export function resultRecordCalled(v: number): number { const f = (): Point => ({ x: v, y: 1 }); const g: (n: number) => Place = f; return g(1).x }
export function ofFunctionInTry(v: number): number {
  try { const f = (): number => v; const g: (cb: Unary) => number = f; return g((n) => { if (n > 1) throw new RangeError("no"); return n }) } catch { return -1 }
}
export function parameterFunctionInTry(v: number): number {
  try { const f = (cb: Unary): number => cb(v); const g: (cb: Thunk) => number = f; return g(() => { if (v > 1) throw new RangeError("no"); return 6 }) } catch { return -1 }
}
export function parameterFunctionThrows(v: number): number { const f = (cb: Unary): number => cb(v); const g: (cb: Thunk) => number = f; return g(() => { if (v > 1) throw new RangeError("no"); return 6 }) }
export function inTryUncalled(v: number): number {
  try { const f = (cb: Unary): number => 1; const g: (cb: Thunk, n: number) => number = f; if (v > 1) throw new RangeError("big"); return v } catch { return -1 }
}

// A library call that stores the function (T-P6-698), then one that runs it.
export function setCalled(v: number): number { const f = (): number => v; const gs = new Map<string, Unary>(); gs.set("a", f); const g = gs.get("a"); return g === undefined ? -1 : g(4) }
export function setUncalled(v: number): number { const f = (): number => v; const gs = new Map<string, Unary>(); gs.set("a", f); return gs.size + v }
export function entriesCalled(v: number): number { const f = (): number => v; const gs = new Map<string, Unary>([["a", f], ["b", (n) => n]]); const g = gs.get("a"); return g === undefined ? -1 : g(4) }
export function entriesUncalled(v: number): number { const f = (): number => 1; const gs = new Map<string, Unary>([["a", f]]); return gs.size + v }
export function pushed(v: number): number { const f = (): number => v; const gs: Unary[] = []; gs.push(f, (n) => n); gs.unshift(() => 1); let s = 0; for (const g of gs) s = s * 10 + g(3); return s }
export function pushedUncalled(v: number): number { const f = (): number => v; const gs: Binary[] = [f]; gs.push(f); return gs.length + v }
export function spliced(v: number): number { const gs: Unary[] = [(n) => n, (n) => n + 1]; gs.splice(1, 1, () => v, () => 5); let s = 0; for (const g of gs) s = s * 10 + g(3); return s }
export function reducedInto(v: number): number { const start = (): number => v; const g = [1, 2].reduce((_: Unary, x: number): Unary => (n) => n + x, start); return g(3) }
export function mapped(v: number): number { const f = (): number => v; const g: Unary = f; return total([1, 2].map(g)) }

// A function inside the parameters or the result of a callback that the library runs lands at a type of its own (T-P6-698).
const run = (g: Unary): number => g(4)
export function cbParam(v: number): number { const fs: readonly Thunk[] = [() => v, () => 1]; return fs.map(run).reduce((a, b) => a * 10 + b, 0) }
export function cbParamLambda(v: number): number { const fs: readonly Thunk[] = [() => v, () => 1]; return fs.map((g: Unary) => g(4)).reduce((a, b) => a * 10 + b, 0) }
export function cbParamSome(v: number): number { const fs: readonly Thunk[] = [() => v]; return fs.some((g: Unary) => g(4) > 1) ? 1 : 0 }
export function cbParamFilter(v: number): number { const fs: readonly Thunk[] = [() => v]; return fs.filter((g: Unary) => g(4) > 1).length }
export function cbParamFind(v: number): number { const fs: readonly Thunk[] = [() => v]; const h = fs.find((g: Unary) => g(4) > 1); return h === undefined ? -1 : h() }
export function cbParamIdx(v: number): number { const fs: readonly Thunk[] = [() => v, () => 2]; return fs.map((g: Unary, i) => g(4) + i).length }
export function cbResult(v: number): number { const mk = (x: number): Thunk => () => x + v; const gs = [1, 2].map<Unary>(mk); let s = 0; for (const g of gs) s = s * 10 + g(3); return s }
export function cbResultInto(v: number): number { const mk = (x: number): Thunk => () => x + v; const gs: readonly Unary[] = [1, 2].map(mk); let s = 0; for (const g of gs) s = s * 10 + g(3); return s }
export function cbResultList(v: number): number { const mk = (x: number): readonly Thunk[] => [() => x + v]; const gs = [1, 2].map<readonly Unary[]>(mk); let s = 0; for (const g of gs) for (const h of g) s = s * 10 + h(3); return s }
export function cbReduce(v: number): number { const step = (_: Unary, x: number): Thunk => () => x + v; const g = [1, 2].reduce<Unary>(step, (n) => n); return g(3) }
export function cbReduceAcc(v: number): number { const step = (acc: Binary, x: number): Unary => (n) => acc(n, x); const g = [1, 2].reduce<Unary>(step, () => v); return g(3) }
export function cbReduceStart(v: number): number { const step = (acc: Unary, x: number): Unary => (n) => acc(n) + x; const f = (): number => v; const g = [1, 2].reduce<Unary>(step, f); return g(3) }
export function ownCall(v: number): number { const app = (h: (g: Unary) => number): number => h(() => v); return app(run) }

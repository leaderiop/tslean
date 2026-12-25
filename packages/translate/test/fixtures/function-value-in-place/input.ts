// T-P6-190: functions no local holds, or that a carrying `try` hands on. A value whose functions leave their error type open
// is read where it stands (measured, tested, indexed, iterated, discarded), or a call in a block of a `try` that carries
// locals takes a function or gives one back. Before the task Lean rejected each but the `fixed` ones, whose type a use gives.

type Unary = (n: number) => number

interface Op {
  readonly run: Unary
}

interface Failure {
  readonly code: number
}

type Shape = { readonly kind: "a"; readonly f: Unary } | { readonly kind: "b"; readonly n: number }

function increment(n: number): number {
  return n + 1
}

function pos(n: number): number {
  if (n < 1) throw new Error("p")
  return n
}

function apply(h: Unary, v: number): number {
  return h(v)
}

function applyPos(h: Unary, v: number): number {
  return h(pos(v))
}

function applyAll(hs: readonly Unary[], v: number): number {
  let r = v
  for (const h of hs) r = h(r)
  return r
}

function makeAdder(k: number): Unary {
  return (n) => n + k
}

function lengthOf(hs: readonly Unary[]): number {
  return hs.length
}

function pickGen(v: number): Unary | undefined {
  return v > 1 ? increment : undefined
}

function each(h: (n: number, i: number) => number, v: number): number {
  return h(v, 1)
}

function twice(h: Unary): Unary {
  return (n) => h(h(n))
}

function curry(a: number): (b: number) => Unary {
  return (b) => (c) => a + b + c
}

function opt(v: number, h?: Unary): number {
  return h === undefined ? v : h(v)
}

function runShape(s: Shape, v: number): number {
  return s.kind === "a" ? apply(s.f, v) : s.n
}

// Module constants.
export const fixedConstants = [increment, (n: number): number => n]
export const cLen: number = [(n: number): number => n].length
export const cInc: number = [increment].length
export const cSlice: number = [increment].slice(0).length
export const cParam: number = [(h: Unary): number => h(1)].length
export const cIdx: boolean = [increment][0] === undefined
export const cIte: number = [increment][0] === undefined ? 1 : 2
export const fixedCPassed: number = apply(increment, 2)
export const steps = [increment]
export const steps2 = [increment, increment]
export const cJoined: number = steps.concat(steps2).length

// Rejected by Lean before the task.
export function inPlace(v: number): number {
  return [(n: number): number => n].length
}

export function iterated(v: number): number {
  let r = 0
  for (const g of [(n: number): number => n]) r = r + 1
  return r
}

export function slicedGeneric(v: number): number {
  const xs = [increment, (n: number): number => n].slice(1)
  return xs.length
}

export function slicedInPlace(v: number): number {
  return [increment, (n: number): number => n].slice(1).length
}

export function passed(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = apply(h, pos(v)) } catch { return r }
  return r
}

export function mapped(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = [pos(v)].map(h).length } catch { return r }
  return r
}

export function passedLocal(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = apply(f, pos(v)) } catch { return r }
  return f(r)
}

export function carriedFunction(v: number): number {
  let r = 0
  let f: Unary = (n) => n
  try { r = 1; f = increment; r = f(pos(v)) } catch { return f(r) }
  return r
}

export function indexedInPlace(v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  const g = o ?? [(n: number): number => n][0]
  return g === undefined ? 0 : g(v)
}

export function ownParameter(v: number): number {
  let r = 0
  const f = (h: Unary): number => h(1)
  try { r = 1; r = f(increment) + pos(v) } catch { return r }
  return r
}

export function passedArray(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = applyAll([h, pos], v) } catch { return r }
  return r
}

export function passedArrayLocal(h: (n: number) => number, v: number): number {
  let r = 0
  const hs = [h]
  try { r = 1; r = applyAll(hs, pos(v)) } catch { return r }
  return r
}

export function lambdaThrows(v: number): number {
  let r = 0
  try { r = 1; r = apply((n) => { if (n < 2) throw new Error("q"); return n }, v) } catch { return r }
  return r
}

export function opFieldPassed(v: number): number {
  const o: Op = { run: (n) => pos(n) }
  let r = 0
  try { r = 1; r = apply(o.run, v) } catch { return r }
  return r
}

export function mapPos(v: number): number {
  let r = 0
  try { r = 1; r = [v].map(pos).length } catch { return r }
  return r
}

export function conditionPassed(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = apply(v > 1 ? h : pos, v) } catch { return r }
  return r
}

export function carriedLocalPassed(v: number): number {
  let r = 0
  let f: Unary = (n) => n
  try { r = 1; f = pos; r = apply(f, v) } catch { return apply(f, 1) + r }
  return r
}

export function carriedNoHandler(v: number): number {
  let r = 0
  let f: Unary = (n) => n
  try { r = 1; f = increment; r = f(pos(v)) } catch { return r }
  return r
}

export function finallyFn(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = pos(v) } catch { r = 5 } finally { r = r + apply(h, 1) }
  return r
}

export function handlerFn(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = pos(v) } catch { r = apply(h, r) }
  return r
}

export function loopInTry(h: (n: number) => number, v: number): number {
  let r = 0
  try { while (r < 3) { r = r + apply(h, pos(v)) } } catch { return r }
  return r
}

export function nestedTry(h: (n: number) => number, v: number): number {
  let r = 0
  let s = 0
  try { s = 1; try { r = 1; r = apply(h, pos(v)) } catch { r = apply(h, 9) } s = pos(v - 1) } catch { return r + s }
  return r
}

export function indexed(v: number): number {
  const g = [(n: number): number => n][0]
  return g === undefined ? 0 : 1
}

export function concatInPlace(v: number): number {
  return [(n: number): number => n].concat([(n: number): number => n]).length
}

export function nestedLen(v: number): number {
  return [[(n: number): number => n]].length
}

export function incInPlace(v: number): number {
  return [increment].length
}

export function condLen(v: number): number {
  return (v > 1 ? [(n: number): number => n] : [increment, increment]).length
}

export function eqUndef(v: number): number {
  return [(n: number): number => n][0] === undefined ? 0 : 1
}

export function mapToFns(v: number): number {
  return [v].map((x) => (n: number): number => n + x).length
}

export function spreadIn(v: number): number {
  return [...[(n: number): number => n]].length
}

export function ifLen(v: number): number {
  if ([(n: number): number => n].length > 0) return 1
  return 0
}

export function mapOf(v: number): number {
  return new Map([[v, (n: number): number => n]]).size
}

export function dropParam(v: number): number {
  return [(): number => 1].length
}

export function throwerIn(v: number): number {
  return [(n: number): number => { throw new Error("x") }].length
}

export function typed(v: number): number {
  return ([(n) => n] as Unary[]).length
}

export function nzNames(v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  const p: Unary | undefined = v > 0 ? (n) => n : undefined
  const g = o ?? p
  return g === undefined ? 0 : g(v)
}

export function slicedDropped(v: number): number {
  [increment].slice(0)
  return v
}

export function sliceCalled(v: number): number {
  const xs = [increment, (n: number): number => n].slice(1)
  const g = xs[0]
  return g === undefined ? 0 : g(v)
}

export function slicePassed(v: number): number {
  return applyAll([increment, (n: number): number => n].slice(1), v)
}

export function sliceReturned(v: number): readonly Unary[] {
  return [increment, (n: number): number => n].slice(1)
}

export function sliceMapped(v: number): number {
  return [increment, (n: number): number => n].slice(1).map((g) => g(v)).length
}

export function atFn(v: number): number {
  return [increment].at(-1) === undefined ? 0 : 1
}

export function includesFn(v: number): number {
  return [v].map((n) => increment).length
}

export function iterNested(v: number): number {
  let r = v
  for (const gs of [[increment]]) r = r + gs.length
  return r
}

export function mapGetTest(v: number): number {
  return new Map([[1, increment]]).get(v) === undefined ? 0 : 1
}

export function tupleRead(v: number): number {
  return ([v, increment] as const)[0]
}

export function flat(v: number): number {
  return [[increment]].flat().length
}

export function lambdaBody(v: number): number {
  return [v].map((n) => [increment].length).length
}

export function lambdaLocal(v: number): number {
  const f = (n: number): number => [increment].length + n
  return f(v)
}

export function typeofIn(v: number): number {
  return typeof [increment][0] === "function" ? 1 : 0
}

export function condIn(v: number): number {
  return [increment][0] ? 1 : 0
}

export function notIn(v: number): number {
  return ![increment][0] ? 1 : 0
}

export function constLen(v: number): number {
  return fixedConstants.length
}

export function constIdx(v: number): number {
  const f = fixedConstants
  return v
}

export function twiceIn(h: Unary, v: number): number {
  let r = 0
  try { r = 1; const g = twice(h); r = g(pos(v)) } catch { return r }
  return r
}

export function optPassed(h: Unary, v: number): number {
  let r = 0
  try { r = 1; r = opt(pos(v), h); r = r + opt(v) } catch { return r }
  return r
}

export function lenInTry(v: number): number {
  let r = 0
  try { r = 1; r = [increment].length + pos(v) } catch { return r }
  return r
}

export function forUnusedInTry(v: number): number {
  let r = 0
  try { for (const g of [increment]) { r = r + pos(v) } } catch { return r }
  return r
}

export function forParams(hs: readonly Unary[], v: number): number {
  let r = 0
  try { for (const g of hs) { r = r + 1; r = apply(g, pos(v)) } } catch { return r }
  return r
}

export function filterIn(h: (n: number) => boolean, v: number): number {
  let r = 0
  try { r = 1; r = [pos(v), 2].filter(h).length } catch { return r }
  return r
}

export function findIn(h: (n: number) => boolean, v: number): number {
  let r = 0
  try { r = 1; r = [pos(v), 2].find(h) ?? 9 } catch { return r }
  return r
}

export function someEvery(h: (n: number) => boolean, v: number): number {
  let r = 0
  try { r = 1; if ([pos(v)].some(h) && [1].every(h)) r = 4 } catch { return r }
  return r
}

export function chainIn(xs: readonly number[] | undefined, v: number): number {
  let r = 0
  try { r = 1; r = xs?.map(pos).length ?? pos(v) } catch { return r }
  return r
}

export function chainOpt(v: number): number {
  const xs: readonly number[] | undefined = v > 1 ? [v] : undefined
  let r = 0
  try { r = 1; r = xs?.map(pos).length ?? pos(v) } catch { return r }
  return r
}

export function chainFind(h: (n: number) => boolean, v: number): number {
  const xs: readonly number[] | undefined = v > 1 ? [v] : undefined
  let r = 0
  try { r = 1; r = xs?.find(h) ?? pos(v) } catch { return r }
  return r
}

export function nested2(h: Unary, v: number): number {
  let r = 0
  let s = 0
  try { s = 1; try { pos(v - 1); s = apply(h, 3) } finally { r = apply(h, s) } } catch { return r + s }
  return r + s
}

export function lambdaWithTry(h: Unary, v: number): number {
  const f = (n: number): number => { let q = 0; try { q = 1; q = apply(h, pos(n)) } catch { return q } return q }
  return f(v)
}

export function carriedCopy(v: number): number {
  let r = 0
  const f = (n: number): number => n
  let g = f
  try { r = 1; g = increment; r = g(pos(v)) } catch { return g(r) }
  return r
}

export function carriedFinally(v: number): number {
  let f: Unary = (n) => n
  let r = 0
  try { f = increment; r = pos(v) } catch { r = 3 } finally { r = f(r) }
  return r
}

export function carriedInner(v: number): number {
  let r = 0
  try { r = 1; let f: Unary = (n) => n; try { f = increment; r = f(pos(v)) } catch { r = f(8) } r = pos(v - 1) } catch { return r }
  return r
}

export function carriedLoop(v: number): number {
  let r = 0
  let f: Unary = increment
  try { while (r < 5) { const g = f; f = (n) => g(n) + 1; r = f(pos(v)) + r } } catch { return f(r) }
  return r
}

export function deepOwn(v: number): number {
  let r = 0
  const f = (n: number): number => { const k = (h: Unary): number => h(n); return k(increment) }
  try { r = 1; r = f(pos(v)) } catch { return r }
  return r
}

export function opRun(o: Op, v: number): number {
  let r = 0
  const f = (n: number): number => apply(o.run, n)
  try { r = 1; r = f(pos(v)) } catch { return r }
  return r
}

export function opRunIn(v: number): number {
  const o: Op = { run: increment }
  let r = 0
  const f = (n: number): number => apply(o.run, n)
  try { r = 1; r = f(pos(v)) } catch { return r }
  return r
}

export function mapDropped(v: number): number {
  [v].map((n) => (m: number): number => n + m)
  return v
}

export function mapDroppedCond(v: number): number {
  v > 1 ? [v].map((n) => (m: number): number => n + m) : [v].map((n) => increment)
  return v
}

export function chainLen(v: number): number {
  return [[increment]][0]?.length ?? 7
}

export function chainIdx(v: number): number {
  return [[increment]][0]?.[0] === undefined ? 0 : 1
}

export function idxNested(v: number): number {
  const g = [[increment]][0]
  return g === undefined ? 0 : g.length
}

export function switchLen(v: number): number {
  switch ([increment].length) { case 1: return 4; default: return 5 }
}

export function whileLen(v: number): number {
  let r = 0
  while ([increment, increment].length > r) r = r + 1
  return r
}

export function whileIdx(v: number): number {
  let r = 0
  while (r < 2 && [increment][r] !== undefined) r = r + 1
  return r
}

export function template(v: number): number {
  return `${[increment].length}!`.length
}

export function nzInTry(h: Unary, v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  let r = 0
  try { r = 1; r = apply(o ?? h, pos(v)) } catch { return r }
  return r
}

export function nzInTryLit(v: number): number {
  let r = 0
  try { r = 1; const g = [increment][v] ?? pos; r = g(v) } catch { return r }
  return r
}

export function condMultiIn(v: number): number {
  return (v > 1 ? [(n: number): number => n][0] : [(n: number): number => n + 1][0]) === undefined ? 0 : 1
}

export function mixedTupleIn(h: Unary, v: number): number {
  const g = ([h, increment] as const)[0]
  return g(v)
}

export function tupleArrLen(v: number): number {
  return [[1, increment] as const].length
}

export function tupleArrTry(v: number): number {
  let r = 0
  try { r = 1; r = [[pos(v), increment] as const].length } catch { return r }
  return r
}

export function assertedIn(v: number): number {
  return ([increment] as Unary[]).length
}

export function assertedIdx(v: number): number {
  return [increment][0]! === undefined ? 0 : 1
}

export function assertedUncalled(v: number): number {
  const g = [increment][0]!
  return v
}

export function throwerInTry(v: number): number {
  let r = 0
  try { r = 1; r = [(n: number): number => { throw new Error("x") }].length + pos(v) } catch { return r }
  return r
}

export function throwerCall(v: number): number {
  let r = 0
  try { r = 1; r = [v].map((n): number => { throw new Error("x") }).length } catch { return r }
  return r
}

export function throwsDirect(h: Unary, v: number): number {
  let r = 0
  try { r = 1; r = apply((n) => { r; if (n < 2) throw n; return h(n) }, v) } catch { return r }
  return r
}

export function sliceTwo(v: number): number {
  return [increment].concat([increment]).slice(1).length
}

export function sliceMappedFn(v: number): number {
  return [v].map((n) => (m: number): number => n + m).slice(1).length
}

export function mapEntriesLen(v: number): number {
  let r = 0
  for (const e of new Map([[v, increment]])) r = r + e.length
  return r
}

export function forLabelled(v: number): number {
  let r = 0
  outer: for (const g of [increment, increment]) { while (r < 9) { r = r + 1; if (r > 3) continue outer } }
  return r
}

export function forOption(v: number): number {
  let r = 0
  for (const g of [increment, undefined]) { r = g === undefined ? r + 5 : r + 1 }
  return r
}

export function forNestedUn(v: number): number {
  let r = 0
  for (const gs of [[increment], [increment]]) { for (const g of gs) r = r + 1 }
  return r
}

export function forCond(v: number): number {
  let r = 0
  for (const g of v > 1 ? [increment] : [increment, increment]) r = r + 1
  return r
}

export function lambdaInner(v: number): number {
  const f = (n: number): number => { let q = 0; for (const g of [increment]) q = q + 1; return q }
  return f(v)
}

// A callback that only throws names no result type.
export function throwerWide(v: number): number {
  return [v].map<number | undefined>((n): number => { throw new Error("x") }).length
}

export function throwerPlain(v: number): number {
  return [v].map((n): number => { throw new Error("x") }).length
}

export function throwerLet(v: number): number {
  const xs = [v].map((n): number => { throw new Error("x") })
  return xs.length
}

export function throwerLandsWider(v: number): number {
  let r = 0
  try { r = [v].map<number | undefined>((n): number => { throw new Error("x") }).length } catch { return r + 1 }
  return r
}

export function chainLit(v: number): number {
  return (v > 1 ? [increment] : undefined)?.slice(0).length ?? 5
}

export function nullishUncalled(v: number): number {
  const g = [increment][v] ?? increment
  return v
}

export function tupleUncalled(v: number): number {
  const g = ([1, increment] as const)[1]
  return v
}

export function tryAfterMapped(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = [pos(v)].map(f).length } catch { return r }
  return f(r)
}

// The declaration throws a declared record, which is the error type a call names.
export function declaredError(h: Unary, v: number): number {
  let r = 0
  try { r = 1; if (v < 1) throw { code: 1 } satisfies Failure as Failure; r = apply(h, v) } catch { return r }
  return r
}

// The exception leaves the `try`, from its handler and from its finalizer.
export function handlerThrows(h: Unary, v: number): number {
  let r = 0
  try { r = 1; r = apply(h, pos(v)) } catch { r = apply(h, pos(v)) }
  return r
}

export function finalizerThrows(h: Unary, v: number): number {
  let r = 0
  try { r = pos(v + 1) } finally { r = apply(h, pos(v)) }
  return r
}

// The right operand's functions have their type, the left one's none.
export function nullishLeftOpen(h: Unary, v: number): number {
  let r = 0
  const g = [increment][v] ?? h
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}

export function optionLeftOpen(hs: readonly Unary[], v: number): number {
  let r = 0
  const g = [(): number => 1][v] ?? hs[0]
  try { r = 1; r = g === undefined ? 0 : g(pos(v)) } catch { return r }
  return r
}

// A function that drops a parameter of its place is adapted where it lands.
export function droppedTested(v: number): number {
  return [(): number => 1][v] === undefined ? 0 : 1
}

export function droppedSliced(v: number): number {
  const k: readonly Unary[] = [(): number => 1].slice(0)
  return k.length
}

export function droppedSlicedPassed(v: number): number {
  return applyAll([(): number => 1].slice(0), v)
}

// A receiver whose name begins another name of the call, or that its own argument names: a row writes its receiver where it
// writes it, whatever the arguments say.
export function prefixConcatLen(v: number): number {
  return steps.concat(steps2).length
}

export function prefixSlice(v: number): number {
  return steps.slice(steps2.length).length
}

export function prefixSliceEnd(v: number): number {
  return steps2.slice(0, steps.length).length
}

export function prefixSliceCallee(v: number): number {
  return steps.slice(lengthOf(steps2) - v).length
}

export function prefixFilter(v: number): number {
  return applyAll(steps.filter((g) => steps2.length > 1), v)
}

export function prefixFilterIndexed(v: number): number {
  return steps.filter((g, i) => i < steps2.length).length
}

export function prefixMap(v: number): number {
  return steps.map((g) => g(steps2.length)).length
}

export function prefixMapToFns(v: number): number {
  return applyAll(steps.map((g) => steps2[v] ?? g), v)
}

export function prefixFind(v: number): number {
  const g = steps.find((h) => steps2.length > v)
  return g === undefined ? 0 : g(v)
}

export function prefixSome(v: number): number {
  return steps.some((g) => steps2.length > v) && steps.every((g) => steps2.length > 1) ? 1 : 0
}

export function prefixReduce(v: number): number {
  return steps.reduce((a, g) => g(a) + steps2.length, v)
}

// A literal with control characters, which mark the receiver's place in the text of a row.
export function controlCharacters(v: number): number {
  return steps.map((g) => "\u0000receiver\u0000".length).length + steps.reduce((a, g) => a + "\u0000receiver\u0000".length, v)
}

export function selfConcatLen(v: number): number {
  return steps.concat(steps).length
}

export function selfSlice(v: number): number {
  return steps.slice(steps.length - 1).length
}

export function selfSliceEnd(v: number): number {
  return steps.slice(0, steps.length).length
}

export function selfFilter(v: number): number {
  return steps.filter((g) => steps.length > v).length
}

export function selfMap(v: number): number {
  return steps.map((g) => g(steps.length)).length
}

export function prefixInTry(v: number): number {
  let r = 0
  try { r = 1; r = applyAll(steps.concat(steps2), pos(v)) + steps.slice(steps2.length - v).length } catch { return r }
  return r
}

// Controls: accepted before it.
export function fixedPrefixConcat(v: number): number {
  return applyAll(steps.concat(steps2), v)
}

export function fixedPrefixConcatLet(v: number): number {
  const xs: readonly Unary[] = steps.concat(steps2)
  return applyAll(xs, v)
}

export function fixedSliceParameter(hs: readonly Unary[], v: number): number {
  return applyAll(hs.slice(1), v)
}

export function fixedSelfConcat(v: number): number {
  return applyAll(steps.concat(steps), v)
}

export function fixedReturnedLocal(v: number): Unary {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(pos(v)); return f } catch { return (n) => n + r }
}

export function fixedLambdaPassed(v: number): number {
  let r = 0
  try { r = 1; r = apply((n) => pos(n), v) } catch { return r }
  return r
}

export function fixedLambdaPure(v: number): number {
  let r = 0
  try { r = 1; r = apply((n) => n + 1, pos(v)) } catch { return r }
  return r
}

export function fixedLambdaCaptures(h: (n: number) => number, v: number): number {
  let r = 0
  try { r = 1; r = apply((n) => h(n), pos(v)) } catch { return r }
  return r
}

export function fixedPassedPos(v: number): number {
  let r = 0
  try { r = 1; r = applyPos(pos, v) } catch { return r }
  return r
}

export function fixedCalledInPlace(v: number): number {
  return [(n: number): number => n].map((g) => g(v)).length
}

export function fixedPassedLen(v: number): number {
  return lengthOf([(n: number): number => n])
}

export function fixedCarriedArray(v: number): number {
  let fs: readonly Unary[] = []
  let r = 0
  try { r = 1; fs = [increment]; r = pos(v) } catch { return fs.length + r }
  return applyAll(fs, r)
}

export function fixedOptionBeforeUse(v: number): number {
  const fs = [(n: number): number => n]
  const o: Unary | undefined = v > 1 ? increment : undefined
  const g = o ?? fs[0]
  return g === undefined ? 0 : g(v)
}

export function fixedSliced(v: number): number {
  const xs = [pos, (n: number): number => n].slice(1)
  return xs.length
}

export function fixedReduced(v: number): number {
  let r = 0
  const f = (a: number, b: number): number => a + b
  try { r = 1; r = [v, pos(v)].reduce(f, 0) } catch { return r }
  return r
}

export function fixedMapLocal(v: number): number {
  let r = 0
  const f = (a: number): number => a
  try { r = 1; r = [pos(v)].map(f).length } catch { return r }
  return r
}

export function fixedAdderLocal(v: number): number {
  let r = 0
  try { r = 1; const g = makeAdder(1); r = apply(g, pos(v)) } catch { return r }
  return r
}

export function fixedAdderCalled(v: number): number {
  let r = 0
  try { r = 1; const g = makeAdder(1); r = g(pos(v)) } catch { return r }
  return r
}

export function fixedReturnedFromTry(h: (n: number) => number, v: number): Unary {
  let r = 0
  try { r = 1; r = pos(v); return h } catch { return (n) => n + r }
}

export function fixedExprStmt(v: number): number {
  [(n: number): number => n]
  return v
}

export function fixedNzBound(v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  const g = o ?? pickGen(v)
  return g === undefined ? 0 : g(v)
}

export function fixedNzCall(v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  const g = o ?? makeAdder(3)
  return g(v)
}

export function fixedOrCall(v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  const g = o || makeAdder(3)
  return g(v)
}

export function fixedNzIndex(v: number): number {
  const g = [(n: number): number => n][v] ?? increment
  return g(v)
}

export function fixedNzIndexCall(v: number): number {
  const g = [(n: number): number => n][v] ?? makeAdder(1)
  return g(v)
}

export function fixedIterCalled(v: number): number {
  let r = v
  for (const g of [increment, (n: number): number => n]) r = g(r)
  return r
}

export function fixedIterVar(v: number): number {
  let r = v
  const fs = [increment]
  for (const g of fs) r = r + 1
  return r
}

export function fixedLoopAssign(v: number): number {
  let f: Unary = (n) => n
  let r = 0
  while (r < 3) { f = increment; r = f(r) }
  return f(r)
}

export function fixedLoopArr(v: number): number {
  let fs = [increment]
  let r = 0
  while (r < 3) { fs = [...fs, increment]; r = r + 1 }
  return fs.length
}

export function fixedLoopTry(v: number): number {
  let f: Unary = (n) => n
  let r = 0
  try { while (r < 3) { f = increment; r = f(pos(r + 1)) } } catch { return f(r) }
  return f(r)
}

export function fixedCondBoundInPlace(v: number): number {
  return (v > 1 ? [makeAdder(1)] : [(n: number): number => n]).length
}

export function fixedAdderArr(v: number): number {
  return [makeAdder(1)].length
}

export function fixedMapGet(v: number): number {
  const g = new Map([[1, increment]]).get(v)
  return g === undefined ? 0 : g(v)
}

export function fixedTupleLen(v: number): number {
  return ([v, increment] as const).length
}

export function fixedSliceEndCalled(v: number): number {
  const xs = [increment, (n: number): number => n].slice(0, 1)
  const g = xs[0]
  return g === undefined ? 0 : g(v)
}

export function fixedConstPassed(v: number): number {
  let r = 0
  try { r = 1; r = applyAll(fixedConstants, pos(v)) } catch { return r }
  return r
}

export function fixedTwiceLambda(v: number): number {
  let r = 0
  try { r = 1; const g = twice((n) => pos(n - 1)); r = 2; r = g(v) } catch { return r }
  return r
}

export function fixedTwiceTwice(v: number): number {
  let r = 0
  try { r = 1; r = apply(twice(twice(increment)), pos(v)) } catch { return r }
  return r
}

export function fixedCurryPass(v: number): number {
  let r = 0
  try { r = 1; const a = curry(v); r = apply(a(2), pos(v)) } catch { return r }
  return r
}

export function fixedLocalCurryPass(v: number): number {
  let r = 0
  const f = (a: number) => (b: number): number => a + b
  try { r = 1; const g = f(v); r = apply(g, pos(v)) } catch { return r }
  return r
}

export function fixedLocalInTry(v: number): number {
  let r = 0
  try { r = 1; const g = (n: number): number => pos(n); r = 5; r = g(v) } catch { return r }
  return r
}

export function fixedLocalInTryPass(v: number): number {
  let r = 0
  try { r = 1; const g = (n: number): number => n + 1; r = 5; r = apply(g, pos(v)) + g(1) } catch { return r }
  return r
}

export function fixedLocalInTryBoth(v: number): number {
  let r = 0
  try { r = 1; const g = (n: number): number => n + 1; r = 5; r = g(pos(v)); r = apply(g, 2) } catch { return r }
  return r
}

export function fixedLocalHandsOn(h: Unary, v: number): number {
  let r = 0
  try { r = 1; const g = (n: number): number => apply(h, n); r = 5; r = g(pos(v)) } catch { return r }
  return r
}

export function fixedLocalHandsInc(v: number): number {
  let r = 0
  try { r = 1; const g = (n: number): number => apply(increment, n); r = 5; r = g(pos(v)) } catch { return r }
  return r
}

export function fixedLocalHandsOutside(v: number): number {
  let r = 0
  const g = (n: number): number => apply(increment, n)
  try { r = 5; r = g(pos(v)) } catch { return r }
  return r
}

export function fixedParamCalled(h: Unary, v: number): number {
  let r = 0
  try { r = 1; r = h(pos(v)) } catch { return r }
  return r
}

export function fixedDropPassed(v: number): number {
  let r = 0
  try { r = 1; r = each((n) => n + 1, pos(v)) } catch { return r }
  return r
}

export function fixedArrInTry(v: number): number {
  let r = 0
  try { r = 1; const fs = [increment, pos]; const g = fs[1]; r = g === undefined ? 0 : g(v) } catch { return r }
  return r
}

export function fixedForInTry(v: number): number {
  let r = 0
  try { for (const g of [increment, (n: number): number => n]) { r = g(pos(v)) + r } } catch { return r }
  return r
}

export function fixedForPassInTry(v: number): number {
  let r = 0
  try { for (const g of [increment]) { r = r + 1; r = apply(g, pos(v)) } } catch { return r }
  return r
}

export function fixedMapFnsInTry(v: number): number {
  let r = 0
  try { r = 1; r = [increment, pos].map((g) => g(v)).length } catch { return r }
  return r
}

export function fixedMapToFnsInTry(v: number): number {
  let r = 0
  try { r = 1; const gs = [1, 2].map((n) => (m: number): number => n + m); r = applyAll(gs, pos(v)) } catch { return r }
  return r
}

export function fixedMapToFnsCall(v: number): number {
  let r = 0
  try { r = 1; const gs = [1, 2].map((n) => (m: number): number => pos(n - m)); r = 3; const g = gs[0]; r = g === undefined ? 0 : g(v) } catch { return r }
  return r
}

export function fixedReduceIn(h: Unary, v: number): number {
  let r = 0
  try { r = 1; r = [pos(v), 2].reduce((a, b) => a + h(b), 0) } catch { return r }
  return r
}

export function fixedReduceFns(v: number): number {
  let r = 0
  try { r = 1; r = [increment, pos].reduce((a, g) => g(a), v) } catch { return r }
  return r
}

export function fixedInnerPlainTry(h: Unary, v: number): number {
  let r = 0
  try { r = 1; try { pos(v); return apply(h, v) } catch { return apply(h, 3) } } catch { return r }
}

export function fixedInnerPlainOnly(h: Unary, v: number): number {
  let r = 0
  try { r = 1; try { apply(pos, v) } catch { apply(h, 3) } r = pos(v - 1) } catch { return r }
  return r
}

export function fixedLambdaWithTryOpen(v: number): number {
  const f = (n: number): number => { let q = 0; try { q = 1; q = apply(increment, pos(n)) } catch { return q } return q }
  return f(v)
}

export function fixedCarriedOptFn(v: number): number {
  let r = 0
  let f: Unary | undefined = increment
  try { r = 1; f = v > 1 ? pos : undefined; r = pos(v) } catch { return f === undefined ? r : f(4) }
  return f === undefined ? 0 : f(r)
}

export function fixedCarriedUsedBefore(v: number): number {
  let f: Unary = (n) => n
  let r = f(1)
  try { r = 1; f = increment; r = f(pos(v)) } catch { return f(r) }
  return r
}

export function fixedOwnLater(v: number): number {
  let r = 0
  const f = (h: Unary): number => h(1)
  r = f(increment)
  try { r = f(pos) + pos(v) } catch { return r }
  return r
}

export function fixedRecordFns(v: number): number {
  const m: Record<string, Unary> = { a: increment }
  const g = m["a"]
  return g === undefined ? 0 : g(v)
}

export function fixedShapeIn(h: Unary, v: number): number {
  let r = 0
  try { r = 1; r = runShape({ kind: "a", f: h }, pos(v)) } catch { return r }
  return r
}

export function fixedShapeInc(v: number): number {
  let r = 0
  try { r = 1; r = runShape({ kind: "a", f: increment }, pos(v)) } catch { return r }
  return r
}

export function fixedOrFn(v: number): number {
  const o: Unary | undefined = v > 1 ? increment : undefined
  return (o || increment) === undefined ? 0 : 1
}

export function fixedNzInCall(v: number): number {
  return ([increment][v] ?? makeAdder(1)) === undefined ? 0 : 1
}

export function fixedCondMulti(v: number): number {
  const g = v > 1 ? [(n: number): number => n][0] : [(n: number): number => n + 1][0]
  return g === undefined ? 0 : g(v)
}

export function fixedEmptyArr(v: number): number {
  const fs: Unary[] = []
  return fs.length
}

export function fixedEmptyMap(v: number): number {
  return new Map<number, Unary>().size
}

export function fixedForMut(v: number): number {
  let r = 0
  for (let g of [increment]) { g = pos; r = r + 1 }
  return r
}

export function fixedSliceVarTry(v: number): number {
  const fs = [increment, increment]
  let r = 0
  try { r = 1; r = fs.slice(1).length + pos(v); const g = fs[0]; r = g === undefined ? 0 : g(pos(v - 1)) } catch { return r }
  return r
}

export function fixedReduceToFnTry(v: number): number {
  let r = 0
  try { r = 1; const f = [1, 2].reduce((h: Unary, n) => (m) => h(m) + n, increment); r = f(pos(v)) } catch { return r }
  return r
}

export function fixedLitDropped(v: number): number {
  [increment]
  return v
}

export function fixedNullishDropsParameter(h: Unary, v: number): number {
  const g = [(): number => 1][v] ?? h
  return g(v)
}

export function fixedPlainCall(v: number): number {
  let r = 0
  try { r = 1; r = increment(pos(v)) } catch { return r }
  return r
}

export function fixedThrowerFind(v: number): number {
  return [v].filter((n): boolean => { throw new Error("x") }).length
}

export function fixedThrowerToProgram(v: number): number {
  return apply((n): number => { throw new Error("x") }, v)
}

export function fixedFieldNumber(v: number): number {
  let r = 0
  const f = (xs: readonly number[]): number => xs.length
  try { r = 1; r = f([pos(v)]) } catch { return r }
  return r
}

export function fixedDiscardedParameter(h: Unary, v: number): number {
  [v].map((n) => h)
  return v
}

export function fixedDiscardedCall(v: number): number {
  const f = (a: number) => (b: number): number => a + b
  f(v)
  return v
}

export function fixedNullishUncalledCall(v: number): number {
  const g = [increment][v] ?? makeAdder(1)
  return v
}

export function fixedOrUncalled(v: number): number {
  const g = [increment][v] || increment
  return v
}

export function fixedNilBoth(v: number): number {
  const o: Unary | null | undefined = v > 1 ? pos : v > 0 ? null : undefined
  const g = o ?? increment
  let r = 0
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}

export function fixedChainSlice(v: number): number {
  const xs: readonly Unary[] | undefined = v > 1 ? [increment] : undefined
  return xs?.slice(0).length ?? 5
}

export function fixedNilableLeftOpen(h: Unary, v: number): number {
  let r = 0
  const g = ([increment][v] as Unary | null | undefined) ?? h
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}

export function fixedOrLeftOpen(h: Unary, v: number): number {
  let r = 0
  const g = [increment][v] || h
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}

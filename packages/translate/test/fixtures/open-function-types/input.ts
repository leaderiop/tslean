// T-P6-177: a local `f` that holds functions and whose emitted value leaves a type open: in an array or a tuple nothing
// calls, in the result of a function, at a parameter the value drops and no argument names, at the two error types of a
// carrying `try`, and in an operand no text holds. The locals of the `fixed` functions have a use that gives the type.

function increment(n: number): number {
  return n + 1
}

function positive(n: number): number {
  if (n < 1) throw new Error("not positive")
  return n
}

function apply(h: (n: number) => number, v: number): number {
  return h(v)
}

function applyPositive(h: (n: number) => number, v: number): number {
  return h(positive(v))
}

function applyAll(hs: readonly ((n: number) => number)[], v: number): number {
  let r = v
  for (const h of hs) r = h(r)
  return r
}

type Unary = (n: number) => number

type Optional = (n?: number) => number

interface Operation {
  readonly run: Unary
}

function chosen(v: number): Unary | undefined {
  return v > 1 ? increment : undefined
}

function one(): number {
  return 1
}

// An array or a tuple of functions.
export function arrayUncalled(v: number): number {
  const f = [(n: number): number => n + 1]
  return f.length
}

export function arrayOfModuleFunction(v: number): number {
  const f = [increment]
  return f.length
}

export function arrayNested(v: number): number {
  const f = [[(n: number): number => n]]
  return f.length
}

export function arrayOfTuples(v: number): number {
  const f: [Unary, number][] = [[(n) => n, 2]]
  return f.length
}

export function arrayOfOptions(v: number): number {
  const f: (Unary | undefined)[] = [(n) => n, undefined]
  return f.length
}

export function arrayOptional(v: number): number {
  const f: Unary[] | undefined = [(n) => n]
  return v
}

export function arrayAsserted(v: number): number {
  const f = [(n: number): number => n] as Unary[]
  return f.length
}

export function arraySpread(v: number): number {
  const f = [(n: number): number => n]
  const g = [...f, increment]
  return g.length
}

export function arraySpreadInto(v: number): number {
  const g = [increment]
  const f = [...[(n: number): number => n], (n: number): number => n]
  return f.length + g.length
}

export function arrayCopied(v: number): number {
  const f = [(n: number): number => n]
  const g = f
  return g.length
}

export function arrayItem(v: number): number {
  const f = [(n: number): number => n]
  const g = f[0]
  return v
}

export function arrayIterated(v: number): number {
  let r = 0
  const f = [(n: number): number => n]
  for (const g of f) r = r + 1
  return r
}

export function arraySliced(v: number): number {
  const f = [(n: number): number => n]
  const g = f.slice(1)
  return g.length
}

export function arrayReassigned(v: number): number {
  let f = [(n: number): number => n]
  f = [increment]
  return f.length
}

export function arrayReassignedSelf(v: number): number {
  let f = [(n: number): number => n]
  f = v > 1 ? f : [increment]
  return f.length
}

export function arrayThrows(v: number): number {
  const f = [(n: number): number[] => { throw new Error("x") }]
  const g = f[0]
  return g === undefined || v > 1 ? v : g(v).length
}

export function arrayNestedThrows(v: number): number {
  const f = [[(n: number): number[] => { throw new Error("x") }]]
  const g = f[0]
  return g === undefined || v > 1 ? v : g.length
}

export function arrayDrops(v: number): number {
  const f: Unary[] = [() => 1]
  return f.length
}

export function arrayDropsNil(v: number): number {
  const f: Optional[] = [() => 1]
  const g = f[0]
  return g === undefined ? 0 : g()
}

export function arrayCurried(v: number): number {
  const f = [(a: number) => (b: number): number => a + b]
  const g = f[0]
  if (g !== undefined) g(v)
  return v
}

export function arrayMapped(v: number): number {
  const f = [1, 2].map((k) => (n: number): number => n + k)
  return f.length
}

export function arrayMappedBlock(v: number): number {
  const f = [1, 2].map((k) => { return (n: number): number => n + k })
  return f.length
}

export function arrayMappedThrows(v: number): number {
  const f = [1, 2].map((k) => (n: number): number[] => { throw new Error("x") })
  const g = f[0]
  return g === undefined || v > 1 ? v : g(v).length
}

export function arrayInLambda(v: number): number {
  const g = (): number => { const f = [(n: number): number => n]; return f.length }
  return g()
}

export function arrayInTry(v: number): number {
  let r = 0
  try { r = 1; const f = [(n: number): number => n]; r = positive(v); r = f.length } catch { return r }
  return r
}

export function arrayThrowsOption(v: number): number {
  const f: (((n: number) => number[]) | undefined)[] = [(n: number): number[] => { throw new Error("x") }, undefined]
  const g = f[0]
  return g === undefined || v > 1 ? v : g(v).length
}

export function arrayThrowsConditional(v: number): number {
  const f = v > 5 ? [(n: number): number[] => { throw new Error("x") }] : [(n: number): number[] => { throw new Error("x") }]
  const g = f[0]
  return g === undefined || v > 1 ? v : g(v).length
}

export function arrayDropsNilOption(v: number): number {
  const f: (Optional | undefined)[] = [() => 1]
  const g = f[0]
  return g === undefined ? 0 : g()
}

export function arrayOtherCallback(v: number): number {
  const f = [(n: number): number => n]
  return f.length + [1].map(increment).length
}

export function arrayOtherReceiver(v: number): number {
  const f = [(n: number): number => n]
  const g = [increment]
  return f.length + g.map((h) => h(v)).length
}

export function mapValues(v: number): number {
  const f = new Map([["a", (n: number): number => n]])
  return f.size
}

export function tupleUncalled(v: number): number {
  const f: [Unary, number] = [(n) => n + 1, 2]
  return f[1]
}

export function tupleOfModuleFunction(v: number): number {
  const f: [Unary, number] = [increment, 2]
  return f[1]
}

export function tupleOfArray(v: number): number {
  const f: [Unary[], number] = [[(n) => n], 2]
  return f[1]
}

export function tupleHalfOpen(v: number): number {
  const f: [Unary, Unary] = [positive, (n) => n]
  return v
}

export function tupleDropsNil(v: number): number {
  const f: [Optional, number] = [() => 1, 2]
  const [g] = f
  return g()
}

export function tupleThrows(v: number): number {
  const f: [(n: number) => number[], number] = [(n: number): number[] => { throw new Error("x") }, 2]
  const [g] = f
  return v > 1 ? v : g(v).length
}

export function tupleOneCalled(v: number): number {
  const f: [Unary, Unary] = [(n) => n, (n) => n + 1]
  const [g] = f
  return g(v)
}

export function destructured(v: number): number {
  const [f] = [(n: number): number => n]
  return v
}

export function destructuredHalf(v: number): number {
  const [f, g] = [(n: number): number => n, increment]
  return f(v)
}

export function destructuredThrows(v: number): number {
  const [f] = [(n: number): number[] => { throw new Error("x") }]
  return v > 1 ? v : f(v).length
}

export function destructuredLocal(v: number): number {
  const f = [(n: number): number => n]
  const [g] = f
  return v
}

// A function that returns a function.
export function returned(v: number): number {
  const f = (a: number) => (b: number): number => a + b
  f(v)
  return v
}

export function returnedModuleFunction(v: number): number {
  const f = (a: number) => increment
  f(v)
  return v
}

export function returnedTwice(v: number): number {
  const f = (a: number) => (b: number) => (c: number): number => a + b + c
  const g = f(v)
  g(v)
  return v
}

export function returnedArray(v: number): number {
  const f = (a: number): Unary[] => [(n) => n]
  f(v)
  return v
}

export function returnedOption(v: number): number {
  const f = (a: number): Unary | undefined => a > 1 ? (n) => n : undefined
  f(v)
  return v
}

export function returnedBlock(v: number): number {
  const f = (a: number) => { return (b: number): number => a + b }
  f(v)
  return v
}

export function returnedThrows(v: number): number {
  const f = (a: number) => (b: number): number[] => { throw new Error("x") }
  const g = f(v)
  return v > 1 ? v : g(v).length
}

export function returnedDropsNil(v: number): number {
  const f = (a: number): Optional => () => 1
  const g = f(v)
  return g()
}

export function returnedDropsResult(v: number): number {
  const f: (a: number) => Optional = (a: number): (() => number) => () => 1
  const g = f(v)
  return g()
}

export function returnedDropsOption(v: number): number {
  const f: (a: number) => Optional | undefined = (a: number): (() => number) | undefined => a > 1 ? undefined : () => 1
  const g = f(v)
  return g === undefined ? 0 : g()
}

export function returnedConditional(v: number): number {
  const f = v > 1 ? (a: number) => increment : (a: number) => (n: number): number => n
  f(v)
  return v
}

export function returnedMapped(v: number): number {
  const f = (a: number) => (b: number): number => a + b
  const g = [1, 2].map(f)
  return g.length
}

// A parameter the value drops, which no argument names.
export function droppedOmitted(v: number): number {
  const f: Optional = () => 1
  return f()
}

export function droppedUndefined(v: number): number {
  const f: (n: number | undefined) => number = () => 1
  return f(undefined)
}

export function droppedNull(v: number): number {
  const f: (n: number | null) => number = () => 1
  return f(null)
}

export function droppedNils(v: number): number {
  const f: (ns: (number | undefined)[]) => number = () => 1
  return f([undefined])
}

export function droppedConditionalNil(v: number): number {
  const f: (n: number | undefined) => number = () => 1
  return f(v > 1 ? undefined : undefined)
}

export function droppedSecond(v: number): number {
  const f: (a: number, n?: number) => number = () => 1
  return f(1)
}

export function droppedAfterTaken(v: number): number {
  const f: (a: number, n?: number) => number = (a) => a
  return f(v)
}

export function droppedFunction(v: number): number {
  const f: (h: Unary) => number = () => 1
  return f((n) => n)
}

export function droppedFunctions(v: number): number {
  const f: (hs: Unary[]) => number = () => 1
  return f([(n) => n])
}

export function droppedCopied(v: number): number {
  const f: Optional = () => 1
  const g = f
  return g()
}

export function droppedConditional(v: number): number {
  const f: Optional = v > 1 ? () => 1 : () => 2
  return f()
}

export function droppedOption(v: number): number {
  const f: Optional | undefined = v > 1 ? () => 1 : undefined
  return f === undefined ? 0 : f()
}

export function droppedReturned(v: number): number {
  const f: (a?: number) => Unary = () => (n) => n
  const g = f()
  return g(v)
}

export function droppedModuleFunction(v: number): number {
  const f: Optional = one
  return f()
}

export function droppedThrows(v: number): number {
  const f: Optional = (): number => { throw new Error("x") }
  return f()
}

// A function used at two error types, that of a `try` that carries a local first.
export function tryAndAfter(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)) } catch { return r }
  return f(r)
}

export function tryAndAfterCallback(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)) } catch { return r }
  return [r].map(f).length
}

export function tryAndAfterArgument(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)) } catch { return r }
  return apply(f, r)
}

export function tryAndAfterCopied(v: number): number {
  let r = 0
  const f = (n: number): number => n
  const g = f
  try { r = 1; r = g(positive(v)) } catch { return r }
  return f(r)
}

export function tryAndAfterInline(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = [positive(v)].map((k) => f(k)).length } catch { return r }
  return f(r)
}

export function tryAndAfterLoop(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; while (r < 3) { r = r + f(positive(v)) } } catch { return r }
  return f(r)
}

export function tryAndField(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); const o: Operation = { run: f } } catch { return r }
  return r
}

export function tryAndFixedArgument(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); r = applyPositive(f, r) } catch { return r }
  return r
}

export function tryAndClosure(v: number): number {
  let r = 0
  const f = (n: number): number => n
  const g = (n: number): number => f(n)
  try { r = 1; r = f(positive(v)) } catch { return r }
  return g(r)
}

export function tryAndFieldClosure(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); const o: Operation = { run: (n) => f(n) } } catch { return r }
  return r
}

export function tryAndFixedClosure(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); const q = applyPositive((n) => f(n), r); r = q } catch { return r }
  return r
}

export function tryReturns(v: number): Unary {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); return f } catch { return increment }
}

export function tryReturnsClosure(v: number): Unary {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); return (n) => f(n) } catch { return increment }
}

export function tryAndItems(v: number): number {
  let r = 0
  const f = [(n: number): number => n]
  try { r = 1; for (const g of f) r = g(positive(v)); r = f.map((g) => g(1)).length } catch { return r }
  return r
}

export function tryAndReturned(v: number): Unary {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)) } catch { return increment }
  return v > 3 ? increment : f
}

export function tryAndReturnedClosure(v: number): Unary {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)) } catch { return increment }
  return (n) => f(n)
}

export function tryAndAssigned(v: number): number {
  let r = 0
  const f = (n: number): number => n
  let g = increment
  try { r = 1; r = f(positive(v)) } catch { return r }
  g = f
  return g(r)
}

export function tryAndAssignedClosure(v: number): number {
  let r = 0
  let g = increment
  const f = (n: number): number => n
  try { r = f(positive(v)); g = (n) => f(n) } catch { return r }
  return g(r)
}

export function tryAndAfterArray(v: number): number {
  let r = 0
  const f = [(n: number): number => n]
  try { r = 1; for (const g of f) r = g(positive(v)) } catch { return r }
  for (const g of f) r = g(r)
  return r
}

export function tryTwo(v: number): number {
  let r = 0
  let s = "a"
  const f = (n: number): number => n
  try { r = f(positive(v)) } catch { r = 1 }
  try { s = "b"; const q = f(positive(v)); s = "cc" } catch { s = "ddd" }
  return r + s.length
}

export function tryNested(v: number): number {
  let r = 0
  let s = "a"
  const f = (n: number): number => n
  try { r = 1; try { s = "bb"; const q = f(positive(v)); s = "c" } catch { s = "ddd" } r = f(r) } catch { return r }
  return r + s.length
}

export function tryThrows(v: number): number {
  let r = 0
  const f = (n: number): number => { if (n < 1) throw new Error("x"); return n }
  try { r = 1; r = f(v) } catch { return r }
  return r
}

export function tryThrower(v: number): number {
  let r = 0
  const f = (n: number): number => positive(n)
  try { r = 1; r = f(v) } catch { return r }
  return r
}

export function tryCaptures(h: Unary, v: number): number {
  let r = 0
  const f = (n: number): number => h(n)
  try { r = 1; r = f(positive(v)) } catch { return r }
  return r
}

export function tryCapturesArgument(h: Unary, v: number): number {
  let r = 0
  const f = (n: number): number => apply(h, n)
  try { r = 1; r = f(positive(v)) } catch { return r }
  return r
}

export function tryInsideCaptures(h: Unary, v: number): number {
  let r = 0
  try { r = 1; const f = (n: number): number => h(n); r = f(positive(v)) } catch { return r }
  return r
}

// An operand that no text holds, of a function that only throws.
export function nilNot(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return !f(v) === undefined ? 1 : 2
}

export function nilNotNot(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return !!f(v) === undefined ? 1 : 2
}

export function nilConcatenated(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  return "a" + f(v) === null ? 1 : 2
}

export function nilTemplate(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  return undefined === `a${f(v)}` ? 1 : 2
}

export function nilEqual(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  return (f(v) === "a") === null ? 1 : 2
}

export function nilLess(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  return (f(v) < "b") === null ? 1 : 2
}

export function nilAnd(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  const r = f(v)
  return (v > 1 && r) === null ? 1 : 2
}

export function nilConditional(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  const r = f(v)
  return (v > 1 ? !r : false) === null ? 1 : 2
}

export function discardedNot(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  ;!f(v)
  return v
}

export function discardedConcatenated(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  ;"a" + f(v)
  return v
}

// A use gives the type: the text has no ascription.
export function fixedArrayCalled(v: number): number {
  const f = [(n: number): number => n + 1]
  const g = f[0]
  return g === undefined ? 0 : g(v)
}

export function fixedArrayIterated(v: number): number {
  let r = v
  const f = [(n: number): number => n + 1]
  for (const g of f) r = g(r)
  return r
}

export function fixedArrayNested(v: number): number {
  let r = v
  const f = [[(n: number): number => n + 1]]
  for (const g of f) for (const h of g) r = h(r)
  return r
}

export function fixedArrayNullish(v: number): number {
  const f = [(n: number): number => n]
  const g = f[0] ?? increment
  return g(v)
}

export function fixedArrayNullishRight(v: number): number {
  const f = [(n: number): number => n]
  const g = chosen(v) ?? f[0]
  return g === undefined ? 0 : g(v)
}

export function fixedArrayArgument(v: number): number {
  const f = [(n: number): number => n + 1]
  return applyAll(f, v)
}

export function fixedArrayMapped(v: number): number {
  const f = [(n: number): number => n]
  return f.map((g) => g(v)).length
}

export function fixedArrayReturned(v: number): Unary[] {
  const f = [(n: number): number => n]
  return f
}

export function fixedArrayAssigned(v: number): number {
  let g: Unary[] = [increment]
  const f = [(n: number): number => n]
  g = f
  return g.length
}

export function fixedArrayThrower(v: number): number {
  const f = [positive]
  return f.length
}

export function fixedArrayParameter(h: Unary, v: number): number {
  const f = [h, (n: number): number => n]
  return f.length
}

export function fixedArrayConcatenated(v: number): number {
  const g: Unary[] = [positive]
  const f = g.concat([increment])
  return f.length
}

export function fixedArrayMappedThrower(v: number): number {
  const f = [1, 2].map((k) => positive)
  return f.length
}

export function fixedArrayOneThrows(v: number): number {
  const f = [(n: number): number[] => [n], (n: number): number[] => { throw new Error("x") }]
  const g = f[0]
  return g === undefined ? v : g(v).length
}

export function fixedArrayRecords(v: number): number {
  const f: Operation[] = [{ run: (n) => n }]
  return f.length
}

export function fixedArrayEmpty(v: number): number {
  const f: Unary[] = []
  return f.length
}

export function fixedTupleCalled(v: number): number {
  const f: [Unary, number] = [(n) => n, 2]
  const [g] = f
  return g(v)
}

export function fixedDestructured(v: number): number {
  const [f] = [(n: number): number => n]
  return f(v)
}

export function fixedReturnedCalled(v: number): number {
  const f = (a: number) => (b: number): number => a + b
  const g = f(v)
  return g(v)
}

export function fixedReturnedKept(v: number): number {
  const f = (a: number) => (b: number): number => a + b
  const g = f(v)
  return v
}

export function fixedReturnedOn(v: number): Unary {
  const f = (a: number) => (b: number): number => a + b
  return f(v)
}

export function fixedDroppedNamed(v: number): number {
  const f: Optional = () => 1
  return f(v)
}

export function fixedDroppedOnce(v: number): number {
  const f: Optional = () => 1
  return f() + f(v)
}

export function fixedDroppedArgument(v: number): number {
  const f: Optional = () => 1
  return f() + apply(f, v)
}

export function fixedDroppedCallback(v: number): number {
  const f: Unary = () => 1
  return [1].map(f).length
}

export function fixedDroppedCopied(v: number): number {
  const f: Optional = () => 1
  const g = f
  return g(v)
}

export function fixedReturnedOption(v: number): number {
  const g = (a: number): Optional | undefined => a > 1 ? undefined : (n) => n === undefined ? 1 : n
  const f = g(v)
  return f === undefined ? 0 : f()
}

export function fixedDroppedThrows(v: number): number {
  const f: Unary = (): number => { throw new Error("x") }
  return apply(f, v)
}

export function fixedDroppedOneBranch(v: number): number {
  const f: Optional = v > 1 ? () => 1 : (n) => n === undefined ? 1 : n
  return f()
}

export function fixedTryOnly(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)) } catch { return r }
  return r
}

export function fixedTryArgument(v: number): number {
  let r = 0
  const f = (n: number): number => n
  try { r = 1; r = f(positive(v)); r = apply(f, r) } catch { return r }
  return r
}

export function fixedTryCapturesNumber(v: number): number {
  let r = 0
  const k = v
  const f = (n: number): number => n + k
  try { r = 1; r = f(positive(v)) } catch { return r }
  return r
}

export function fixedClosure(v: number): number {
  const f = (n: number): number => { if (n < 1) throw new Error("x"); return n }
  const g = (n: number): number => f(n)
  return g(v)
}

export function fixedTryAfterFirst(v: number): number {
  let r = 0
  const f = (n: number): number => n
  r = f(v)
  try { r = 1; r = f(positive(v)) } catch { return r }
  return f(r)
}

export function fixedTrySameState(v: number): number {
  let r = 0
  let s = 0
  const f = (n: number): number => n
  try { r = f(positive(v)) } catch { r = 1 }
  try { s = f(positive(v)) } catch { s = 1 }
  return r + s
}

export function fixedTryPlain(v: number): number {
  const f = (n: number): number => n
  try { return f(positive(v)) } catch { return f(3) }
}

export function fixedTryInside(v: number): number {
  let r = 0
  try { r = 1; const f = (n: number): number => n; r = f(positive(v)); r = f(r) } catch { return r }
  return r
}

export function fixedTryReturned(v: number): number {
  let r = 0
  const g = (a: number) => (b: number): number => a + b
  const f = g(v)
  try { r = 1; r = f(positive(v)) } catch { return r }
  return r
}

export function fixedNilArithmetic(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return f(v) + 1 === undefined ? 1 : 2
}

export function fixedNilLess(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return (f(v) < 3) === null ? 1 : 2
}

export function fixedNilLessRight(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return (3 < f(v)) === null ? 1 : 2
}

export function fixedNilNumberInString(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return "a" + f(v) === null ? 1 : 2
}

export function fixedNilAnd(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  return (v > 1 && f(v)) === null ? 1 : 2
}

export function fixedNilConditional(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  return (v > 1 ? !f(v) : false) === null ? 1 : 2
}

export function fixedNilConditionalElse(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  return (v > 1 ? false : !f(v)) === null ? 1 : 2
}

// Local functions stored in a list, a map or another local that is written later (T-P6-270). A store gives a function its type
// only where the local it goes into has one of its own: in a list built from the function, both are open. In each `fixed`
// function a use gives `f` its type.

type Unary = (n: number) => number

function increment(n: number): number {
  return n + 1
}

function positive(n: number): number {
  if (n < 1) throw new Error("not positive")
  return n
}

function apply(h: Unary, v: number): number {
  return h(v)
}

function applied(n: number): number {
  return apply(increment, n)
}

export function pushed(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.push(f)
  return fs.length + v
}

export function pushedTwice(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.push(f, f)
  return fs.length + v
}

export function unshifted(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.unshift(f)
  return fs.length + v
}

export function spliced(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.splice(0, 0, f)
  return fs.length + v
}

export function entered(v: number): number {
  const f = (n: number): number => n + 1
  const m = new Map([["k", f]])
  m.set("j", f)
  return m.size + v
}

export function spread(v: number): number {
  const f = (n: number): number => n + 1
  let fs = [f]
  fs = [...fs, f]
  return fs.length + v
}

export function reassigned(v: number): number {
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  let g = f
  let k = h
  g = h
  k = f
  return v
}

export function crossed(v: number): number {
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  const fs = [f]
  const hs = [h]
  fs.push(h)
  hs.push(f)
  return fs.length + hs.length + v
}

export function crossedLists(v: number): number {
  const fs = [(n: number): number => n + 1]
  const hs = [(n: number): number => n + 2]
  for (const f of fs) hs.push(f)
  for (const h of hs) fs.push(h)
  return fs.length + hs.length + v
}

export function tupleInList(v: number): number {
  const f = (n: number): number => n + 1
  const ts: [string, Unary][] = [["a", f]]
  ts.push(["b", f])
  return ts.length + v
}

export function listInList(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  const ls = [fs]
  ls.push(fs)
  return ls.length + v
}

export function functionInListOfLists(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  const gs = [...fs]
  gs.push(f)
  return gs.length + v
}

export function chosenList(v: number): number {
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  const fs = v > 1 ? [f] : [h]
  fs.push(f)
  fs.push(h)
  return fs.length + v
}

export function dropping(v: number): number {
  const f = (): number => 1
  const fs: Unary[] = [f]
  fs.push(f)
  return fs.length + v
}

export function underIf(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  if (v > 1) fs.push(f)
  return fs.length + v
}

export function inLoop(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  for (let i = 0; i < v; i++) fs.push(f)
  return fs.length + v
}

export function inForOf(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  for (const i of [1, 2]) fs.push(f)
  return fs.length + v
}

export function readAndCalled(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.push(f)
  let r = v
  for (const g of fs) r = g(r)
  return r
}

export function elementCalled(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.push(f)
  const g = fs[1]
  return g === undefined ? 0 : g(v)
}

export function entryCalled(v: number): number {
  const f = (n: number): number => n + 1
  const m = new Map([["k", f]])
  m.set("j", f)
  const g = m.get("j")
  return g === undefined ? 0 : g(v)
}

export function copied(v: number): number {
  const f = (n: number): number => n + 1
  const g = f
  const fs = [g]
  fs.push(f)
  return fs.length + v
}

export function returnedFunction(v: number): number {
  const mk = (): Unary => (n) => n + 1
  const fs = [mk()]
  fs.push(mk())
  return fs.length + v
}

export function laterList(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [(n: number): number => n + 2]
  fs.push(f)
  return fs.length + v
}

export function earlierList(v: number): number {
  const fs = [(n: number): number => n + 2]
  const f = (n: number): number => n + 1
  fs.push(f)
  return fs.length + v
}

export function outerFunctionOfTry(v: number): number {
  let g = increment
  let r = 0
  try {
    const f = (n: number): number => n + 1
    r = f(v)
    g = f
    r = r + positive(v)
  } catch { return r + g(1) }
  return r + g(1)
}

export function innerFunctionOfTry(v: number): number {
  let r = 0
  try {
    const f = (n: number): number => n + 1
    let g = (n: number): number => n + 2
    r = f(v)
    g = f
    r = g(r) + positive(v)
  } catch { return r }
  return r
}

export function inClosure(v: number): number {
  const f = (n: number): number => n + 1
  const mk = (n: number): number => { const fs = [f]; fs.push(f); return fs.length + n }
  return mk(v)
}

export function fixedEmpty(v: number): number {
  const f = (n: number): number => n + 1
  const fs: Unary[] = []
  fs.push(f)
  return fs.length + v
}

export function fixedEmptyMap(v: number): number {
  const f = (n: number): number => n + 1
  const m = new Map<string, Unary>()
  m.set("k", f)
  return m.size + v
}

export function fixedParameter(g: Unary, v: number): number {
  const f = (n: number): number => n + 1
  const fs = [g]
  fs.push(f)
  return fs.length + v
}

export function fixedUninitialised(v: number): number {
  const f = (n: number): number => n + 1
  let g: Unary | undefined
  g = f
  return g(v)
}

export function appended(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  const gs = [f]
  for (const g of fs) gs.push(g)
  return gs.length + v
}

export function popped(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  const last = fs.pop()
  if (last !== undefined) fs.push(last)
  return fs.length + v
}

export function carriedList(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  let fs = [f]
  try { r = f(positive(v)); fs = [...fs, f] } catch { return r + fs.length }
  return r + fs.length
}

export function calledBeforeStore(v: number): number {
  let r = 0
  try {
    const f = (n: number): number => n + 1
    let g = (n: number): number => n + 2
    r = g(v)
    r = f(r)
    g = f
    r = r + positive(v)
  } catch { return r }
  return r
}

export function calledBeforeStoreEarlier(v: number): number {
  let r = 0
  try {
    let g = (n: number): number => n + 2
    const f = (n: number): number => n + 1
    r = g(v)
    r = f(r)
    g = f
    r = r + positive(v)
  } catch { return r }
  return r
}

export function calledOnlyTarget(v: number): number {
  let r = 0
  try {
    let g = (n: number): number => n + 2
    const f = (n: number): number => n + 1
    r = g(v)
    g = f
    r = r + positive(v)
  } catch { return r }
  return r
}

export function setOfLists(v: number): number {
  const f = (n: number): number => n + 1
  const m = new Map([["k", [f]]])
  m.set("j", [f])
  return m.size + v
}

export function functionResult(v: number): number {
  const f = (n: number): number => n + 1
  const mk = (): Unary => f
  const fs = [mk()]
  fs.push(f)
  return fs.length + v
}

export function calledByElement(v: number): number {
  const f = (n: number): number => n + 1
  const g = f
  const gs = [g]
  gs.push(f)
  return g(v) + gs.length
}

export function chosenTarget(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  const gs = v > 1 ? [...fs] : [...fs, f]
  gs.push(f)
  return gs.length + v
}

export function overwrittenByNil(v: number): number {
  const f = (n: number): number => n + 1
  let g: Unary | undefined = f
  g = undefined
  g = f
  return v
}

export function throwing(v: number): number {
  const f = (n: number): number => { throw new Error("no") }
  let fs = [f]
  fs = [...fs, f]
  return fs.length + v
}

export function throwingReassigned(v: number): number {
  const f = (n: number): number => { throw new Error("no") }
  let g = f
  g = f
  return v > 1 ? g(v) : v
}

export function throwingStored(v: number): number {
  const f = (n: number): number => { throw new Error("no") }
  const h = (n: number): number => { throw new Error("never") }
  let g = f
  g = h
  return v
}

export function mayThrow(v: number): number {
  const f = (n: number): number => { if (n < 2) throw new Error("no"); return n }
  let fs = [f]
  fs = [...fs, f]
  let r = v
  for (const g of fs) r = g(r)
  return r
}

export function carriedReassigned(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  let g = f
  try { r = f(positive(v)); g = f } catch { return r }
  return g(r)
}

export function innerOfInner(v: number): number {
  let r = 0
  try {
    let g = (n: number): number => n + 2
    r = g(v)
    try {
      const f = (n: number): number => n + 1
      r = f(r)
      g = f
      r = r + positive(v)
    } catch { r = 9 }
    r = g(r) + positive(r)
  } catch { return r }
  return r
}

export function innerNotCarried(v: number): number {
  let r = 0
  try {
    let g = (n: number): number => n + 2
    const f = (n: number): number => n + 1
    r = g(v)
    r = f(r)
    if (v > 1) g = f
    for (const i of [1, 2]) { g = f; r = r + f(i) }
    r = r + positive(v)
  } catch { return r }
  return r
}

export function storedInClosure(v: number): number {
  const f = (n: number): number => n + 1
  const mk = (n: number): number => { let g = (k: number): number => k; g = f; return g(n) }
  return mk(v)
}

export function storedInClosureOnly(v: number): number {
  const f = (n: number): number => n + 1
  const mk = (n: number): number => { let g = f; g = f; return n }
  return mk(v)
}

export function closureOfTry(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  try {
    r = f(positive(v))
    const mk = (n: number): number => { let g = increment; g = f; return g(n) }
    r = mk(r)
  } catch { return r }
  return r
}

export function moduleFunctionList(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [applied]
  fs.push(f)
  return fs.length + v
}

export function fixedReassigned(v: number): number {
  const f = (n: number): number => n + 1
  let g = positive
  g = f
  return g(v)
}

export function fixedEarlier(v: number): number {
  let g = positive
  const f = (n: number): number => n + 1
  g = f
  return g(v)
}

export function itemAfterTry(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const fs = [f]
  try { r = f(positive(v)) } catch { return r }
  for (const g of fs) r = g(r)
  return r
}

export function mappedAfterTry(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const fs = [f]
  try { r = f(positive(v)) } catch { return r }
  return fs.map((g) => 1).length + r
}

export function handedAfterTry(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const fs = [f]
  try { r = f(positive(v)) } catch { return r }
  for (const g of fs) r = apply(g, r)
  return r
}

export function targetCalledFirst(v: number): number {
  let r = 0
  let g = (n: number): number => n + 2
  const f = (n: number): number => n + 1
  try { r = g(positive(v)) } catch { return r }
  g = f
  return f(r)
}

export function targetCalledLater(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  let g = (n: number): number => n + 2
  try { r = f(positive(v)) } catch { return r }
  g = f
  return g(r)
}

export function targetsOfTry(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  let g = f
  try { r = f(positive(v)) } catch { return r }
  try { r = h(positive(v)) + 1 } catch { return r }
  g = h
  return r
}

export function fixedByTarget(v: number): number {
  const f = (n: number): number => n + 1
  let g = increment
  g = f
  return g(v)
}

export function targetCalledBefore(v: number): number {
  const f = (n: number): number => n + 1
  let g = f
  const r = g(v)
  let k = increment
  k = f
  return r
}

export function storedResult(v: number): number {
  const mk = (): Unary => (n) => n + 1
  let g = increment
  g = mk()
  return g(v)
}

export function storedResultUncalled(v: number): number {
  const mk = (): Unary => (n) => n + 1
  let g = increment
  g = mk()
  return v
}

export function chained(v: number): number {
  const f = (n: number): number => n + 1
  let g = increment
  let k = increment
  g = f
  k = g
  return v
}

export function fixedChained(v: number): number {
  const f = (n: number): number => n + 1
  let g = increment
  let k = increment
  g = f
  k = g
  return k(v)
}

export function concatenated(v: number): number {
  const f = (n: number): number => n + 1
  let fs = [f]
  fs = fs.concat([f])
  return fs.length + v
}

export function recordFieldUncalled(v: number): number {
  const f = (n: number): number => n + 1
  let o: { runs: Unary[] } = { runs: [f] }
  o.runs = [f]
  return o.runs.length + v
}

export function storedOption(v: number): number {
  const f = (n: number): number => n + 1
  let g: Unary | undefined
  if (v > 1) g = f
  return g === undefined ? v : g(v)
}

export function openTuple(v: number): number {
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  let t: [Unary, Unary] = [f, h]
  t = [h, f]
  return t.length + v
}

export function inSwitch(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  switch (v) {
    case 1: fs.push(f); break
    default: fs.unshift(f, f)
  }
  return fs.length
}

export function besideItsClosure(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [(n: number): number => f(n), f]
  return fs.length + v
}

export function closurePushed(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  fs.push((n) => f(n) + 1)
  return fs.length + v
}

export function closureSpread(v: number): number {
  const f = (n: number): number => n + 1
  let fs = [f]
  fs = [...fs, (n) => apply(f, n)]
  return fs.length + v
}

export function closureStored(v: number): number {
  const f = (n: number): number => n + 1
  let g = f
  const h = (n: number): number => f(n)
  g = (n) => h(n)
  return v
}

export function closureInPlace(v: number): number {
  const f = (n: number): number => n + 1
  return [(n: number): number => f(n), f].length + v
}

export function closureConcatenated(v: number): number {
  const f = (n: number): number => n + 1
  let fs = [f]
  fs = fs.concat([(n) => f(n)])
  return fs.length + v
}

export function closureChosen(v: number): number {
  const f = (n: number): number => n + 1
  const g = v > 1 ? f : (n: number): number => f(n)
  return v
}

export function closureEntered(v: number): number {
  const f = (n: number): number => n + 1
  const m = new Map([["k", f]])
  m.set("j", (n) => f(n))
  return m.size + v
}

export function handedInList(v: number): number {
  const f = (n: number): number => n + 1
  let fs = [increment]
  let r = v
  fs = [...fs, f]
  try { r = f(positive(v)) } catch { return fs.length }
  return r + fs.length
}

export function besideAnother(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  const fs = [f, h]
  try { r = f(positive(v)) } catch { return fs.length }
  return h(r)
}

export function chosenBeside(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  const g = v > 1 ? f : h
  try { r = f(positive(v)) } catch { return r }
  return h(r)
}

export function besideAnotherLater(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const h = (n: number): number => n + 2
  const fs = [h, f]
  try { r = f(positive(v)) } catch { return fs.length }
  try { r = h(r) + positive(v); const q = v } catch { return 9 }
  return r
}

export function besideResult(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const mk = (): Unary => (n) => n + 2
  const fs = [f, mk()]
  try { r = f(positive(v)) } catch { return fs.length }
  const g = mk()
  return g(r)
}

export function carriedCalledAfter(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  let fs = [f]
  try { fs = [...fs, f]; r = positive(v) } catch { r = fs.length }
  return f(r)
}

export function storedInListAndCopied(v: number): number {
  let r = 0
  const h = (n: number): number => n + 1
  let fs = [h]
  let f = increment
  fs = [...fs, f]
  try { r = f(positive(v)); h(r) } catch { return fs.length }
  try { f = h; r = f(positive(v)) } catch { return r }
  return r
}

export function fixedClosureInList(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [(n: number): number => f(n)]
  return fs.length + v
}

export function fixedCopyInClosure(v: number): number {
  const f = (n: number): number => n + 1
  const g = f
  const mk = (n: number): number => g(n)
  return mk(v)
}

export function fixedBesideNil(v: number): number {
  const f = (n: number): number => n + 1
  let g: Unary | undefined = f
  g = undefined
  const mk = (n: number): number => f(n)
  return mk(v)
}

export function fixedInCallback(v: number): number {
  let r = 0
  const f = (n: number): number => n + 1
  const hs = [1, 2].map((i) => { const q = f(i); return (n: number): number => n + q })
  try { r = f(positive(v)) } catch { return hs.length }
  return r
}

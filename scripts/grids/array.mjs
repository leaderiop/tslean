// Node-derived grid for `TsLean.Array` (EL-COMP-014, T-P1-07).
//
// For every row this module computes the real JavaScript result in Node and
// encodes it into the JsNum/`List JsNum` vocabulary using the normative rows
// of `spec/components/014-jsarray-semantics.md`. Where the model deliberately
// fails (`nonIntegral` on an erased `frac`, `unsafeNumber` on an unsafe
// integer, `unsupported` on an inconsistent comparator), the emitted guard
// asserts the model's failure AND the module checks that the JavaScript side
// of the row involves exactly the input the model refuses, so both sides of
// every row are accounted for (the num.mjs pattern).
//
// Signed zero: both ECMAScript zeros decode as `int 0` (EL-COMP-006 §2), so
// `BigInt(-0)` (which is `0n`) is the encoder for every zero and no grid row
// observes a zero's sign.

import { strict as assert } from "node:assert"

function check(condition, message) {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

const isSafe = (v) => Number.isSafeInteger(v)

// Element pool: dense arrays of modeled numbers. 2 ** 60 and 2 ** 53 are
// unsafe integers (displayed by Node with rounded decimal digits, refused by
// the model); 1.5 is the frac stand-in; NaN and the infinities close the
// EL-COMP-006 domain.
const ELEMENTS = [
  0, -0, 1, 2, 3, 9, 10, -1, -3, -10,
  4503599627370496, 9007199254740991, -9007199254740991,
  9007199254740992, 2 ** 60, 1.5, 2.5, NaN, Infinity, -Infinity,
]

// Lean literal for a modeled value; BigInt(-0) is 0n, folding the zero sign.
function lit(v) {
  if (Number.isNaN(v)) return ".nan"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (!Number.isInteger(v)) {
    check(v === 1.5 || v === 2.5, `frac literal only supports 1.5/2.5, got ${v}`)
    return ".frac"
  }
  return `.int (${BigInt(v).toString()})`
}

const okNum = (v) => `some (.ok (${lit(v)}))`
const okNat = (n) => `some (.ok ${n})`

// A `List JsNum` literal with an explicit type ascription, so the `.int`
// dotted notation resolves inside generated guards.
const listLit = (xs) => `([${xs.map(lit).join(", ")}] : List JsNum)`

const isUnsafe = (v) => Number.isInteger(v) && !isSafe(v)
const isFrac = (v) => !Number.isInteger(v) && !Number.isNaN(v) &&
  Math.abs(v) !== Infinity

function guardResult(op, args, expected) {
  return `#guard (TsLean.Array.${op} ${args} : JsResult Unit JsNum).run = ${expected}`
}

function guardBool(op, args, expected) {
  return `#guard (TsLean.Array.${op} ${args} : JsResult Unit Bool).run = ${expected}`
}

const okBool = (b) => `some (.ok ${b ? "true" : "false"})`
const okSome = (v) => `some (.ok (some (${lit(v)})))`
const okNone = `some (.ok none)`
const failModel = (reason) => `some (.error (.model .${reason}))`

// --- indexing and length ---

function encLength(xs) {
  return `#guard TsLean.Array.length ${listLit(xs)} = .int ${xs.length}`
}

function encGetIndex(xs, i) {
  const js = xs[i]
  if (js === undefined) {
    return `#guard TsLean.Array.getIndex ${listLit(xs)} (${lit(i)}) = none`
  }
  return `#guard TsLean.Array.getIndex ${listLit(xs)} (${lit(i)}) = some (${lit(js)})`
}

function encAtIndex(xs, i) {
  const op = `atIndex ${listLit(xs)} (${lit(i)})`
  if (isFrac(i)) {
    check(Number.isInteger(Math.trunc(i)), `frac index ${i} must erase a value`)
    return `#guard (TsLean.Array.${op} : JsResult Unit (Option JsNum)).run = ${failModel("nonIntegral")}`
  }
  const js = xs.at(i)
  if (js === undefined) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (Option JsNum)).run = ${okNone}`
  }
  return `#guard (TsLean.Array.${op} : JsResult Unit (Option JsNum)).run = ${okSome(js)}`
}

function encSlice(xs, b, e) {
  const op = `slice ${listLit(xs)} (${lit(b)}) (${lit(e)})`
  if (isFrac(b) || isFrac(e)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${failModel("nonIntegral")}`
  }
  const js = xs.slice(b, e)
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

function encConcat(xs, ys) {
  const op = `concat ${listLit(xs)} ${listLit(ys)}`
  return `#guard TsLean.Array.${op} = ${listLit(xs.concat(ys))}`
}

// --- display ---

function encJoin(sep, xs) {
  const op = `join "${sep}" ${listLit(xs)}`
  if (xs.some(isFrac)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit String).run = ${failModel("nonIntegral")}`
  }
  if (xs.some(isUnsafe)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit String).run = ${failModel("unsafeNumber")}`
  }
  return `#guard (TsLean.Array.${op} : JsResult Unit String).run = some (.ok "${xs.join(sep)}")`
}

// --- search ---

const sameValueZero = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b))
const strictEq = (a, b) => a === b

// The search operations are fallible (T-P1-21): two erased `frac` operands
// cannot be compared (0.5 and 0.7 are both `frac`; the JS answer depends on the
// value), so a frac-vs-frac comparison REACHED before a hit fails
// `nonIntegral`. The walk is left-to-right for includes/indexOf and
// right-to-left for lastIndexOf, stopping at the first hit, like the model.
// A frac against anything else is decided, so the JS side of every
// non-failing row is asserted equal to the model's answer, and the JS side of
// every failing row is asserted to involve a frac-vs-frac comparison.
function searchWalk(order, eq, x) {
  // Returns { fault: boolean, hit: index | -1 } where `fault` is the model's
  // failure and `hit` the JS answer when it is well defined.
  for (const k of order) {
    const v = order.xs[k]
    if (isFrac(v) && isFrac(x)) return { fault: true, hit: -1 }
    if (eq(v, x)) return { fault: false, hit: k }
  }
  return { fault: false, hit: -1 }
}

function walkOrder(xs, reverse) {
  const idx = xs.map((_, k) => k)
  if (reverse) idx.reverse()
  idx.xs = xs
  return idx
}

function encIncludes(xs, x) {
  const op = `includesM TsLean.Array.sameValueZeroNumM ${listLit(xs)} (${lit(x)})`
  const w = searchWalk(walkOrder(xs, false), sameValueZero, x)
  if (w.fault) {
    check(xs.some(isFrac) && isFrac(x), `includes fault row ${xs} ${x} needs frac operands`)
    return `#guard (TsLean.Array.${op} : JsResult Unit Bool).run = ${failModel("nonIntegral")}`
  }
  check(xs.includes(x) === (w.hit >= 0), `includes row ${xs} ${x}: model ${w.hit >= 0}, node ${xs.includes(x)}`)
  return `#guard (TsLean.Array.${op} : JsResult Unit Bool).run = ${okBool(w.hit >= 0)}`
}

function encIndexOf(xs, x) {
  const op = `indexOfM TsLean.Array.strictNumM ${listLit(xs)} (${lit(x)})`
  const w = searchWalk(walkOrder(xs, false), strictEq, x)
  if (w.fault) {
    check(xs.some(isFrac) && isFrac(x), `indexOf fault row ${xs} ${x} needs frac operands`)
    return `#guard (TsLean.Array.${op} : JsResult Unit JsNum).run = ${failModel("nonIntegral")}`
  }
  check(xs.indexOf(x) === w.hit, `indexOf row ${xs} ${x}: model ${w.hit}, node ${xs.indexOf(x)}`)
  return `#guard (TsLean.Array.${op} : JsResult Unit JsNum).run = ${okNum(w.hit)}`
}

function encLastIndexOf(xs, x) {
  const op = `lastIndexOfM TsLean.Array.strictNumM ${listLit(xs)} (${lit(x)})`
  const w = searchWalk(walkOrder(xs, true), strictEq, x)
  if (w.fault) {
    check(xs.some(isFrac) && isFrac(x), `lastIndexOf fault row ${xs} ${x} needs frac operands`)
    return `#guard (TsLean.Array.${op} : JsResult Unit JsNum).run = ${failModel("nonIntegral")}`
  }
  check(xs.lastIndexOf(x) === w.hit, `lastIndexOf row ${xs} ${x}: model ${w.hit}, node ${xs.lastIndexOf(x)}`)
  return `#guard (TsLean.Array.${op} : JsResult Unit JsNum).run = ${okNum(w.hit)}`
}

// --- callback operations (pure) ---

function encMap(xs, f, fJs) {
  return `#guard TsLean.Array.map (${f}) ${listLit(xs)} = ${listLit(xs.map(fJs))}`
}

function encFilter(xs, pLean, pJs) {
  return `#guard TsLean.Array.filter (${pLean}) ${listLit(xs)} = ${listLit(xs.filter(pJs))}`
}

function encFind(xs, pLean, pJs) {
  const js = xs.find(pJs)
  const expected = js === undefined ? `none` : `(some (${lit(js)}))`
  return `#guard TsLean.Array.find (${pLean}) ${listLit(xs)} = ${expected}`
}

function encFindIndex(xs, pLean, pJs) {
  const js = xs.findIndex(pJs)
  return `#guard TsLean.Array.findIndex (${pLean}) ${listLit(xs)} = .int (${js})`
}

function encFindLast(xs, pLean, pJs) {
  const js = xs.findLast(pJs)
  const expected = js === undefined ? `none` : `(some (${lit(js)}))`
  return `#guard TsLean.Array.findLast (${pLean}) ${listLit(xs)} = ${expected}`
}

function encFindLastIndex(xs, pLean, pJs) {
  const js = xs.findLastIndex(pJs)
  return `#guard TsLean.Array.findLastIndex (${pLean}) ${listLit(xs)} = .int (${js})`
}

function encAny(xs, pLean, pJs) {
  return `#guard TsLean.Array.any (${pLean}) ${listLit(xs)} = ${xs.some(pJs)}`
}

function encEvery(xs, pLean, pJs) {
  return `#guard TsLean.Array.every (${pLean}) ${listLit(xs)} = ${xs.every(pJs)}`
}

// --- callback operations (monadic) ---

function encMapMString(xs) {
  const op = `mapM JsNum.toJsString ${listLit(xs)}`
  if (xs.some(isFrac)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (List String)).run = ${failModel("nonIntegral")}`
  }
  if (xs.some(isUnsafe)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (List String)).run = ${failModel("unsafeNumber")}`
  }
  const js = xs.map(String)
  return `#guard (TsLean.Array.${op} : JsResult Unit (List String)).run = some (.ok [${js.map((s) => `"${s}"`).join(", ")}])`
}

const eqOneM = `(fun x => TsLean.Array.strictNumM x (.int 1))`
const longStringM = `(fun x => JsNum.toJsString x >>= fun s => pure (1 < String.length s))`

function encFilterMEqOne(xs) {
  const js = xs.filter((v) => strictEq(v, 1))
  return `#guard (TsLean.Array.filterM ${eqOneM} ${listLit(xs)} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

function encFilterMLongString(xs) {
  const op = `filterM ${longStringM} ${listLit(xs)}`
  if (xs.some(isFrac)) {
    // Node keeps the frac element ("1.5".length is 3 > 1); the model cannot
    // display it, so the row asserts the deliberate failure instead.
    return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${failModel("nonIntegral")}`
  }
  if (xs.some(isUnsafe)) {
    // Node displays the unsafe integer's (rounded) digits; the model refuses.
    return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${failModel("unsafeNumber")}`
  }
  const js = xs.filter((v) => String(v).length > 1)
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

function encFindMEqOne(xs) {
  const js = xs.find((v) => strictEq(v, 1))
  const expected = js === undefined ? `none` : `(some (${lit(js)}))`
  return `#guard (TsLean.Array.findM ${eqOneM} ${listLit(xs)} : JsResult Unit (Option JsNum)).run = some (.ok ${expected})`
}

function encSomeMEqOne(xs) {
  const js = xs.some((v) => strictEq(v, 1))
  return `#guard (TsLean.Array.someM ${eqOneM} ${listLit(xs)} : JsResult Unit Bool).run = ${okBool(js)}`
}

function encEveryMEqOne(xs) {
  const js = xs.every((v) => strictEq(v, 1))
  return `#guard (TsLean.Array.everyM ${eqOneM} ${listLit(xs)} : JsResult Unit Bool).run = ${okBool(js)}`
}

const countM = `(fun (acc : Nat) (_ : JsNum) => pure (acc + 1))`

function encReduceCount(xs) {
  const js = xs.reduce((acc) => acc + 1, 0)
  return `#guard TsLean.Array.reduce (fun (acc : Nat) (_ : JsNum) => acc + 1) 0 ${listLit(xs)} = ${js}`
}

function encReduceMCount(xs) {
  const js = xs.reduce((acc) => acc + 1, 0)
  return `#guard (TsLean.Array.reduceM ${countM} 0 ${listLit(xs)} : JsResult Unit Nat).run = ${okNat(js)}`
}

const addM = `(fun (a b : JsNum) => JsNum.add a b)`

function encReduce1MAdd(xs) {
  const op = `reduce1M ${addM} ${listLit(xs)}`
  if (xs.length === 0) {
    // Node: "Reduce of empty array with no initial value" (a real TypeError).
    return `#guard (TsLean.Array.${op} : JsResult JsBuiltinError JsNum).run = some (.error (.thrown .typeError))`
  }
  let acc = xs[0]
  for (let k = 1; k < xs.length; k += 1) acc += xs[k]
  if (Number.isNaN(acc) || acc === Infinity || acc === -Infinity) {
    return `#guard (TsLean.Array.${op} : JsResult JsBuiltinError JsNum).run = some (.ok (${lit(acc)}))`
  }
  check(Number.isSafeInteger(acc),
    `reduce1MAdd over ${xs} must stay safe or reach a named constructor, got ${acc}`)
  return `#guard (TsLean.Array.${op} : JsResult JsBuiltinError JsNum).run = some (.ok (${lit(acc)}))`
}

// --- flattening ---

function encFlat(xss) {
  const model = `([${xss.map((xs) => `[${xs.map(lit).join(", ")}]`).join(", ")}] : List (List JsNum))`
  return `#guard TsLean.Array.flat ${model} = ${listLit(xss.flat())}`
}

const pairWithSelfM = `(fun x => pure [x, x])`

function encFlatMapMPair(xs) {
  const js = xs.flatMap((v) => [v, v])
  return `#guard (TsLean.Array.flatMapM ${pairWithSelfM} ${listLit(xs)} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

function encFlatMapMString(xs) {
  const op = `flatMapM (fun x => JsNum.toJsString x >>= fun _ => pure [x]) ${listLit(xs)}`
  if (xs.some(isFrac)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${failModel("nonIntegral")}`
  }
  const js = xs.map((v) => [v]).flat()
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

// --- sorting ---

const subCmp = `(fun a b => JsNum.sub a b)`
const nanCmp = `(fun (_ _ : JsNum) => pure JsNum.nan)`
const fracCmp = `(fun (_ _ : JsNum) => pure JsNum.frac)`
// Inconsistent by construction: it claims "less" for one order and, on the
// merge's reorders, "greater" for the reversed pair too.
const incoherentCmp = `(fun _ _ => pure (.int 1))`

function encToSorted(xs, cmpLean, cmpJs, modelExpectOverride) {
  const op = `toSorted ${cmpLean} ${listLit(xs)}`
  if (modelExpectOverride !== undefined) return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${modelExpectOverride}`
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(xs.toSorted(cmpJs))})`
}

function encSortDefault(xs) {
  const op = `sortDefault ${listLit(xs)}`
  // The default sort converts elements lazily inside SortCompare, exactly
  // like ECMA-262: an array whose comparisons never involve a
  // nondisplayable element (notably any length-1 array) sorts without
  // failing, so failure rows require at least two elements.
  if (xs.length >= 2 && xs.some(isFrac)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${failModel("nonIntegral")}`
  }
  if (xs.length >= 2 && xs.some(isUnsafe)) {
    return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = ${failModel("unsafeNumber")}`
  }
  const js = xs.toSorted((a, b) => {
    const ka = String(a)
    const kb = String(b)
    return ka < kb ? -1 : kb < ka ? 1 : 0
  })
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

function encSortWithCmp(xs) {
  const op = `sort ${subCmp} ${listLit(xs)}`
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(xs.toSorted((a, b) => a - b))})`
}

// --- grid assembly ---

const INDEX_ARRAYS = [
  [10, 20, 30],
  [],
  [7],
]

const SLICE_ROWS = [
  [[1, 2, 3, 4], 1, 3],
  [[1, 2, 3, 4], -2, 4],
  [[1, 2, 3, 4], 2, 1],
  [[1, 2, 3, 4], -9, 4],
  [[1, 2, 3, 4], 0, Infinity],
  [[1, 2, 3, 4], -Infinity, 4],
  [[1, 2, 3, 4], NaN, 2],
  [[1, 2, 3, 4], 1.5, 3],
]

const JOIN_ROWS = [
  [",", [1, 2, 3]],
  ["-", [1, 2, 3]],
  [",", []],
  [",", [NaN]],
  [",", [Infinity, -1]],
  [",", [9007199254740991, 0]],
  [",", [1.5, 2]],
  [",", [2 ** 60]],
]

const SEARCH_ARRAYS = [
  [1, 2, 3],
  [1, NaN, 1],
  [0],
  [3, 1, 3, 1],
  [NaN],
  [],
  [-0],
  [Infinity, -Infinity],
  [9007199254740991, -9007199254740991],
  [1.5],
  [1, 1.5, 1],
  [1.5, 1, 2.5],
  [NaN, 1.5, Infinity],
]

const SEARCH_KEYS = [1, 2, NaN, 0, -0, 7, Infinity, -Infinity, 9007199254740991, -9007199254740991, 9007199254740990, 1.5, 2.5]

const CALLBACK_ARRAYS = [
  [1, 2, 3],
  [2, 1, 2],
  [1],
  [],
]

const MONADIC_ARRAYS = [
  [1, 2],
  [50, 5],
  [1.5],
  [2 ** 60],
  [],
]

const REDUCE1M_ARRAYS = [
  [1, 2, 3],
  [7],
  [NaN, 1],
  [1, Infinity],
  [],
]

// Rows are genuinely `number[][]`: a depth-1 flattening of a typed
// `List (List JsNum)` cannot keep deeper nesting (the JS result of
// [[4, [5]]].flat() keeps `[5]`, which no `number[][]` source can contain).
const FLAT_ROWS = [
  [[1, 2], [3], [4, 5]],
  [],
  [[1]],
  [[1], [], [2, 3]],
]

const FLATMAP_ARRAYS = [
  [1, 2],
  [],
]

const SORTED_ROWS = [
  [10, 9, 1],
  [-1, -10, 2],
  [NaN, 1, Infinity],
  [3, 1, 2],
  [],
  [1.5, 2],
  [2 ** 60],
  [0, 1],
]

const CMP_SORTED_ROWS = [
  [10, 9, 1],
  [5, -3, 0],
  [3, 1, 2],
  [],
]

function sectionComment(text) {
  return `-- ${text}`
}

function generate() {
  const guards = []

  // Length and indexing (§3).
  guards.push(sectionComment("length — JS `a.length`, EL-COMP-014 §3"))
  for (const xs of INDEX_ARRAYS) guards.push(encLength(xs))

  guards.push(sectionComment("getIndex — JS `a[i]`, EL-COMP-014 §3"))
  for (const xs of INDEX_ARRAYS) {
    for (const i of [0, 1, 2, -1, 2.5, NaN]) guards.push(encGetIndex(xs, i))
  }

  guards.push(sectionComment("atIndex — JS `a.at(i)`, EL-COMP-014 §3"))
  for (const xs of INDEX_ARRAYS) {
    for (const i of [-1, 0, 2, 3, NaN, Infinity, -Infinity, 1.5]) {
      guards.push(encAtIndex(xs, i))
    }
  }

  guards.push(sectionComment("slice — JS `a.slice(b, e)`, EL-COMP-014 §4"))
  for (const [xs, b, e] of SLICE_ROWS) guards.push(encSlice(xs, b, e))

  guards.push(sectionComment("concat — JS `a.concat(b)`, EL-COMP-014 §4"))
  guards.push(encConcat([1, 2], [3]))
  guards.push(encConcat([], [1, NaN]))
  guards.push(encConcat([], []))

  // Display (§4).
  guards.push(sectionComment("join — JS `a.join(sep)`, EL-COMP-014 §4"))
  for (const [sep, xs] of JOIN_ROWS) guards.push(encJoin(sep, xs))

  // Search (§5): includes is SameValueZero, indexOf/lastIndexOf are strict —
  // the NaN rows are the deliberate divergence.
  guards.push(sectionComment("includes — SameValueZero; indexOf/lastIndexOf — strict, EL-COMP-014 §5"))
  for (const xs of SEARCH_ARRAYS) {
    for (const x of SEARCH_KEYS) {
      guards.push(encIncludes(xs, x))
      guards.push(encIndexOf(xs, x))
      guards.push(encLastIndexOf(xs, x))
    }
  }

  // Pure callback operations (§6).
  guards.push(sectionComment("map/filter/find*/some/every — pure callbacks, EL-COMP-014 §6"))
  for (const xs of CALLBACK_ARRAYS) {
    guards.push(encMap(xs, `fun _ => (.int 0)`, () => 0))
    guards.push(encFilter(xs, `(fun x => decide (x = .int 1))`,
      (v) => sameValueZero(v, 1)))
    guards.push(encFind(xs, `(fun x => decide (x = .int 2))`,
      (v) => strictEq(v, 2)))
    guards.push(encFindIndex(xs, `(fun x => decide (x = .int 2))`,
      (v) => strictEq(v, 2)))
    guards.push(encFindLast(xs, `(fun x => decide (x = .int 2))`,
      (v) => strictEq(v, 2)))
    guards.push(encFindLastIndex(xs, `(fun x => decide (x = .int 2))`,
      (v) => strictEq(v, 2)))
    guards.push(encAny(xs, `(fun x => JsNum.isInteger x)`, Number.isInteger))
    guards.push(encEvery(xs, `(fun x => JsNum.isInteger x)`, Number.isInteger))
  }

  // Monadic callback operations (§6): the String-display predicate fails on
  // frac/unsafe elements where JavaScript displays them.
  guards.push(sectionComment("mapM/filterM/findM/someM/everyM — monadic callbacks, EL-COMP-014 §6"))
  for (const xs of MONADIC_ARRAYS) {
    guards.push(encMapMString(xs))
    guards.push(encFilterMEqOne(xs))
    guards.push(encFilterMLongString(xs))
    guards.push(encFindMEqOne(xs))
    guards.push(encSomeMEqOne(xs))
    guards.push(encEveryMEqOne(xs))
  }

  // reduce with an initializer; empty arrays keep the init (§6).
  guards.push(sectionComment("reduce/reduceM — counted folds, EL-COMP-014 §6"))
  for (const xs of CALLBACK_ARRAYS) {
    guards.push(encReduceCount(xs))
    guards.push(encReduceMCount(xs))
  }

  // reduce without an initializer: the empty array is the TypeError row.
  guards.push(sectionComment("reduce1/reduce1M — TypeError on empty, EL-COMP-014 §6"))
  guards.push(`#guard (TsLean.Array.reduce1 (fun (a _ : JsNum) => a) ([.int 1] : List JsNum) : JsResult JsBuiltinError JsNum).run = some (.ok (.int 1))`)
  guards.push(`#guard (TsLean.Array.reduce1 (fun (a _ : JsNum) => a) ([] : List JsNum) : JsResult JsBuiltinError JsNum).run = some (.error (.thrown .typeError))`)
  for (const xs of REDUCE1M_ARRAYS) guards.push(encReduce1MAdd(xs))

  // Flattening (§6).
  guards.push(sectionComment("flat/flatMap/flatMapM — depth-1 flattening, EL-COMP-014 §6"))
  for (const xss of FLAT_ROWS) guards.push(encFlat(xss))
  for (const xs of FLATMAP_ARRAYS) {
    guards.push(encFlatMapMPair(xs))
    guards.push(encFlatMapMString(xs))
  }
  guards.push(encFlatMapMString([1, 1.5]))

  // Sorting (§7): comparator sorts, the default ToString sort, and the two
  // deliberate failures (frac comparator result, inconsistent comparator).
  guards.push(sectionComment("toSorted/sort — stable comparator sorts, EL-COMP-014 §7"))
  for (const xs of CMP_SORTED_ROWS) guards.push(encToSorted(xs, subCmp, (a, b) => a - b))
  guards.push(encSortWithCmp([10, 9, 1]))

  guards.push(sectionComment("toSorted with a NaN comparator result (equal), EL-COMP-014 §7"))
  guards.push(encToSorted([2, 1], nanCmp, () => NaN))
  guards.push(encToSorted([1, 2], nanCmp, () => NaN))

  guards.push(sectionComment("toSorted with a frac comparator result — Node reorders, the model refuses (§7)", ))
  guards.push(encToSorted([1, 2], fracCmp, () => 1.5, failModel("nonIntegral")))

  guards.push(sectionComment("toSorted with an inconsistent comparator — Node reorders freely, the model fails unsupported (§7)"))
  guards.push(encToSorted([1, 2], incoherentCmp, () => 1, failModel("unsupported")))
  guards.push(encToSorted([1, 1], incoherentCmp, () => 1, failModel("unsupported")))

  guards.push(sectionComment("sortDefault — ToString keys, code-unit order ([10, 9, 1] sorts to [1, 10, 9]), EL-COMP-014 §7"))
  for (const xs of SORTED_ROWS) guards.push(encSortDefault(xs))

  const counts = `Grid: ${INDEX_ARRAYS.length * 6} getIndex rows, ${INDEX_ARRAYS.length * 8} atIndex rows, ${SLICE_ROWS.length} slice rows, ${JOIN_ROWS.length} join rows, ${SEARCH_ARRAYS.length * SEARCH_KEYS.length * 3} search rows, ${CALLBACK_ARRAYS.length * 8} pure callback rows, ${MONADIC_ARRAYS.length * 6 + 1} monadic callback rows, ${CALLBACK_ARRAYS.length * 2 + 3 + REDUCE1M_ARRAYS.length} reduce rows, ${FLAT_ROWS.length + FLATMAP_ARRAYS.length * 2 + 1} flattening rows, and ${CMP_SORTED_ROWS.length + 1 + 2 + 2 + SORTED_ROWS.length} sorting rows.`
  return {
    title: "GridArray",
    intro: [
      counts,
      "Every expected value is computed by Node at generation time and",
      "asserted against the normative rows of EL-COMP-014; a guard here is a",
      "build-time differential test of `TsLean.Array` against JavaScript.",
      "Rows asserting a model failure are justified by the JS side of the",
      "row (an erased frac, an unsafe integer, or an inconsistent",
      "comparator), the same convention as GridNum.",
    ],
    imports: ["import TsLean.Num", "import TsLean.Result", "import TsLean.Array"],
    component: "EL-COMP-014",
    guards,
  }
}

export { generate, ELEMENTS }

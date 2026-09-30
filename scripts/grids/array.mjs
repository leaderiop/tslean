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

// --- callbacks that read the index (§6, T-P2-30) ---
//
// JavaScript calls the callback with `(element, index, array)`; the
// `…IdxM` facade forms pass `(element, JsNum.int index)`. Every row RUNS the
// JavaScript callback in Node on the same array, so the index values, the
// visiting order, short-circuiting and the callback call count are Node's:
// the `throwAt j` rows wrap a predicate in a callback that throws at index `j`,
// so a row throws in Node iff the walk reaches position `j`, and the model must
// reach exactly the same positions. A model failure (`nonIntegral`) is
// asserted only when the JavaScript run passed an erased `frac` element to a
// comparison the model cannot decide (a `frac` against an int index), which
// the JavaScript side of the row records.

const THROWN = Symbol("thrown")

// A callback in both languages: `lean` has type `JsNum → JsNum → JsResult
// Unit Bool`; `js(x, i)` returns the same Boolean, or marks `frac` when the
// model cannot decide the comparison (the element's value is erased).
const IDX_PREDS = {
  eqIdx: { lean: `(fun x i => JsNum.strictEq x i)`, js: (x, i) => ({ value: x === i, frac: false }) },
  idxLt2: { lean: `(fun _ i => JsNum.lt i (.int 2))`, js: (_x, i) => ({ value: i < 2, frac: false }) },
  ltIdx: { lean: `(fun x i => JsNum.lt x i)`, js: (x, i) => ({ value: x < i, frac: isFrac(x) }) },
}

const IDX_ARRAYS = [
  [],
  [0],
  [7],
  [0, 1, 2],
  [5, 1, 2],
  [0, 1, 5, 3],
  [-1, 0, 1, 2],
  [NaN, 1],
  [Infinity, 1, -Infinity],
  [0, 1.5, 2],
]

// The Lean callback for `pred`, throwing `()` at index `j` first when `j` is a
// number (the JS callback tests the index before evaluating the predicate too).
function idxLean(pred, j) {
  if (j === undefined) return IDX_PREDS[pred].lean
  return `(fun x i => do if (← JsNum.strictEq i (.int ${j})) then throwJs () else ${IDX_PREDS[pred].lean} x i)`
}

// Runs `method` on `xs` in Node with the JS callback; returns
// `{ kind: "ok", value }`, `{ kind: "thrown" }` or `{ kind: "frac" }` (the run
// reached an undecidable `frac` comparison before any other outcome) and the
// visited indices (every call is recorded, so the call count is Node's).
function runIdx(method, xs, pred, j) {
  const visited = []
  let fracHit = false
  const callback = (x, i, arr) => {
    check(arr === xs, "the third callback argument is the receiver")
    check(typeof i === "number" && Number.isInteger(i), "the index is an integer Number")
    visited.push(i)
    if (fracHit) throw THROWN
    if (j !== undefined && i === j) throw THROWN
    const r = IDX_PREDS[pred].js(x, i)
    if (r.frac) {
      fracHit = true
      throw THROWN
    }
    return r.value
  }
  let value
  try {
    value = xs[method](callback)
  } catch (e) {
    check(e === THROWN, `unexpected ${String(e)}`)
    return { kind: fracHit ? "frac" : "thrown", visited }
  }
  return { kind: "ok", value, visited }
}

function encIdxResult(r, okEncode) {
  if (r.kind === "thrown") return `some (.error (.thrown ()))`
  if (r.kind === "frac") return failModel("nonIntegral")
  return okEncode(r.value)
}

function encIdxOp(method, xs, pred, j) {
  const r = runIdx(method, xs, pred, j)
  const cb = idxLean(pred, j)
  switch (method) {
    case "every":
      return `#guard (TsLean.Array.everyIdxM ${cb} ${listLit(xs)} : JsResult Unit Bool).run = ${encIdxResult(r, okBool)}`
    case "some":
      return `#guard (TsLean.Array.someIdxM ${cb} ${listLit(xs)} : JsResult Unit Bool).run = ${encIdxResult(r, okBool)}`
    case "find":
      return `#guard (TsLean.Array.findIdxM ${cb} ${listLit(xs)} : JsResult Unit (Option JsNum)).run = ${encIdxResult(r, (v) => (v === undefined ? okNone : okSome(v)))}`
    case "filter":
      return `#guard (TsLean.Array.filterIdxM ${cb} ${listLit(xs)} : JsResult Unit (List JsNum)).run = ${encIdxResult(r, (v) => `some (.ok ${listLit(v)})`)}`
    default:
      throw new Error(method)
  }
}

// `map((x, i) => i)`: the index values themselves; `map((x, i) => x === i)`.
function encMapIdx(xs) {
  const js = xs.map((_x, i) => i)
  check(js.every((i, k) => i === k), "map passes the positions 0, 1, ..")
  return `#guard (TsLean.Array.mapIdxM (fun _ i => pure i) ${listLit(xs)} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

function encMapIdxEq(xs, j) {
  const r = runIdx("map", xs, "eqIdx", j)
  const ok = (v) => `some (.ok [${v.map((b) => (b ? "true" : "false")).join(", ")}])`
  return `#guard (TsLean.Array.mapIdxM ${idxLean("eqIdx", j)} ${listLit(xs)} : JsResult Unit (List Bool)).run = ${encIdxResult(r, ok)}`
}

// `reduce((acc, x, i) => [...acc, i], [])`: the visited indices, in order;
// `reduce((acc, x, i) => acc + x * 0 + i, 0)` would coerce, so the sum row adds
// the index only.
function encReduceIdx(xs) {
  const js = xs.reduce((acc, _x, i) => [...acc, i], [])
  const sum = xs.reduce((acc, _x, i) => acc + i, 0)
  return [
    `#guard (TsLean.Array.reduceIdxM (fun (acc : List JsNum) _ i => pure (acc ++ [i])) [] ${listLit(xs)} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`,
    `#guard (TsLean.Array.reduceIdxM (fun acc (_ : JsNum) i => JsNum.add acc i) (.int 0) ${listLit(xs)} : JsResult Unit JsNum).run = ${okNum(sum)}`,
  ]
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

// A comparator row: the Lean comparator (`JsNum → JsNum → JsResult Unit
// JsNum`) and the SAME function in JavaScript. `frac` marks a comparator whose
// results may be finite non-integers (the model erased their value).
const subCmp = `(fun a b => JsNum.sub a b)`
const CMP = {
  sub: { lean: subCmp, js: (a, b) => a - b },
  nan: { lean: `(fun (_ _ : JsNum) => pure JsNum.nan)`, js: () => NaN },
  zero: { lean: `(fun (_ _ : JsNum) => pure (JsNum.int 0))`, js: () => 0 },
  frac: { lean: `(fun (_ _ : JsNum) => pure JsNum.frac)`, js: () => 1.5 },
  // Inconsistent by construction: "greater" for both orders of every pair.
  incoherent: { lean: `(fun (_ _ : JsNum) => pure (.int 1))`, js: () => 1 },
  // Every call throws; JavaScript throws only if it calls the comparator.
  throwing: { lean: `(fun (_ _ : JsNum) => (throwJs () : JsResult Unit JsNum))`, js: () => { throw new Error("cmp") } },
  // Descending with infinite results: the infinities carry their sign.
  infDesc: {
    lean: `(fun a b => do if (← JsNum.lt a b) then pure JsNum.posInf else if (← JsNum.lt b a) then pure JsNum.negInf else pure (JsNum.int 0))`,
    js: (a, b) => (a < b ? Infinity : b < a ? -Infinity : 0),
  },
  // A tie-heavy key (x % 3): stability decides the order inside each class.
  mod3: {
    lean: `(fun a b => do let x ← JsNum.mod a (.int 3); let y ← JsNum.mod b (.int 3); JsNum.sub x y)`,
    js: (a, b) => (a % 3) - (b % 3),
  },
  // Rock-paper-scissors on 0/1/2: antisymmetric but cyclic (not transitive).
  cyclic: {
    lean: `(fun a b => do let d ← JsNum.sub b a; let m ← JsNum.mod (← JsNum.add d (.int 3)) (.int 3); if m == .int 0 then pure (.int 0) else if m == .int 1 then pure (.int (-1)) else pure (.int 1))`,
    js: (a, b) => { const m = ((b - a) + 3) % 3; return m === 0 ? 0 : m === 1 ? -1 : 1 },
  },
  // Reviewer (T-P2-29): "equal within 1". Antisymmetric, reflexive and `<`
  // transitive, but "equal" is not transitive (1 = 2 = 3, 1 < 3): consistent
  // only on rows without such a chain ([1, 5, 9] answers, [1, 2, 3] fails).
  near: {
    lean: `(fun a b => do let d ← JsNum.sub a b; if (← JsNum.lt d (.int 2)) && (← JsNum.lt (.int (-2)) d) then pure (.int 0) else pure d)`,
    js: (a, b) => { const d = a - b; return d < 2 && -2 < d ? 0 : d },
  },
  // Reviewer (T-P2-29): the common `a < b ? -1 : 1` idiom never answers
  // "equal", so `cmp(a, a) = 1` breaks reflexivity: never consistent on two
  // or more elements (Node happens to sort distinct keys; the model fails).
  neverZero: {
    lean: `(fun a b => do if (← JsNum.lt a b) then pure (.int (-1)) else pure (.int 1))`,
    js: (a, b) => (a < b ? -1 : 1),
  },
}

// What the model computes for a comparator sort (EL-COMP-014 §7), simulated
// on the JS comparator: at most one element returns the input without a call;
// otherwise every ordered pair is compared row by row, a throw is the failure
// `unsupported`, a frac result `nonIntegral`, and the sign matrix must be
// exactly one a rank function induces (a consistent comparator), else
// `unsupported`. Returns { fault } or { ok: true }.
function modelSortOutcome(xs, js) {
  if (xs.length <= 1) return { ok: true }
  const n = xs.length
  const sign = []
  for (let i = 0; i < n; i += 1) {
    sign.push([])
    for (let j = 0; j < n; j += 1) {
      let v
      try {
        v = js(xs[i], xs[j])
      } catch {
        return { fault: "unsupported", why: "throws" }
      }
      if (isFrac(v)) return { fault: "nonIntegral", why: "frac" }
      sign[i].push(Number.isNaN(v) || v === 0 ? 0 : v < 0 ? -1 : 1)
    }
  }
  // Consistent iff the signs are a total preorder: sign(i,j) = -sign(j,i)
  // (diagonal 0) and "sign <= 0" transitive.
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (sign[i][j] !== -sign[j][i]) return { fault: "unsupported", why: "inconsistent" }
      for (let k = 0; k < n; k += 1) {
        if (sign[i][j] <= 0 && sign[j][k] <= 0 && sign[i][k] > 0) return { fault: "unsupported", why: "inconsistent" }
      }
    }
  }
  return { ok: true }
}

function encToSorted(xs, cmpName, op = "toSorted") {
  const cmp = CMP[cmpName]
  const call = `TsLean.Array.${op} ${cmp.lean} ${listLit(xs)}`
  const outcome = modelSortOutcome(xs, cmp.js)
  if (outcome.fault !== undefined) {
    // The JS side of a failure row: the comparator throws (whether Node throws
    // depends on which pairs the engine compares), returns an erased frac, or
    // is inconsistent (the specification leaves the order implementation-
    // defined).
    check(xs.length >= 2, `sort failure row ${xs} needs two elements`)
    return `#guard (${call} : JsResult Unit (List JsNum)).run = ${failModel(outcome.fault)}`
  }
  // A consistent comparator has a unique stable result: Node's.
  return `#guard (${call} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(xs.toSorted(cmp.js))})`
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
  // The explicit key comparator above IS the default sort: cross-check.
  check(JSON.stringify(js.map(String)) === JSON.stringify(xs.toSorted().map(String)), `sortDefault row ${xs}`)
  return `#guard (TsLean.Array.${op} : JsResult Unit (List JsNum)).run = some (.ok ${listLit(js)})`
}

// Lean literal for a JS string: its UTF-16 code units (lone surrogates
// included, which no Lean `String` literal can carry).
function strLit(s) {
  const units = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}

const strListLit = (xs) => `([${xs.map(strLit).join(", ")}] : List JsString)`

// The comparator-less sort of a string array: Node's own `sort()`.
function encSortDefaultStr(xs) {
  const js = xs.toSorted()
  return `#guard TsLean.Array.sortDefaultStr ${strListLit(xs)} = ${strListLit(js)}`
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
  // `segments.slice(0, -1)` (T-P2-30: FieldPathShape's `shapeOf`) and the
  // other negative / out-of-range / infinite / NaN end bounds.
  [[1, 2, 3, 4], 0, -1],
  [[1], 0, -1],
  [[], 0, -1],
  [[1, 2, 3, 4], -1, -1],
  [[1, 2, 3, 4], -3, -1],
  [[1, 2, 3, 4], 0, -4],
  [[1, 2, 3, 4], 0, -5],
  [[1, 2, 3, 4], 3, 100],
  [[1, 2, 3, 4], 4, 4],
  [[1, 2, 3, 4], 5, 2],
  [[1, 2, 3, 4], 0, -Infinity],
  [[1, 2, 3, 4], Infinity, 4],
  [[1, 2, 3, 4], 0, NaN],
  [[1, 2, 3, 4], -0, 2],
  [[1, 2, 3, 4], 2 ** 60, 2],
  [[1, 2, 3, 4], 0, 2 ** 60],
  [[1, 2, 3, 4], -(2 ** 60), 2],
  [[1, 2, 3, 4], 1, 2.5],
  [[], 0, 0],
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
  [7],
  [2, 1],
  [1, 1, 1],
  [3, NaN, 1],
  [Infinity, -Infinity, 0, -1],
]

// Deterministic longer rows (a seeded LCG, seed 29): long enough that V8's
// TimSort merges runs and gallops rather than only insertion-sorting, and
// tie-heavy under `mod3`, so stability is exercised against Node.
function lcgRows() {
  let state = 29
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state
  }
  const rows = []
  for (const n of [8, 33, 70]) {
    const xs = []
    for (let k = 0; k < n; k += 1) xs.push(next() % 50)
    rows.push(xs)
  }
  return rows
}
const LCG_ROWS = lcgRows()

// Comparator-less string sort: the EV-11 witness ("😀" U+1F600, units
// D83D DE00, sorts BEFORE "～" U+FF5E although its code point is larger),
// lone surrogates, the empty string, prefixes, case, NUL, precomposed versus
// decomposed accents, and duplicates.
const STR_SORT_ROWS = [
  ["～", "😀"],
  ["😀", "～"],
  ["b", "a", "c", "a"],
  [],
  ["x"],
  ["ab", "a", "", "abc"],
  ["B", "a", "A", "b"],
  ["a\u0000", "a", "a\u0001"],
  ["\u00e9", "e\u0301", "e", "f"],
  ["\ud800", "\udc00", "\uffff", "\ud83d\ude00", "\ud7ff"],
  ["\ud83d\ude00", "\ud83d", "\ud83d\ude01", "\ud83c\udfff"],
  ["10", "9", "1", "-1", "Infinity", "NaN"],
  ["z", "y", "x", "w", "v", "u", "t", "s", "r", "q", "p", "o", "n", "m", "l", "k", "j", "i", "h", "g", "f", "e", "d", "c", "b", "a", "z", "a", "m", "n", "\uff5e", "\ud83d\ude00", "A"],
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

  // Callbacks that read the index (§6, T-P2-30): every/some/find/filter with
  // each predicate, alone and throwing at every position (so the reached
  // positions, and the call count, are Node's), map and reduce index values.
  guards.push(sectionComment("everyIdxM/someIdxM/findIdxM/filterIdxM/mapIdxM/reduceIdxM — callbacks passed (element, index), EL-COMP-014 §6"))
  let idxRows = 0
  for (const xs of IDX_ARRAYS) {
    for (const method of ["every", "some", "find", "filter"]) {
      for (const pred of Object.keys(IDX_PREDS)) {
        for (const j of [undefined, ...xs.map((_x, k) => k)]) {
          guards.push(encIdxOp(method, xs, pred, j))
          idxRows += 1
        }
      }
    }
    guards.push(encMapIdx(xs))
    idxRows += 1
    for (const j of [undefined, ...xs.map((_x, k) => k)]) {
      guards.push(encMapIdxEq(xs, j))
      idxRows += 1
    }
    for (const g of encReduceIdx(xs)) {
      guards.push(g)
      idxRows += 1
    }
  }

  // Flattening (§6).
  guards.push(sectionComment("flat/flatMap/flatMapM — depth-1 flattening, EL-COMP-014 §6"))
  for (const xss of FLAT_ROWS) guards.push(encFlat(xss))
  for (const xs of FLATMAP_ARRAYS) {
    guards.push(encFlatMapMPair(xs))
    guards.push(encFlatMapMString(xs))
  }
  guards.push(encFlatMapMString([1, 1.5]))

  // Sorting (§7): comparator sorts (every comparator on every row; the model
  // answers Node's unique stable result for a consistent comparator and fails
  // on a throwing, frac-valued or inconsistent one), the default ToString sort
  // of numbers, and the comparator-less string sort.
  guards.push(sectionComment("toSorted/sort — stable comparator sorts; failures on throwing, frac-valued or inconsistent comparators, EL-COMP-014 §7"))
  let cmpRows = 0
  for (const name of Object.keys(CMP)) {
    for (const xs of CMP_SORTED_ROWS) {
      guards.push(encToSorted(xs, name))
      cmpRows += 1
    }
  }
  for (const name of ["sub", "mod3", "zero", "infDesc"]) {
    for (const xs of LCG_ROWS) {
      guards.push(encToSorted(xs, name))
      cmpRows += 1
    }
  }
  for (const xs of [[0, 1, 2], [2, 1, 0], [1, 2, 0, 1]]) {
    guards.push(encToSorted(xs, "cyclic"))
    cmpRows += 1
  }
  for (const xs of [[1, 5, 9], [9, 5, 1], [2, 3, 1], [3, 2, 1], [1, 2, 4, 5], [7, 1, 4]]) {
    guards.push(encToSorted(xs, "near"))
    cmpRows += 1
  }
  for (const xs of [[10, 9, 1], [4, 1, 1, 7, 4], [3, NaN, 1]]) {
    guards.push(encToSorted(xs, "mod3", "sort"))
    guards.push(encToSorted(xs, "sub", "sort"))
    cmpRows += 2
  }

  guards.push(sectionComment("sortDefault — ToString keys, code-unit order ([10, 9, 1] sorts to [1, 10, 9]), EL-COMP-014 §7"))
  for (const xs of SORTED_ROWS) guards.push(encSortDefault(xs))

  guards.push(sectionComment("sortDefaultStr — comparator-less string sort, UTF-16 code-unit order (EV-11: \"😀\" < \"～\"), EL-COMP-014 §7"))
  for (const xs of STR_SORT_ROWS) guards.push(encSortDefaultStr(xs))

  const counts = `Grid: ${INDEX_ARRAYS.length * 6} getIndex rows, ${INDEX_ARRAYS.length * 8} atIndex rows, ${SLICE_ROWS.length} slice rows, ${JOIN_ROWS.length} join rows, ${SEARCH_ARRAYS.length * SEARCH_KEYS.length * 3} search rows, ${CALLBACK_ARRAYS.length * 8} pure callback rows, ${MONADIC_ARRAYS.length * 6 + 1} monadic callback rows, ${CALLBACK_ARRAYS.length * 2 + 3 + REDUCE1M_ARRAYS.length} reduce rows, ${idxRows} index-callback rows, ${FLAT_ROWS.length + FLATMAP_ARRAYS.length * 2 + 1} flattening rows, and ${cmpRows + SORTED_ROWS.length + STR_SORT_ROWS.length} sorting rows.`
  return {
    title: "GridArray",
    intro: [
      counts,
      "Every expected value is computed by Node at generation time and",
      "asserted against the normative rows of EL-COMP-014; a guard here is a",
      "build-time differential test of `TsLean.Array` against JavaScript.",
      "Rows asserting a model failure are justified by the JS side of the",
      "row (an erased frac, an unsafe integer, or a throwing, frac-valued",
      "or inconsistent comparator), the same convention as GridNum.",
    ],
    imports: ["import TsLean.Num", "import TsLean.Result", "import TsLean.String", "import TsLean.Array"],
    component: "EL-COMP-014",
    guards,
  }
}

export { generate, ELEMENTS }

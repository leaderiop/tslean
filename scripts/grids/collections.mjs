// Node-derived grid for the four collection modules of EL-COMP-015
// (T-P1-08): `TsLean.Map` / `TsLean.Set` (insertion-ordered, SameValueZero
// primitive keys), `TsLean.Math` (the EL-COMP-006 §3.1 rows under their
// JavaScript names), and `TsLean.Object` (exact records).
//
// For every row this module computes the real JavaScript result in Node and
// encodes it into the guard vocabulary. Where the model deliberately fails
// (a `frac` handed to a Math display/rounding row), the emitted guard asserts
// the model's failure and the row construction justifies it from the JS side.
//
// Instruction-1 rows: `new Map` duplicate keys overwrite the value keeping
// the first position, and `delete`-then-`set` moves the key to the end; the
// Set analogues are covered too. Signed zero folds (`new Map([[0, "z"],
// [-0, "o"]])` has size 1 on both sides) and NaN keys are found on both
// sides (SameValueZero).

const isSafe = (v) => Number.isSafeInteger(v)

function litNum(v) {
  if (Number.isNaN(v)) return ".nan"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (!Number.isInteger(v)) {
    check(Math.abs(v) === 1.5 || Math.abs(v) === 2.5, `frac literal only supports ±1.5/±2.5, got ${v}`)
    return ".frac"
  }
  return `.int (${BigInt(v).toString()})`
}

function check(condition, message) {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

// A JsKey literal for a primitive JavaScript value.
const key = (v) => {
  if (typeof v === "number") return `(.num (${litNum(v)}))`
  if (typeof v === "boolean") return `(.bool ${v ? "true" : "false"})`
  check(typeof v === "string", `key must be number/bool/string, got ${typeof v}`)
  return `(.str (JsString.ofString "${v}"))`
}

const keyList = (ks) => `([${ks.map(key).join(", ")}] : List JsKey)`

// Map values in this grid are modeled numbers or (one row) modeled strings;
// the encoder and the Lean type ascription follow the value kind.
const valOf = (v) => typeof v === "string" ? `(JsString.ofString "${v}")` : litNum(v)
const val = litNum
const valList = (vs) => `([${vs.map(val).join(", ")}] : List JsNum)`
const valueType = (vs) => vs.some((v) => typeof v === "string") ? "JsString" : "JsNum"

const numEntry = ([k, v]) => `(${key(k)}, ${valOf(v)})`
const numEntryList = (ps) =>
  `([${ps.map(numEntry).join(", ")}] : List (JsKey × ${valueType(ps.map(([k, v]) => v))}))`

const okNum = (v) => `some (${litNum(v)})`

// --- Map (§2) ---

function mapLiteral(pairs) {
  return `(TsLean.JsMap.ofEntries ${numEntryList(pairs)})`
}

function encMapKeys(pairs) {
  // Node: [...m.keys()], same insertion order as the model.
  const js = [...new Map(pairs).keys()]
  return `#guard TsLean.JsMap.keys ${mapLiteral(pairs)} = ${keyList(js)}`
}

function encMapValues(pairs) {
  const m = new Map(pairs)
  const js = [...m.values()]
  return `#guard TsLean.JsMap.values ${mapLiteral(pairs)} = ([${js.map(valOf).join(", ")}] : List ${valueType(js)})`
}

function encMapGet(pairs, k) {
  const m = new Map(pairs)
  const js = m.get(k)
  const expected = js === undefined ? `none` : `some (${valOf(js)})`
  return `#guard TsLean.JsMap.get ${mapLiteral(pairs)} ${key(k)} = ${expected}`
}

function encMapHas(pairs, k) {
  const js = new Map(pairs).has(k)
  return `#guard TsLean.JsMap.has ${mapLiteral(pairs)} ${key(k)} = ${js}`
}

function encMapSize(pairs) {
  return `#guard TsLean.JsMap.size ${mapLiteral(pairs)} = .int (${new Map(pairs).size})`
}

function encMapSet(pairs, k, v) {
  const m = new Map(pairs)
  m.set(k, v)
  const expected = numEntryList([...m.entries()])
  const t = valueType([v])
  // The value literal is fully qualified: a bare `.int (9)` in argument
  // position mis-elaborates (dot notation against an unresolved expected
  // type splits the application).
  const vlit = typeof v === "string" ? valOf(v) : `(JsNum.int ${v})`
  return `#guard (TsLean.JsMap.set ${mapLiteral(pairs)} ${key(k)} ${vlit} : JsMap ${t}) = TsLean.JsMap.mk ${expected}`
}

function encMapDelete(pairs, k) {
  const m = new Map(pairs)
  m.delete(k)
  const expected = numEntryList([...m.entries()])
  return `#guard TsLean.JsMap.delete ${mapLiteral(pairs)} ${key(k)} = TsLean.JsMap.mk ${expected}`
}

// `new Map(m)` (§2, ECMA-262 §24.1.1.1): the argument is iterated in insertion order and each entry `set` into the
// fresh map, so the copy is the same value (`JsMap.copy`, an identity def). Node builds the copy for real.
function encMapCopy(pairs) {
  const copy = new Map(new Map(pairs))
  const src = mapLiteral(pairs)
  const out = []
  out.push(`#guard TsLean.JsMap.copy ${src} = TsLean.JsMap.mk ${numEntryList([...copy.entries()])}`)
  out.push(`#guard TsLean.JsMap.keys (TsLean.JsMap.copy ${src}) = ${keyList([...copy.keys()])}`)
  out.push(`#guard TsLean.JsMap.size (TsLean.JsMap.copy ${src}) = .int (${copy.size})`)
  return out
}

// A frac key survives the copy exactly (the copy never compares keys): `mk`, not `ofEntries`.
function encMapCopyFrac(pairs) {
  const copy = new Map(new Map(pairs))
  check(copy.size === pairs.length, `frac copy row ${pairs} must have distinct keys`)
  return `#guard TsLean.JsMap.copy ${mapMk(pairs)} = ${mapMk([...copy.entries()])}`
}

// --- Set (§3) ---

function setLiteral(ks) {
  return `(TsLean.JsSet.ofValues ${keyList(ks)})`
}

function encSetValues(ks) {
  const js = [...new Set(ks)]
  return `#guard TsLean.JsSet.values ${setLiteral(ks)} = ${keyList(js)}`
}

function encSetAdd(ks, k) {
  const s = new Set(ks)
  s.add(k)
  return `#guard TsLean.JsSet.add ${setLiteral(ks)} ${key(k)} = TsLean.JsSet.mk ${keyList([...s])}`
}

function encSetDelete(ks, k) {
  const s = new Set(ks)
  s.delete(k)
  return `#guard TsLean.JsSet.delete ${setLiteral(ks)} ${key(k)} = TsLean.JsSet.mk ${keyList([...s])}`
}

function encSetHas(ks, k) {
  return `#guard TsLean.JsSet.has ${setLiteral(ks)} ${key(k)} = ${new Set(ks).has(k)}`
}

function encSetSize(ks) {
  return `#guard TsLean.JsSet.size ${setLiteral(ks)} = .int (${new Set(ks).size})`
}

// `new Set(s)` (§3, ECMA-262 §24.2.1.1): the argument set is iterated in insertion order and each value `add`ed.
function encSetCopy(ks) {
  const copy = new Set(new Set(ks))
  const src = setLiteral(ks)
  return [
    `#guard TsLean.JsSet.copy ${src} = TsLean.JsSet.mk ${keyList([...copy])}`,
    `#guard TsLean.JsSet.values (TsLean.JsSet.copy ${src}) = ${keyList([...copy])}`,
    `#guard TsLean.JsSet.size (TsLean.JsSet.copy ${src}) = .int (${copy.size})`,
  ]
}

// --- Number keys with the frac fault (T-P1-21) ---
//
// Two erased `frac` keys cannot be compared (0.5 and 0.7 are both `frac`, yet
// JavaScript tells them apart), so the `…M` operations fail `nonIntegral` when
// they compare two frac keys, and decide every other pair exactly. The pure
// `has`/`add`/`ofValues` above stay exact for string, boolean, NaN, zero and
// integer keys. Each non-failing row is checked against Node's own
// Map/Set; each failing row is checked to involve a frac-vs-frac comparison.

const isFracKey = (v) => typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)
const svz = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b))
const failFrac = `some (.error (.model .nonIntegral))`

// The model's `someM` walk over the stored keys: left to right, stopping at
// the first hit, failing on a frac-vs-frac comparison reached before it.
function walkKeys(entries, k) {
  for (let i = 0; i < entries.length; i += 1) {
    if (isFracKey(entries[i]) && isFracKey(k)) return { fault: true, idx: -1 }
    if (svz(entries[i], k)) return { fault: false, idx: i }
  }
  return { fault: false, idx: -1 }
}

const setMk = (ks) => `(TsLean.JsSet.mk ${keyList(ks)})`
const resSet = (ks) => `some (.ok ${setMk(ks)})`

function encSetHasM(entries, k) {
  const w = walkKeys(entries, k)
  const op = `(TsLean.JsSet.hasM ${setMk(entries)} ${key(k)} : JsResult Unit Bool).run`
  if (w.fault) return `#guard ${op} = ${failFrac}`
  check((w.idx >= 0) === new Set(entries).has(k), `Set.hasM row ${entries} ${k}`)
  return `#guard ${op} = some (.ok ${w.idx >= 0})`
}

function encSetAddM(entries, k) {
  const w = walkKeys(entries, k)
  const op = `(TsLean.JsSet.addM ${setMk(entries)} ${key(k)} : JsResult Unit JsSet).run`
  if (w.fault) return `#guard ${op} = ${failFrac}`
  const s = new Set(entries)
  s.add(k)
  return `#guard ${op} = ${resSet([...s])}`
}

function encSetDeleteM(entries, k) {
  const op = `(TsLean.JsSet.deleteM ${setMk(entries)} ${key(k)} : JsResult Unit JsSet).run`
  if (entries.some(isFracKey) && isFracKey(k)) return `#guard ${op} = ${failFrac}`
  const s = new Set(entries)
  s.delete(k)
  return `#guard ${op} = ${resSet([...s])}`
}

function encSetOfValuesM(ks) {
  const op = `(TsLean.JsSet.ofValuesM ${keyList(ks)} : JsResult Unit JsSet).run`
  const entries = []
  for (const k of ks) {
    const w = walkKeys(entries, k)
    if (w.fault) return `#guard ${op} = ${failFrac}`
    if (w.idx < 0) entries.push(k)
  }
  check(JSON.stringify([...new Set(ks)].map(String)) === JSON.stringify(entries.map(String)),
    `Set.ofValuesM row ${ks}`)
  return `#guard ${op} = ${resSet(entries)}`
}

const mapMk = (pairs) => `(TsLean.JsMap.mk ${numEntryList(pairs)})`
const resMap = (pairs) => `some (.ok ${mapMk(pairs)})`

function encMapHasM(pairs, k) {
  const w = walkKeys(pairs.map((p) => p[0]), k)
  const op = `(TsLean.JsMap.hasM ${mapMk(pairs)} ${key(k)} : JsResult Unit Bool).run`
  if (w.fault) return `#guard ${op} = ${failFrac}`
  check((w.idx >= 0) === new Map(pairs).has(k), `Map.hasM row ${pairs} ${k}`)
  return `#guard ${op} = some (.ok ${w.idx >= 0})`
}

function encMapGetM(pairs, k) {
  const w = walkKeys(pairs.map((p) => p[0]), k)
  const op = `(TsLean.JsMap.getM ${mapMk(pairs)} ${key(k)} : JsResult Unit (Option JsNum)).run`
  if (w.fault) return `#guard ${op} = ${failFrac}`
  const js = new Map(pairs).get(k)
  check((js === undefined) === (w.idx < 0), `Map.getM row ${pairs} ${k}`)
  return `#guard ${op} = some (.ok ${js === undefined ? "none" : `(some (${litNum(js)}))`})`
}

function encMapSetM(pairs, k, v) {
  const keys = pairs.map((p) => p[0])
  const op = `(TsLean.JsMap.setM ${mapMk(pairs)} ${key(k)} (JsNum.int ${v}) : JsResult Unit (JsMap JsNum)).run`
  const w = walkKeys(keys, k)
  if (w.fault) return `#guard ${op} = ${failFrac}`
  // Present: the model then maps over ALL entries, comparing each with k.
  if (w.idx >= 0 && keys.some((e, i) => i > w.idx && isFracKey(e) && isFracKey(k))) {
    return `#guard ${op} = ${failFrac}`
  }
  const m = new Map(pairs)
  m.set(k, v)
  return `#guard ${op} = ${resMap([...m.entries()])}`
}

function encMapDeleteM(pairs, k) {
  const op = `(TsLean.JsMap.deleteM ${mapMk(pairs)} ${key(k)} : JsResult Unit (JsMap JsNum)).run`
  if (pairs.some((p) => isFracKey(p[0])) && isFracKey(k)) return `#guard ${op} = ${failFrac}`
  const m = new Map(pairs)
  m.delete(k)
  return `#guard ${op} = ${resMap([...m.entries()])}`
}

function encMapOfEntriesM(pairs) {
  const op = `(TsLean.JsMap.ofEntriesM ${numEntryList(pairs)} : JsResult Unit (JsMap JsNum)).run`
  // The model seeds by setM; replay the key walk on the growing key list.
  const keys = []
  for (const [k] of pairs) {
    const w = walkKeys(keys, k)
    if (w.fault) return `#guard ${op} = ${failFrac}`
    if (w.idx >= 0 && keys.some((e, i) => i > w.idx && isFracKey(e) && isFracKey(k))) {
      return `#guard ${op} = ${failFrac}`
    }
    if (w.idx < 0) keys.push(k)
  }
  return `#guard ${op} = ${resMap([...new Map(pairs).entries()])}`
}

// --- Math (§4): the EL-COMP-006 §3.1 rows under their JavaScript names ---

const MATH_VALUES = [7, -7, 2.5, -2.5, 0, NaN, Infinity, -Infinity]

// `abs` is exact on frac (the magnitude of an erased value is still frac);
// floor/ceil/trunc/round/sign need the erased value and fail nonIntegral.
const MATH_FRAC_FAILS = new Set(["floor", "ceil", "trunc", "round", "sign"])

function encMathUnop(name, jsFn) {
  const guards = []
  for (const a of MATH_VALUES) {
    const js = jsFn(a)
    if (Number.isInteger(a) && !Number.isNaN(a) && Math.abs(a) !== Infinity &&
        Math.abs(js) !== Infinity && !Number.isNaN(js) && isSafe(js)) {
      guards.push(`#guard (TsLean.Math.${name} (${litNum(a)}) : JsResult Unit JsNum).run = some (.ok (${litNum(js)}))`)
    } else if (!Number.isInteger(a) && !Number.isNaN(a) && Math.abs(a) !== Infinity) {
      if (MATH_FRAC_FAILS.has(name)) {
        // The frac value is erased, so rounding/sign rows assert the model's
        // deliberate failure; Node just succeeds (e.g. Math.floor(2.5) = 2).
        guards.push(`#guard (TsLean.Math.${name} (${litNum(a)}) : JsResult Unit JsNum).run = some (.error (.model .nonIntegral))`)
      } else {
        // abs is exact on frac: the magnitude of an erased value stays frac.
        guards.push(`#guard (TsLean.Math.${name} (${litNum(a)}) : JsResult Unit JsNum).run = some (.ok (${litNum(js)}))`)
      }
    } else {
      // NaN and the infinities are named constructors on both sides
      // (Math.sign maps ±Infinity to ±1 — still exact).
      check(Number.isNaN(js) || Math.abs(js) === Infinity || isSafe(js),
        `Math.${name}(${a}) = ${js} must be a named constructor or a safe int`)
      guards.push(`#guard (TsLean.Math.${name} (${litNum(a)}) : JsResult Unit JsNum).run = some (.ok (${litNum(js)}))`)
    }
  }
  return guards
}

function encMathMinMax(name, jsFn) {
  const guards = []
  for (const [a, b] of [[7, -7], [0, 0], [NaN, 1], [1, NaN], [Infinity, 1], [-Infinity, 1]]) {
    const js = jsFn(a, b)
    guards.push(`#guard (TsLean.Math.${name} [${litNum(a)}, ${litNum(b)}] : JsResult Unit JsNum).run = some (.ok (${litNum(js)}))`)
  }
  return guards
}

function encMathPow(pairs) {
  return pairs.map(([a, b]) => {
    const js = a ** b
    check(Number.isSafeInteger(js) && js >= 0,
      `Math.pow(${a}, ${b}) = ${js} must stay a safe non-negative integer for this row`)
    return `#guard (TsLean.Math.pow (JsNum.int (${a})) (JsNum.int (${b})) : JsResult Unit JsNum).run = some (.ok (${litNum(js)}))`
  })
}

// --- Object (§5): exact records ---

// A record of JsNum values: field name to value pairs in declaration order.
const recordLit = (pairs) => `([${pairs.map(([k, v]) => `("${k}", ${val(v)})`).join(", ")}] : TsLean.Object.JsRecord JsNum)`

function encObjectKeys(pairs) {
  const js = Object.keys(Object.fromEntries(pairs))
  return `#guard TsLean.Object.keys ${recordLit(pairs)} = [${js.map((k) => `"${k}"`).join(", ")}]`
}

function encObjectValues(pairs) {
  const js = Object.values(Object.fromEntries(pairs))
  return `#guard TsLean.Object.values ${recordLit(pairs)} = ${valList(js)}`
}

function encObjectEntries(pairs) {
  return `#guard TsLean.Object.entries ${recordLit(pairs)} = ${recordLit(pairs)}`
}

function encObjectHasOwn(pairs, k) {
  const js = Object.hasOwn(Object.fromEntries(pairs), k)
  return `#guard TsLean.Object.hasOwn ${recordLit(pairs)} "${k}" = ${js}`
}

function encObjectGet(pairs, k) {
  const js = Object.fromEntries(pairs)[k]
  const expected = js === undefined ? `none` : okNum(js)
  return `#guard TsLean.Object.get ${recordLit(pairs)} "${k}" = ${expected}`
}

// --- grid assembly ---

const MAP_SEEDS = [
  [["a", 1], ["b", 2], ["a", 3]],
  [[NaN, 1], [1, 2]],
  [[0, 7], [-0, 9]],
  [[true, 1], [false, 2]],
  [[1, "n"], ["1", "s"]],
  [],
]

const MAP_GET_KEYS = ["a", "b", NaN, 0, 1, "1", true, "zz"]

function generate() {
  const guards = []

  // Map (§2): instruction-1 rows lead — duplicate keys overwrite the value
  // keeping the first position; delete-then-set moves the key to the end.
  guards.push(`-- Map — insertion order and the instruction-1 rules, EL-COMP-015 §2`)
  for (const pairs of MAP_SEEDS) {
    guards.push(encMapKeys(pairs))
    guards.push(encMapSize(pairs))
  }
  {
    const base = [["a", 1], ["b", 2]]
    // set on an existing key keeps its position and overwrites the value.
    guards.push(encMapSet(base, "a", 9))
    guards.push(encMapKeys([["a", 9], ["b", 2]]))
    // set of a fresh key appends.
    guards.push(encMapSet(base, "c", 3))
    // delete-then-set moves the key to the end.
    const afterDelete = [["a", 1], ["b", 2]]
    guards.push(encMapDelete(afterDelete, "a"))
    guards.push(encMapSet([["b", 2]], "a", 9))
    guards.push(encMapKeys([["b", 2], ["a", 9]]))
  }
  for (const pairs of MAP_SEEDS) {
    for (const k of MAP_GET_KEYS) {
      guards.push(encMapGet(pairs, k))
      guards.push(encMapHas(pairs, k))
    }
  }
  for (const pairs of MAP_SEEDS) guards.push(encMapValues(pairs))
  {
    // entries() mirrors the seed after dedup, in insertion order.
    const pairs = [["a", 1], ["b", 2], ["a", 3]]
    const m = new Map(pairs)
    guards.push(`#guard TsLean.JsMap.entriesOf ${mapLiteral(pairs)} = ${numEntryList([...m.entries()])}`)
  }

  // `new Map(m)` (T-BLT-08): the copy keeps insertion order, the last write of a duplicate key and the first
  // position, folds -0 into 0 and finds NaN (every seed above), against Node's own `new Map(new Map(pairs))`.
  guards.push(`-- Map copy and entries constructor — new Map(m), new Map(entries), EL-COMP-015 §2 (ECMA-262 §24.1.1.1)`)
  for (const pairs of MAP_SEEDS) for (const g of encMapCopy(pairs)) guards.push(g)
  for (const pairs of [[[1.5, 10], [2.5, 20]], [[1, 10], [1.5, 20]], [[2.5, 1], [NaN, 2], [0, 3]]]) guards.push(encMapCopyFrac(pairs))
  {
    // The copy is a Map, so a `set` on the copy leaves the source alone and the copy keeps its order.
    const pairs = [["a", 1], ["b", 2], ["a", 3]]
    const copy = new Map(new Map(pairs))
    copy.set("b", 8)
    copy.set("z", 9)
    guards.push(`#guard (TsLean.JsMap.set (TsLean.JsMap.set (TsLean.JsMap.copy ${mapLiteral(pairs)}) ${key("b")} (JsNum.int 8)) ${key("z")} (JsNum.int 9) : JsMap JsNum) = TsLean.JsMap.mk ${numEntryList([...copy.entries()])}`)
  }

  // Set (§3): dedup keeps the first position; delete-then-add moves the
  // value to the end; NaN and ±0 follow SameValueZero.
  guards.push(`-- Set — insertion order, dedup, and SameValueZero, EL-COMP-015 §3`)
  const SET_SEEDS = [
    [3, 1, 3],
    [1, 2, 3],
    [NaN, 1],
    [0, -0],
    [true, false],
    [1, "1"],
    [],
  ]
  for (const ks of SET_SEEDS) {
    guards.push(encSetValues(ks))
    guards.push(encSetSize(ks))
  }
  guards.push(encSetAdd([3, 1], 3))
  guards.push(encSetAdd([3, 1], 2))
  guards.push(encSetDelete([1, 2, 3], 1))
  guards.push(encSetAdd([2, 3], 1))
  guards.push(encSetValues([2, 3, 1]))
  for (const ks of SET_SEEDS) {
    for (const k of ["a", NaN, 0, 1, true]) {
      guards.push(encSetHas(ks, k))
    }
  }
  guards.push(encSetDelete([1, 2], 7))

  // `new Set(s)` (T-BLT-08): order, dedup, signed zero and NaN, against Node's `new Set(new Set(ks))`.
  guards.push(`-- Set copy — new Set(s), EL-COMP-015 §3 (ECMA-262 §24.2.1.1)`)
  for (const ks of SET_SEEDS) for (const g of encSetCopy(ks)) guards.push(g)

  // Number keys with the frac fault (T-P1-21).
  guards.push(`-- Set/Map with number keys — frac-vs-frac fails nonIntegral, everything else exact, EL-COMP-015 §2-§3`)
  const NUM_SET_ENTRIES = [[], [1], [1.5], [1, 1.5], [1.5, 1], [1.5, 2.5], [NaN, 0], [0, Infinity, -Infinity]]
  const NUM_KEYS = [1, NaN, 0, -0, Infinity, 1.5, 2.5]
  for (const entries of NUM_SET_ENTRIES) {
    for (const k of NUM_KEYS) {
      guards.push(encSetHasM(entries, k))
      guards.push(encSetAddM(entries, k))
      guards.push(encSetDeleteM(entries, k))
    }
  }
  for (const ks of [[], [1, 1], [NaN, NaN], [0, -0], [1.5], [1.5, 1], [1, 1.5, 1], [1.5, 2.5], [1.5, 1.5], [NaN, 1.5, Infinity]]) {
    guards.push(encSetOfValuesM(ks))
  }
  const NUM_MAP_PAIRS = [[], [[1, 10]], [[1.5, 10]], [[1, 10], [1.5, 20]], [[1.5, 10], [1, 20]], [[NaN, 10], [0, 20]]]
  for (const pairs of NUM_MAP_PAIRS) {
    for (const k of NUM_KEYS) {
      guards.push(encMapHasM(pairs, k))
      guards.push(encMapGetM(pairs, k))
      guards.push(encMapSetM(pairs, k, 99))
      guards.push(encMapDeleteM(pairs, k))
    }
  }
  for (const pairs of [[], [[1, 1], [1, 2]], [[NaN, 1], [NaN, 2]], [[0, 1], [-0, 2]], [[1.5, 1]], [[1.5, 1], [1, 2]], [[1, 1], [1.5, 2], [1, 3]], [[1.5, 1], [2.5, 2]], [[1.5, 1], [1.5, 2]]]) {
    guards.push(encMapOfEntriesM(pairs))
  }

  // Math (§4): the admitted functions, straight from EL-COMP-006 §3.1.
  guards.push(`-- Math — EL-COMP-006 §3.1 rows under the JavaScript names, EL-COMP-015 §4`)
  for (const g of encMathUnop("floor", Math.floor)) guards.push(g)
  for (const g of encMathUnop("ceil", Math.ceil)) guards.push(g)
  for (const g of encMathUnop("trunc", Math.trunc)) guards.push(g)
  for (const g of encMathUnop("round", Math.round)) guards.push(g)
  for (const g of encMathUnop("abs", Math.abs)) guards.push(g)
  for (const g of encMathUnop("sign", Math.sign)) guards.push(g)
  for (const g of encMathMinMax("min", Math.min)) guards.push(g)
  for (const g of encMathMinMax("max", Math.max)) guards.push(g)
  for (const g of encMathPow([[2, 3], [10, 2], [-7, 2], [5, 0], [1, 60], [0, 0]])) guards.push(g)

  // Object (§5): exact records, declaration order.
  guards.push(`-- Object — keys/values/entries/hasOwn over exact records, EL-COMP-015 §5`)
  const RECORDS = [
    [["a", 1], ["b", 2]],
    [["alpha", 10], ["beta", 20], ["gamma", 30]],
    [],
  ]
  for (const pairs of RECORDS) {
    guards.push(encObjectKeys(pairs))
    guards.push(encObjectValues(pairs))
    guards.push(encObjectEntries(pairs))
    guards.push(encObjectHasOwn(pairs, "a"))
    guards.push(encObjectHasOwn(pairs, "zz"))
    guards.push(encObjectGet(pairs, "a"))
    guards.push(encObjectGet(pairs, "zz"))
  }

  const numKeyRows = 8 * 7 * 3 + 10 + 6 * 7 * 4 + 9
  const counts = `Grid: ${numKeyRows} number-key (frac fault) rows, ${MAP_SEEDS.length * 2 + 5 + MAP_SEEDS.length * MAP_GET_KEYS.length * 2 + 1 + MAP_SEEDS.length * 3 + 3 + 1} Map rows, ${SET_SEEDS.length * 2 + 5 + SET_SEEDS.length * 5 + 1 + SET_SEEDS.length * 3} Set rows, ${MATH_VALUES.length * 6 + 12 + 6} Math rows, and ${RECORDS.length * 7} Object rows.`
  return {
    title: "GridCollections",
    intro: [
      counts,
      "Every expected value is computed by Node at generation time and",
      "asserted against the normative rows of EL-COMP-015 (Map/Set/Math under",
      "the JavaScript names, exact records); a guard here is a build-time",
      "differential test of the four modules against JavaScript. Rows",
      "asserting a model failure are justified by the JS side of the row (an",
      "erased frac handed to Math), the same convention as GridNum.",
    ],
    imports: [
      "import TsLean.Num",
      "import TsLean.Result",
      "import TsLean.String",
      "import TsLean.Map",
      "import TsLean.Set",
      "import TsLean.Math",
      "import TsLean.Object",
    ],
    component: "EL-COMP-015",
    guards,
  }
}

export { generate }

// Boundary grid for `TsLean.Num` (EL-COMP-006, T-P1-05): the IEEE-754
// exactness evidence at the safe-integer boundary.
//
// Two outputs, both deterministic (no clock, no randomness, fixed iteration
// order; re-running is byte-identical, T-M0-09):
//
// 1. `emitJson()` renders `.reports/tsl/jsnum/boundary-grid.json` — the raw
//    Node results for +, -, * over the boundary values ±2^53, ±(2^53−1),
//    2^52±1, ±2^52, 0, with the exact mathematical result computed in BigInt,
//    whether Node's binary64 operation returned it exactly, the EL-COMP-006
//    §3 model classification, and per-row soundness flags. This file is the
//    evidence attached to the spec's justification section (§8, R-15).
//
// 2. `generate()` emits the matching Lean guards so the same boundary rows
//    are build-time differential tests of `TsLean.Num`.

const MAX_SAFE = 9007199254740991n // 2^53 - 1
const TWO_POW_52 = 4503599627370496n
const TWO_POW_53 = 9007199254740992n

// The task's boundary values, as exact BigInts.
const VALUES = [
  -TWO_POW_53,
  -MAX_SAFE,
  -(TWO_POW_52 + 1n),
  -TWO_POW_52,
  -(TWO_POW_52 - 1n),
  0n,
  TWO_POW_52 - 1n,
  TWO_POW_52,
  TWO_POW_52 + 1n,
  MAX_SAFE,
  TWO_POW_53,
]

const OPS = ["+", "-", "*"]

const safe = (v) => v <= MAX_SAFE && v >= -MAX_SAFE

function applyOp(op, a, b) {
  if (op === "+") return a + b
  if (op === "-") return a - b
  return a * b
}

// Node's double result of the operation, as an exact BigInt. The operands
// are integers of magnitude <= 2^53, so the double result is always integral
// and `BigInt()` is exact.
function nodeBig(op, a, b) {
  const x = Number(a)
  const y = Number(b)
  return BigInt(op === "+" ? x + y : op === "-" ? x - y : x * y)
}

const rows = []
for (const op of OPS) {
  for (const a of VALUES) {
    for (const b of VALUES) {
      const exact = applyOp(op, a, b)
      const node = nodeBig(op, a, b)
      const nodeExact = node === exact
      const resultSafe = safe(exact)
      const modelOk = safe(a) && safe(b) && resultSafe
      // Soundness: where the model claims the result (ok), Node must return
      // it exactly. Where the model declines (fail:unsafeNumber) it asserts
      // nothing; when it declines a result Node returned exactly, that is
      // deliberate conservatism, recorded separately.
      const sound = modelOk ? nodeExact : true
      const conservative = !modelOk && resultSafe && nodeExact
      rows.push({
        a: Number(a),
        b: Number(b),
        op,
        exact: exact.toString(),
        nodeDecimal: node.toString(),
        nodeExact,
        resultSafe,
        model: modelOk ? "ok" : "fail:unsafeNumber",
        sound,
        conservative,
      })
      // The TCB claim itself: whenever the exact result is representable
      // (every integer of magnitude <= 2^53 is), correct rounding returns it.
      // A counterexample here would refute the justification and must fail
      // the grid, not silently pass (EL-COMP-006 §8).
      if (exact <= TWO_POW_53 && exact >= -TWO_POW_53 && !nodeExact) {
        throw new Error(
          `grid consistency: fl(${a} ${op} ${b}) != ${exact}; IEEE exactness premise violated`,
        )
      }
    }
  }
}

const counts = {
  total: rows.length,
  modelOk: rows.filter((r) => r.model === "ok").length,
  modelFail: rows.filter((r) => r.model === "fail:unsafeNumber").length,
  ieeeDomainRows: rows.filter((r) => {
    const exact = BigInt(r.exact)
    return exact <= TWO_POW_53 && exact >= -TWO_POW_53
  }).length,
  ieeeDomainNodeExact: rows.filter((r) => {
    const exact = BigInt(r.exact)
    return exact <= TWO_POW_53 && exact >= -TWO_POW_53 && r.nodeExact
  }).length,
  soundRows: rows.filter((r) => r.sound).length,
  conservativeRows: rows.filter((r) => r.conservative).length,
}

function lit(v) {
  return `(.int (${Number(v)}))`
}

function guard(op, a, b) {
  const fn = op === "+" ? "add" : op === "-" ? "sub" : "mul"
  // A BigInt has one zero, a Number two: 0 * -1 is -0.
  const [x, y] = [Number(a), Number(b)]
  const minusZero = Object.is(op === "+" ? x + y : op === "-" ? x - y : x * y, -0)
  const node = nodeBig(op, a, b)
  const modelOk = safe(a) && safe(b) && safe(applyOp(op, a, b))
  const expected = modelOk
    ? `some (.ok ${minusZero ? ".negZero" : `(.int (${node}))`})`
    : `some (.error (.model .unsafeNumber))`
  return `#guard (JsNum.${fn} ${lit(a)} ${lit(b)} : JsResult Unit JsNum).run = ${expected}`
}

function canonicalJson(value, indent = 0) {
  const pad = "  ".repeat(indent)
  const inner = "  ".repeat(indent + 1)
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]"
    return `[\n${value.map((v) => `${inner}${canonicalJson(v, indent + 1)}`).join(",\n")}\n${pad}]`
  }
  const keys = Object.keys(value).sort()
  if (keys.length === 0) return "{}"
  return `{\n${keys.map((k) => `${inner}${JSON.stringify(k)}: ${canonicalJson(value[k], indent + 1)}`).join(",\n")}\n${pad}}`
}

function emitJson() {
  const content = `${canonicalJson({
    area: "num-boundary",
    boundary: {
      maxSafe: Number(MAX_SAFE),
      twoPow52: Number(TWO_POW_52),
      twoPow53: Number(TWO_POW_53),
    },
    claim:
      "for integers a, b with |a|, |b|, |a op b| <= 2^53 and op in {+, -, *}: fl(a op b) = a op b (IEEE-754-2019 §4.3: the exact result is representable and binary64 +, -, * are correctly rounded); EL-COMP-006 claims only the stricter safe-integer range |result| <= 2^53 - 1 and fails unsafeNumber elsewhere",
    counts,
    ops: OPS,
    rows,
    source: "scripts/grids/num-boundary.mjs",
    spec: "EL-COMP-006",
  })}\n`
  return { path: ".reports/tsl/jsnum/boundary-grid.json", content }
}

function generate() {
  const guards = []
  for (const op of OPS) {
    for (const a of VALUES) {
      for (const b of VALUES) {
        guards.push(guard(op, a, b))
      }
    }
  }
  return {
    title: "GridNumBoundary",
    component: "EL-COMP-006",
    intro: [
      "",
      `Boundary grid: ${VALUES.length} values around 2^52 and 2^53 over ${OPS.length} operations`,
      `(${counts.total} rows in the companion evidence JSON`,
      "`.reports/tsl/jsnum/boundary-grid.json`). Every guard pins the exact",
      "binary64 result inside the IEEE domain and the model's `unsafeNumber`",
      "failure just outside the safe-integer range (EL-COMP-006 §8, R-15).",
    ],
    guards,
  }
}

export { emitJson, generate }

// Node-derived grid for `TsLean.String` (EL-COMP-012, T-P1-06).
//
// For every grid value pair this module computes the real JavaScript result
// in Node and encodes it into the JsString vocabulary using the normative
// rows of `spec/components/012-jsstring-semantics.md`. Where the model
// deliberately fails or throws, the emitted guard asserts the model's
// behavior AND a consistency assertion checks that the JavaScript side
// justifies it (a `frac` index really is non-integral, an `unsupported`
// result length really throws at the engine limit, a refused case
// conversion really involves a unit >= 0x80), so both sides of every row
// are checked.
//
// String arguments and results are encoded through their UTF-16 code units
// (`charCodeAt` over a JS string IS the unit sequence by definition), so
// lone surrogates are first-class grid values.

import { fractionLiteral } from "../lib/fraction-literal.mjs"

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

// Task-specified inputs: empty, ASCII, astral, a lone surrogate, mixed —
// plus U+FF01 for the EV-11 pair and a mixed-case ASCII string for the
// case-conversion rows.
const STRINGS = ["", "abc", "😀", "\uD800", "a😀b!", "！", "aBc9!"]

// Dedicated whitespace/trim inputs (U+200B is deliberately NOT whitespace,
// while U+FEFF and U+00A0 are).
const TRIM_STRINGS = ["  abc  ", "\u00A0x\u3000", "\u200Bx", "\uFEFF", "\t\n x ", "abc", ""]

// Strings exercising replace/replaceAll GetSubstitution.
const REPLACE_STRINGS = ["", "abc", "a😀b!", "\uD800"]

const NEEDLES = ["", "b", "😀", "\uD800", "z"]

// Single-index arguments every one-index op runs over (`frac` rows are
// expected to fail the model wherever the model truncates like JS).
const indexArgs = (s) => [
  { js: 0, lean: ".int 0" },
  { js: -0, lean: ".negZero" },
  { js: 1, lean: ".int 1" },
  { js: 2, lean: ".int 2" },
  { js: s.length, lean: `.int ${s.length}` },
  { js: s.length + 2, lean: `.int ${s.length + 2}` },
  { js: -1, lean: ".int (-1)" },
  { js: -5, lean: ".int (-5)" },
  { js: NaN, lean: ".nan" },
  { js: 1.5, lean: `(${fractionLiteral(1.5)})`, frac: true },
  { js: Infinity, lean: ".posInf" },
  { js: -Infinity, lean: ".negInf" },
]

// Pair arguments for the two-index ops (slice/substring).
const pairIndices = (s) => [
  { js: 0, lean: "(some (.int 0))" },
  { js: -0, lean: "(some .negZero)" },
  { js: 1, lean: "(some (.int 1))" },
  { js: -1, lean: "(some (.int (-1)))" },
  { js: s.length, lean: `(some (.int ${s.length}))` },
  { js: NaN, lean: "(some .nan)" },
  { js: 1.5, lean: `(some (${fractionLiteral(1.5)}))`, frac: true },
  { js: 2, lean: "(some (.int 2))" },
  { js: -100, lean: "(some (.int (-100)))" },
]

const isFracArg = (a) => a.frac === true

// Lean literal for a JS string: its UTF-16 code units.
function lit(s) {
  const units = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}

const okStr = (s) => `some (.ok ${lit(s)})`

// A raw JS number result: NaN encodes as `nan`, everything else here is a
// small exact integer (code units, positions, code points).
function litNum(v) {
  if (typeof v === "number" && Number.isNaN(v)) return ".nan"
  check(Number.isInteger(v), `expected an integral result, got ${v}`)
  if (Object.is(v, -0)) return ".negZero"
  return `(.int ${v < 0 ? `(${v})` : v})`
}

function runReal(f) {
  try {
    return { ok: f() }
  } catch (error) {
    return { threw: error }
  }
}

const expectThrow = (f, what) => {
  const outcome = runReal(f)
  check(outcome.threw !== undefined, `expected a real JavaScript throw for ${what}`)
}

function generate() {
  const guards = []
  const push = (line) => guards.push(line)

  // --- length (§2) ---
  push("-- length — JS `s.length` counts UTF-16 code units, EL-COMP-012 §2")
  for (const s of STRINGS) {
    push(`#guard JsString.length ${lit(s)} = JsNum.int ${s.length}`)
  }
  check("😀".length === 2, "astral length sanity")

  // --- equality, ordering, and the EV-11 pair (§2) ---
  push("-- === — unit-array equality, EL-COMP-012 §2")
  for (const a of STRINGS) {
    for (const b of STRINGS) {
      push(`#guard JsString.strictEq ${lit(a)} ${lit(b)} = ${a === b}`)
    }
  }
  push("-- < / <= — lexicographic code-unit order, EL-COMP-012 §2")
  push("-- EV-11: JS orders the astral character BEFORE U+FF01 because the")
  push("-- comparison sees its leading surrogate 0xD83D < 0xFF01, while Lean")
  push("-- String's code-point order says the opposite; the grid pins the JS order.")
  check("😀" < "！" && !("！" < "😀"), "EV-11 pair order changed in Node")
  for (const a of STRINGS) {
    for (const b of STRINGS) {
      push(`#guard JsString.lt ${lit(a)} ${lit(b)} = ${a < b}`)
      push(`#guard JsString.le ${lit(a)} ${lit(b)} = ${a <= b}`)
    }
  }

  // --- append (§5) ---
  push("-- append — JS `s + t` concatenates unit arrays, EL-COMP-012 §5")
  for (const a of STRINGS) {
    for (const b of STRINGS) {
      push(`#guard JsString.append ${lit(a)} ${lit(b)} = ${lit(a + b)}`)
    }
  }

  // --- construction and views (§1) ---
  push("-- ofString / toString? — scalar-value encoding and the valid-UTF-16 view, §1")
  for (const s of ["", "abc", "aBc9!"]) {
    push(`#guard JsString.ofString "${s}" = ${lit(s)}`)
  }
  for (const s of STRINGS) {
    const outcome = validScalarString(s)
    if (outcome === null) {
      push(`#guard JsString.toString? ${lit(s)} = none`)
    } else {
      push(`#guard JsString.toString? ${lit(s)} = some "${escapeLeanString(outcome)}"`)
    }
  }
  check(validScalarString("a😀b!") === "a😀b!", "valid pair decodes")
  check(validScalarString("\uD800") === null, "lone high surrogate has no view")

  // --- s[i] (§3): exact integer property lookup, never an error ---
  push("-- get — JS `s[i]`: whole one-unit string or undefined, EL-COMP-012 §3")
  for (const s of STRINGS) {
    for (const arg of indexArgs(s)) {
      const v = s[`${arg.js}`]
      check(v === undefined || v.length === 1, `s[...] returned a non-unit string`)
      push(
        v === undefined
          ? `#guard JsString.get ${lit(s)} (${arg.lean}) = none`
          : `#guard JsString.get ${lit(s)} (${arg.lean}) = some ${lit(v)}`,
      )
    }
  }

  // --- at / charAt / charCodeAt / codePointAt (§4) ---
  push("-- at — negative index counts from the end, EL-COMP-012 §4")
  for (const s of STRINGS) {
    for (const arg of indexArgs(s)) {
      if (isFracArg(arg)) {
        check(!Number.isInteger(arg.js), "frac consistency")
        push(
          `#guard (JsString.atIdx ${lit(s)} (${arg.lean}) : JsResult Unit (Option JsString)).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      const v = s.at(arg.js)
      push(
        v === undefined
          ? `#guard (JsString.atIdx ${lit(s)} (${arg.lean}) : JsResult Unit (Option JsString)).run = some (.ok none)`
          : `#guard (JsString.atIdx ${lit(s)} (${arg.lean}) : JsResult Unit (Option JsString)).run = some (.ok (some ${lit(v)}))`,
      )
    }
  }
  push("-- charAt — empty string out of range, EL-COMP-012 §4")
  for (const s of STRINGS) {
    for (const arg of indexArgs(s)) {
      if (isFracArg(arg)) {
        check(!Number.isInteger(arg.js), "frac consistency")
        push(
          `#guard (JsString.charAt ${lit(s)} (${arg.lean}) : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      push(`#guard (JsString.charAt ${lit(s)} (${arg.lean}) : JsResult Unit JsString).run = ${okStr(s.charAt(arg.js))}`)
    }
  }
  push("-- charCodeAt — the code unit as a number, nan out of range, EL-COMP-012 §4")
  for (const s of STRINGS) {
    for (const arg of indexArgs(s)) {
      if (isFracArg(arg)) {
        check(!Number.isInteger(arg.js), "frac consistency")
        push(
          `#guard (JsString.charCodeAt ${lit(s)} (${arg.lean}) : JsResult Unit JsNum).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      push(
        `#guard (JsString.charCodeAt ${lit(s)} (${arg.lean}) : JsResult Unit JsNum).run = some (.ok ${litNum(s.charCodeAt(arg.js))})`,
      )
    }
  }
  push("-- codePointAt — decodes a pair, lone surrogate returns itself, EL-COMP-012 §4")
  for (const s of STRINGS) {
    for (const arg of indexArgs(s)) {
      if (isFracArg(arg)) {
        check(!Number.isInteger(arg.js), "frac consistency")
        push(
          `#guard (JsString.codePointAt ${lit(s)} (${arg.lean}) : JsResult Unit (Option JsNum)).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      const v = s.codePointAt(arg.js)
      push(
        v === undefined
          ? `#guard (JsString.codePointAt ${lit(s)} (${arg.lean}) : JsResult Unit (Option JsNum)).run = some (.ok none)`
          : `#guard (JsString.codePointAt ${lit(s)} (${arg.lean}) : JsResult Unit (Option JsNum)).run = some (.ok (some ${litNum(v)}))`,
      )
    }
  }

  // --- slice / substring (§7) ---
  push("-- slice — relative indices clamped to [0, len], EL-COMP-012 §7")
  for (const s of STRINGS) {
    const indices = pairIndices(s)
    // Absent-argument rows: end defaults to len, start to 0.
    push(`#guard (JsString.slice ${lit(s)} none none : JsResult Unit JsString).run = ${okStr(s.slice())}`)
    for (const a of indices) {
      if (isFracArg(a)) {
        check(!Number.isInteger(a.js), "frac consistency")
        push(
          `#guard (JsString.slice ${lit(s)} (${a.lean}) none : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      push(`#guard (JsString.slice ${lit(s)} (${a.lean}) none : JsResult Unit JsString).run = ${okStr(s.slice(a.js))}`)
    }
    for (const a of indices) {
      for (const b of indices) {
        if (isFracArg(a) || isFracArg(b)) {
          check(!Number.isInteger(isFracArg(a) ? a.js : b.js), "frac consistency")
          push(
            `#guard (JsString.slice ${lit(s)} (${a.lean}) (${b.lean}) : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        push(
          `#guard (JsString.slice ${lit(s)} (${a.lean}) (${b.lean}) : JsResult Unit JsString).run = ${okStr(s.slice(a.js, b.js))}`,
        )
      }
    }
  }
  push("-- substring — absolute clamp and swap, EL-COMP-012 §7")
  for (const s of STRINGS) {
    const indices = pairIndices(s)
    push(
      `#guard (JsString.substring ${lit(s)} none none : JsResult Unit JsString).run = ${okStr(s.substring(undefined, undefined))}`,
    )
    for (const a of indices) {
      if (isFracArg(a)) {
        check(!Number.isInteger(a.js), "frac consistency")
        push(
          `#guard (JsString.substring ${lit(s)} (${a.lean}) none : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      push(
        `#guard (JsString.substring ${lit(s)} (${a.lean}) none : JsResult Unit JsString).run = ${okStr(s.substring(a.js))}`,
      )
    }
    for (const a of indices) {
      for (const b of indices) {
        if (isFracArg(a) || isFracArg(b)) {
          check(!Number.isInteger(isFracArg(a) ? a.js : b.js), "frac consistency")
          push(
            `#guard (JsString.substring ${lit(s)} (${a.lean}) (${b.lean}) : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        push(
          `#guard (JsString.substring ${lit(s)} (${a.lean}) (${b.lean}) : JsResult Unit JsString).run = ${okStr(s.substring(a.js, b.js))}`,
        )
      }
    }
  }

  // --- indexOf / lastIndexOf / includes (§8) ---
  const fromArgs = (s) => [
    { lean: "none" },
    { js: 0, lean: "some (.int 0)" },
    { js: -5, lean: "some (.int (-5))" },
    { js: 2, lean: "some (.int 2)" },
    { js: 100, lean: "some (.int 100)" },
    { js: NaN, lean: "some .nan" },
    { js: -0, lean: "some .negZero" },
    { js: 1.5, lean: `some (${fractionLiteral(1.5)})`, frac: true },
    { js: Infinity, lean: "some .posInf" },
    { js: -Infinity, lean: "some .negInf" },
  ]
  push("-- indexOf — empty needle returns min(max(from, 0), len), EL-COMP-012 §8")
  for (const s of STRINGS) {
    for (const needle of NEEDLES) {
      for (const from of fromArgs(s)) {
        if (isFracArg(from)) {
          check(!Number.isInteger(from.js), "frac consistency")
          push(
            `#guard (JsString.indexOf ${lit(s)} ${lit(needle)} (${from.lean}) : JsResult Unit JsNum).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        const v = from.lean === "none" ? s.indexOf(needle) : s.indexOf(needle, from.js)
        push(
          `#guard (JsString.indexOf ${lit(s)} ${lit(needle)} (${from.lean}) : JsResult Unit JsNum).run = some (.ok ${litNum(v)})`,
        )
      }
    }
  }
  push("-- lastIndexOf — absent or nan from searches the whole string, EL-COMP-012 §8")
  for (const s of STRINGS) {
    for (const needle of NEEDLES) {
      for (const from of fromArgs(s)) {
        if (isFracArg(from)) {
          check(!Number.isInteger(from.js), "frac consistency")
          push(
            `#guard (JsString.lastIndexOf ${lit(s)} ${lit(needle)} (${from.lean}) : JsResult Unit JsNum).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        const v = from.lean === "none" ? s.lastIndexOf(needle) : s.lastIndexOf(needle, from.js)
        push(
          `#guard (JsString.lastIndexOf ${lit(s)} ${lit(needle)} (${from.lean}) : JsResult Unit JsNum).run = some (.ok ${litNum(v)})`,
        )
      }
    }
  }
  push("-- includes, EL-COMP-012 §8")
  for (const s of STRINGS) {
    for (const needle of NEEDLES) {
      for (const from of fromArgs(s)) {
        if (isFracArg(from)) {
          check(!Number.isInteger(from.js), "frac consistency")
          push(
            `#guard (JsString.includes ${lit(s)} ${lit(needle)} (${from.lean}) : JsResult Unit Bool).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        const v = from.lean === "none" ? s.includes(needle) : s.includes(needle, from.js)
        push(
          `#guard (JsString.includes ${lit(s)} ${lit(needle)} (${from.lean}) : JsResult Unit Bool).run = some (.ok ${v})`,
        )
      }
    }
  }
  push("-- startsWith / endsWith, EL-COMP-012 §8")
  const posArgs = (s) => [
    { lean: "none" },
    { js: 0, lean: "some (.int 0)" },
    { js: 1, lean: "some (.int 1)" },
    { js: 100, lean: "some (.int 100)" },
    { js: NaN, lean: "some .nan" },
    { js: -0, lean: "some .negZero" },
    { js: 1.5, lean: `some (${fractionLiteral(1.5)})`, frac: true },
    { js: Infinity, lean: "some .posInf" },
  ]
  for (const s of STRINGS) {
    for (const needle of NEEDLES) {
      for (const pos of posArgs(s)) {
        if (isFracArg(pos)) {
          check(!Number.isInteger(pos.js), "frac consistency")
          push(
            `#guard (JsString.startsWith ${lit(s)} ${lit(needle)} (${pos.lean}) : JsResult Unit Bool).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        const v = pos.lean === "none" ? s.startsWith(needle) : s.startsWith(needle, pos.js)
        push(
          `#guard (JsString.startsWith ${lit(s)} ${lit(needle)} (${pos.lean}) : JsResult Unit Bool).run = some (.ok ${v})`,
        )
      }
      for (const pos of posArgs(s)) {
        if (isFracArg(pos)) {
          check(!Number.isInteger(pos.js), "frac consistency")
          push(
            `#guard (JsString.endsWith ${lit(s)} ${lit(needle)} (${pos.lean}) : JsResult Unit Bool).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        const v = pos.lean === "none" ? s.endsWith(needle) : s.endsWith(needle, pos.js)
        push(
          `#guard (JsString.endsWith ${lit(s)} ${lit(needle)} (${pos.lean}) : JsResult Unit Bool).run = some (.ok ${v})`,
        )
      }
    }
  }

  // --- split (§6) ---
  push("-- split — empty separator splits into code units, limit via ToUint32, EL-COMP-012 §6")
  const seps = [
    { lean: "none" },
    { js: "", lean: `some ${lit("")}` },
    { js: ",", lean: `some ${lit(",")}` },
    { js: "a", lean: `some ${lit("a")}` },
    { js: "😀", lean: `some ${lit("😀")}` },
  ]
  const limits = (s) => [
    { lean: "none" },
    { js: 0, lean: "some (.int 0)" },
    { js: 1, lean: "some (.int 1)" },
    { js: 2, lean: "some (.int 2)" },
    { js: 100, lean: "some (.int 100)" },
    { js: -1, lean: "some (.int (-1))" },
    { js: NaN, lean: "some .nan" },
    { js: -0, lean: "some .negZero" },
    { js: 1.5, lean: `some (${fractionLiteral(1.5)})`, frac: true },
    { js: Infinity, lean: "some .posInf" },
  ]
  for (const s of STRINGS) {
    for (const sep of seps) {
      for (const limit of limits(s)) {
        if (isFracArg(limit)) {
          check(!Number.isInteger(limit.js), "frac consistency")
          push(
            `#guard (JsString.split ${lit(s)} (${sep.lean}) (${limit.lean}) : JsResult Unit (List JsString)).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        const parts =
          sep.lean === "none"
            ? s.split(undefined, limit.js)
            : s.split(sep.js, limit.js)
        const rendered = parts.map(lit).join(", ")
        push(
          `#guard (JsString.split ${lit(s)} (${sep.lean}) (${limit.lean}) : JsResult Unit (List JsString)).run = some (.ok [${rendered}])`,
        )
      }
    }
  }
  check(JSON.stringify("a😀b".split("")) === JSON.stringify(["a", "\ud83d", "\ude00", "b"]), "empty separator splits units")

  // --- trim (§9) ---
  push("-- trim / trimStart / trimEnd — the WhiteSpace ∪ LineTerminator set, EL-COMP-012 §9")
  for (const s of TRIM_STRINGS) {
    push(`#guard JsString.trimStart ${lit(s)} = ${lit(s.trimStart())}`)
    push(`#guard JsString.trimEnd ${lit(s)} = ${lit(s.trimEnd())}`)
    push(`#guard JsString.trim ${lit(s)} = ${lit(s.trim())}`)
  }
  check("\u200Bx".trim() === "\u200Bx", "U+200B is not whitespace")

  // --- repeat (§10) ---
  push("-- repeat — RangeError below zero, engine limit as unsupported, EL-COMP-012 §10")
  const repeatCounts = (s) => [
    { js: 0, lean: ".int 0" },
    { js: 1, lean: ".int 1" },
    { js: 3, lean: ".int 3" },
    { js: -1, lean: ".int (-1)" },
    { js: NaN, lean: ".nan" },
    { js: -0, lean: ".negZero" },
    { js: 2.5, lean: `(${fractionLiteral(2.5)})`, frac: true },
    { js: Infinity, lean: ".posInf" },
    { js: -Infinity, lean: ".negInf" },
  ]
  for (const s of STRINGS) {
    for (const count of repeatCounts(s)) {
      if (isFracArg(count)) {
        check(!Number.isInteger(count.js), "frac consistency")
        push(
          `#guard (JsString.repeatStr ${lit(s)} (${count.lean}) () : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
        )
        continue
      }
      if (typeof count.js === "number" && (count.js < 0 || count.js === Infinity)) {
        expectThrow(() => s.repeat(count.js), `repeat(${count.js})`)
        push(
          `#guard (JsString.repeatStr ${lit(s)} (${count.lean}) () : JsResult Unit JsString).run = some (.error (.thrown ()))`,
        )
        continue
      }
      push(`#guard (JsString.repeatStr ${lit(s)} (${count.lean}) () : JsResult Unit JsString).run = ${okStr(s.repeat(count.js))}`)
    }
  }
  // The engine-maximum boundary: a result one unit past 2^29 − 24 is a real
  // throw in Node (V8 pre-checks before allocating) and `unsupported` in the
  // model, because the exact limit is engine-dependent (§10).
  {
    const overLimit = 536870889
    check(overLimit > 536870888, "over-limit count sanity")
    expectThrow(() => "a".repeat(overLimit), `repeat(${overLimit})`)
    push(
      `#guard (JsString.repeatStr ${lit("a")} (.int ${overLimit}) () : JsResult Unit JsString).run = some (.error (.model .unsupported))`,
    )
  }

  // --- padStart / padEnd (§11) ---
  push("-- padStart / padEnd — fill truncated to fit, engine limit as unsupported, EL-COMP-012 §11")
  const padTargets = [
    { js: 2, lean: ".int 2" },
    { js: 0, lean: ".int 0" },
    { js: -1, lean: ".int (-1)" },
    { js: NaN, lean: ".nan" },
    { js: -0, lean: ".negZero" },
    { js: 5, lean: ".int 5" },
    { js: 7, lean: ".int 7" },
    { js: 1.5, lean: `(${fractionLiteral(1.5)})`, frac: true },
    { js: Infinity, lean: ".posInf" },
    { js: -Infinity, lean: ".negInf" },
  ]
  const padFills = [
    { lean: "none", js: undefined },
    { js: "x", lean: `some ${lit("x")}` },
    { js: "ab", lean: `some ${lit("ab")}` },
    { js: "😀x", lean: `some ${lit("😀x")}` },
  ]
  for (const s of ["abc", ""]) {
    for (const target of padTargets) {
      for (const fill of padFills) {
        if (isFracArg(target)) {
          check(!Number.isInteger(target.js), "frac consistency")
          push(
            `#guard (JsString.padStart ${lit(s)} (${target.lean}) (${fill.lean}) : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
          )
          push(
            `#guard (JsString.padEnd ${lit(s)} (${target.lean}) (${fill.lean}) : JsResult Unit JsString).run = some (.error (.model .nonIntegral))`,
          )
          continue
        }
        if (target.js === Infinity) {
          expectThrow(() => s.padStart(target.js, fill.js), "padStart(Infinity)")
          push(
            `#guard (JsString.padStart ${lit(s)} (${target.lean}) (${fill.lean}) : JsResult Unit JsString).run = some (.error (.model .unsupported))`,
          )
          push(
            `#guard (JsString.padEnd ${lit(s)} (${target.lean}) (${fill.lean}) : JsResult Unit JsString).run = some (.error (.model .unsupported))`,
          )
          continue
        }
        const startV = s.padStart(target.js, fill.js)
        const endV = s.padEnd(target.js, fill.js)
        push(
          `#guard (JsString.padStart ${lit(s)} (${target.lean}) (${fill.lean}) : JsResult Unit JsString).run = ${okStr(startV)}`,
        )
        push(
          `#guard (JsString.padEnd ${lit(s)} (${target.lean}) (${fill.lean}) : JsResult Unit JsString).run = ${okStr(endV)}`,
        )
      }
    }
  }
  check("abc".padStart(5, "😀x") === "😀abc", "unit-level fill truncation")

  // --- replace / replaceAll (§12) ---
  push("-- replace / replaceAll — GetSubstitution expands $&, $`, $', $$, EL-COMP-012 §12")
  const patterns = ["", "a", "b", "😀", "z", "\uD800"]
  const replacements = ["x", "$&$&", "$`", "$'", "$$", "[$&]", "$", "$y"]
  for (const s of REPLACE_STRINGS) {
    for (const pattern of patterns) {
      for (const replacement of replacements) {
        push(
          `#guard JsString.replace ${lit(s)} ${lit(pattern)} ${lit(replacement)} = ${lit(s.replace(pattern, replacement))}`,
        )
        push(
          `#guard JsString.replaceAll ${lit(s)} ${lit(pattern)} ${lit(replacement)} = ${lit(s.replaceAll(pattern, replacement))}`,
        )
      }
    }
  }
  check("abc".replace("b", "$&$&") === "abbc", "GetSubstitution $&")
  check("abc".replaceAll("", "-") === "-a-b-c-", "empty-pattern insertions")

  // --- toUpperCase / toLowerCase (§13) ---
  push("-- toUpperCase / toLowerCase — ASCII-only model, non-ASCII fails unsupported, EL-COMP-012 §13")
  for (const s of STRINGS) {
    const nonAscii = [...s].some((c) => c.charCodeAt(0) >= 0x80)
    if (nonAscii) {
      push(
        `#guard (JsString.toUpperCase ${lit(s)} : JsResult Unit JsString).run = some (.error (.model .unsupported))`,
      )
      push(
        `#guard (JsString.toLowerCase ${lit(s)} : JsResult Unit JsString).run = some (.error (.model .unsupported))`,
      )
    } else {
      push(
        `#guard (JsString.toUpperCase ${lit(s)} : JsResult Unit JsString).run = ${okStr(s.toUpperCase())}`,
      )
      push(
        `#guard (JsString.toLowerCase ${lit(s)} : JsResult Unit JsString).run = ${okStr(s.toLowerCase())}`,
      )
    }
  }
  check("aBc9!".toUpperCase() === "ABC9!", "ASCII upper sanity")
  check("ß".toUpperCase() === "SS", "full case mapping is out of v0 scope")

  return {
    title: "GridString",
    imports: ["import TsLean.String", "import TsLean.Result"],
    component: "EL-COMP-012",
    intro: [
      "",
      `Grid: ${STRINGS.length} strings over ${guards.length} guarded rows covering every`,
      "EL-COMP-012 operation: length, equality, code-unit ordering (including the",
      "EV-11 astral/U+FF01 pair), append, the construction views, indexing and",
      "slicing, search, split, trim, repeat, padding, GetSubstitution, and the",
      "ASCII-only case conversion. Every expected value is computed by Node at",
      "generation time and asserted against the normative rows; a guard here is",
      "a build-time differential test of `TsLean.String` against JavaScript.",
    ],
    guards,
  }
}

// The scalar-value view exists exactly when no lone surrogate occurs.
function validScalarString(s) {
  const units = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i]
    if (u >= 0xd800 && u <= 0xdbff) {
      const v = units[i + 1]
      if (v === undefined || v < 0xdc00 || v > 0xdfff) return null
      i += 1
    } else if (u >= 0xdc00 && u <= 0xdfff) {
      return null
    }
  }
  let out = ""
  for (const c of s) out += c
  return out
}

function escapeLeanString(s) {
  let out = ""
  for (const c of s) {
    if (c === '"') out += '\\"'
    else if (c === "\\") out += "\\\\"
    else out += c
  }
  return out
}

export { generate }

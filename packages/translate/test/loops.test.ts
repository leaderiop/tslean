import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-32: `while`, `for (;;)`, `do … while` and `for…of` in the real Lean
 * compiler against a FRESH Node run of the same TypeScript.
 *
 * Every row runs the fixture function in Node (this process imports the
 * fixture) and turns the outcome into a `#guard` on the emitted Lean: a value,
 * or the thrown record's tag. Rows marked `model` are where the model leaves
 * JavaScript on purpose — a finite non-integer compared or floored has no
 * magnitude in `JsNum` (`frac`), so the emitted Lean fails `nonIntegral`
 * instead of guessing; the Node value is still computed and documented.
 * Divergence (`forever`) is checked by the native oracle (`oracle.test.ts`:
 * the request times out), never by evaluating it here. */

const REL = "packages/translate/test/fixtures/loops/input.ts"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** Node's documented answer (checked against the fresh run). */
  readonly node: unknown
  /** The model's answer when it is not Node's value. */
  readonly model?: "nonIntegral"
}

const THROWS = { thrown: "Zero" }

const ROWS: readonly Row[] = [
  // while: the test before every iteration.
  { fn: "sumBelow", args: [4], node: 6 },
  { fn: "sumBelow", args: [0], node: 0 },
  { fn: "sumBelow", args: [-3], node: 0 },
  { fn: "sumBelow", args: [NaN], node: 0 },
  { fn: "sumBelow", args: [0.5], node: 0, model: "nonIntegral" },
  // for: initialiser scoped to the loop, update after the body.
  { fn: "forTwice", args: [4], node: 18 },
  { fn: "forTwice", args: [0], node: 0 },
  { fn: "forNoDecl", args: [7], node: 9 },
  { fn: "forNoDecl", args: [0], node: 0 },
  // do…while runs once before the test; its `continue` goes to the test.
  { fn: "doOnce", args: [5], node: 6 },
  { fn: "doOnce", args: [-3], node: 0 },
  { fn: "doContinue", args: [5], node: 12 },
  { fn: "doContinue", args: [0], node: 0 },
  // break / continue (with the update) / labelled break from a nested loop.
  { fn: "breakContinue", args: [10], node: 8 },
  { fn: "breakContinue", args: [3], node: 1 },
  { fn: "labelled", args: [5], node: 13 },
  { fn: "labelled", args: [3], node: 6 },
  // early return from `while (true)`.
  { fn: "firstAbove", args: [3, 20], node: 24 },
  { fn: "firstAbove", args: [50, 20], node: 50 },
  { fn: "firstAbove", args: [0.5, 3], node: 4, model: "nonIntegral" },
  // a throw inside a loop.
  { fn: "firstZeroAt", args: [[1, 2, 3]], node: 6 },
  { fn: "firstZeroAt", args: [[1, 0, 3]], node: THROWS },
  { fn: "firstZeroAt", args: [[]], node: 0 },
  // a callback capturing a per-iteration const.
  { fn: "closures", args: [3], node: 69 },
  { fn: "closureOverIndex", args: [3], node: 15 },
  // NaN in a test is false; a fraction is a model failure.
  { fn: "countUp", args: [0, 10], node: 3 },
  { fn: "countUp", args: [NaN, 10], node: 0 },
  { fn: "countUp", args: [5, 2], node: 0 },
  { fn: "countUp", args: [0.5, 3], node: 3, model: "nonIntegral" },
  // short-circuit in the test: the fraction is compared only when reached.
  { fn: "shortCircuit", args: [1], node: 1 },
  { fn: "shortCircuit", args: [3], node: 3, model: "nonIntegral" },
  // switch in a loop: `break` leaves the switch (early break skips the rest).
  { fn: "switchInLoop", args: [5, false], node: 33 },
  { fn: "switchInLoop", args: [5, true], node: 13 },
  // for…of with continue / break / return; labelled break from a nested while.
  { fn: "scan", args: [[1, -2, 3]], node: 4 },
  { fn: "scan", args: [[1, 200, 3]], node: -1 },
  { fn: "scan", args: [[5, 50, 7]], node: 5 },
  { fn: "scan", args: [[]], node: 0 },
  { fn: "nestedOf", args: [[3, 5, 2]], node: 7 },
  { fn: "nestedOf", args: [[1, 1]], node: 2 },
  // try in a loop: break / continue / return out of the try block.
  { fn: "tryInLoop", args: [3], node: 100 },
  { fn: "tryInLoop", args: [4], node: 300 },
  { fn: "tryInLoop", args: [8], node: 15 },
  // finally after a return; its throw replaces the outcome.
  { fn: "finallyThrows", args: [5], node: 5 },
  { fn: "finallyThrows", args: [1], node: THROWS },
  { fn: "finallyThrows", args: [0], node: THROWS },
  // a reassigned parameter; Math.floor of a fraction is a model failure.
  { fn: "halvings", args: [16], node: 4 },
  { fn: "halvings", args: [1], node: 0 },
  { fn: "halvings", args: [NaN], node: 0 },
  { fn: "halvings", args: [10], node: 3, model: "nonIntegral" },
  // a loop inside a callback; recursion from a loop body; shadowing.
  { fn: "counts", args: [[3, 0, 2]], node: [3, 0, 2] },
  { fn: "pow2", args: [0], node: 1 },
  { fn: "pow2", args: [5], node: 32 },
  { fn: "shadow", args: [3], node: 7 },
  // rebinding across iterations; for…of over an array its body rebinds.
  { fn: "rebind", args: [3], node: [0, 1, 2, 0, 10, 20] },
  { fn: "rebind", args: [0], node: [] },
  // `catch { … }` binds nothing: the handler reads the user's `e` (reviewer).
  { fn: "catchShadow", args: [5], node: -1 },
  { fn: "catchShadow", args: [0], node: 0 },
  // T-P0-52: the `for` update `i += 1` crashed the whole extraction.
  { fn: "forPlusEq", args: [7], node: 7 },
  // `i++` / `i--` / `++k` / `--k` / comma updates, compound assignment.
  { fn: "sumUpTo", args: [5], node: 10 },
  { fn: "sumUpTo", args: [0], node: 0 },
  { fn: "sumUpTo", args: [NaN], node: 0 },
  { fn: "sumUpTo", args: [2.5], node: 3, model: "nonIntegral" },
  { fn: "countDown", args: [4], node: 37 },
  { fn: "countDown", args: [0], node: 33 },
  { fn: "meet", args: [6], node: 3 },
  { fn: "meet", args: [7], node: 4 },
  { fn: "meet", args: [0], node: 0 },
  { fn: "compound", args: [5], node: 0 },
  { fn: "compound", args: [-4], node: -3 },
  { fn: "compound", args: [1], node: 1 },
  { fn: "compound", args: [NaN], node: NaN },
  { fn: "compound", args: [Infinity], node: NaN },
  { fn: "bump", args: [1], node: 2 },
  { fn: "bump", args: [-1], node: 0 },
  { fn: "bump", args: [0.5], node: 1.5, model: "nonIntegral" },
  { fn: "bump", args: [NaN], node: NaN },
  { fn: "bump", args: [Infinity], node: Infinity },
  { fn: "bump", args: [-Infinity], node: -Infinity },
  // `continue outer` from nested loops; the label stack of a labelled `while`.
  { fn: "skipRows", args: [3], node: 104 },
  { fn: "skipRows", args: [0], node: 0 },
  { fn: "labelStack", args: [5], node: 35 },
  { fn: "labelStack", args: [0], node: 0 },
  { fn: "firstPairs", args: [[1, 4, 2, 3]], node: 4 },
  { fn: "firstPairs", args: [[1, 2]], node: 200 },
  { fn: "firstPairs", args: [[]], node: 0 },
  // switch cases ending in `continue`, `break outer`, `continue outer`, `throw`.
  { fn: "caseJumps", args: [2], node: 22 },
  { fn: "caseJumps", args: [5], node: 34 },
  { fn: "caseJumps", args: [0], node: 0 },
  { fn: "caseThrow", args: [1], node: 10 },
  { fn: "caseThrow", args: [7], node: 7 },
  { fn: "caseThrow", args: [0], node: THROWS },
  // T-P0-61: updates at a value position, hoisted before their statement. Postfix yields the old value, prefix the
  // new one; a fraction is a model failure once it meets arithmetic, NaN and ±Infinity step as themselves.
  { fn: "postPre", args: [1], node: [1, 3, 3, 1, 1] },
  { fn: "postPre", args: [0], node: [0, 2, 2, 0, 0] },
  { fn: "postPre", args: [0.5], node: [0.5, 2.5, 2.5, 0.5, 0.5], model: "nonIntegral" },
  { fn: "postPre", args: [NaN], node: [NaN, NaN, NaN, NaN, NaN] },
  { fn: "postPre", args: [Infinity], node: [Infinity, Infinity, Infinity, Infinity, Infinity] },
  { fn: "postPre", args: [-Infinity], node: [-Infinity, -Infinity, -Infinity, -Infinity, -Infinity] },
  { fn: "returnPost", args: [1], node: 1 },
  { fn: "returnPost", args: [0.5], node: 0.5, model: "nonIntegral" },
  { fn: "returnPost", args: [NaN], node: NaN },
  { fn: "returnPost", args: [Infinity], node: Infinity },
  { fn: "returnPre", args: [1], node: 2 },
  { fn: "returnPre", args: [0.5], node: 1.5, model: "nonIntegral" },
  { fn: "returnPre", args: [NaN], node: NaN },
  { fn: "returnPre", args: [-Infinity], node: -Infinity },
  { fn: "fieldPost", args: [1], node: [1, 4, 4] },
  { fn: "fieldPost", args: [0.5], node: [0.5, 3, 3], model: "nonIntegral" },
  { fn: "fieldPost", args: [NaN], node: [NaN, NaN, NaN] },
  { fn: "fieldPost", args: [Infinity], node: [Infinity, Infinity, Infinity] },
  { fn: "compoundValue", args: [1], node: [3, 2, 6, 3, 3, 3] },
  { fn: "compoundValue", args: [0], node: [2, 1, 3, 1.5, 1.5, 1.5], model: "nonIntegral" },
  { fn: "compoundValue", args: [0.5], node: [2.5, 1.5, 4.5, 2.25, 2.25, 2.25], model: "nonIntegral" },
  { fn: "compoundValue", args: [NaN], node: [NaN, NaN, NaN, NaN, NaN, NaN] },
  { fn: "compoundValue", args: [Infinity], node: [Infinity, Infinity, Infinity, Infinity, NaN, NaN] },
  { fn: "compoundValue", args: [-Infinity], node: [-Infinity, -Infinity, -Infinity, -Infinity, NaN, NaN] },
  { fn: "chain", args: [1], node: [2, 2, 2] },
  { fn: "chain", args: [0.5], node: [1.5, 1.5, 1.5], model: "nonIntegral" },
  { fn: "chain", args: [NaN], node: [NaN, NaN, NaN] },
  { fn: "chain", args: [Infinity], node: [Infinity, Infinity, Infinity] },
  { fn: "setParam", args: [1], node: 11 },
  { fn: "setParam", args: [0.5], node: 10.5, model: "nonIntegral" },
  { fn: "setParam", args: [NaN], node: NaN },
  { fn: "setParam", args: [-Infinity], node: -Infinity },
  { fn: "forInitUpdate", args: [1], node: 8 },
  { fn: "forInitUpdate", args: [0], node: 4 },
  { fn: "forInitUpdate", args: [0.5], node: 6, model: "nonIntegral" },
  { fn: "forInitUpdate", args: [NaN], node: NaN },
  { fn: "forInitUpdate", args: [Infinity], node: Infinity },
  // `??=` assigns (and runs its right side) only on a nullish place: x > 0 never reaches `failNum()`.
  { fn: "nullishAssign", args: [1], node: [1, 2, 2] },
  { fn: "nullishAssign", args: [2], node: [2, 1, 1] },
  { fn: "nullishAssign", args: [0], node: THROWS },
  { fn: "nullishAssign", args: [0.5], node: [0.5, 1, 1], model: "nonIntegral" },
  { fn: "nullishAssign", args: [NaN], node: THROWS },
  { fn: "nullishAssign", args: [Infinity], node: [Infinity, 1, 1] },
  { fn: "nullishAssign", args: [-Infinity], node: THROWS },
  // `||=` / `&&=` on booleans; `orShort(true)` never reaches `failBool()`.
  { fn: "boolAssign", args: [true, true], node: [true, true, true, true, true, true] },
  { fn: "boolAssign", args: [true, false], node: [true, false, true, true, false, false] },
  { fn: "boolAssign", args: [false, true], node: [true, false, false, false, false, false] },
  { fn: "boolAssign", args: [false, false], node: [false, false, true, true, false, false] },
  { fn: "orShort", args: [true], node: true },
  { fn: "orShort", args: [false], node: THROWS },
  // `||=` on a number: 0 and NaN are falsy.
  { fn: "numOr", args: [1], node: 2 },
  { fn: "numOr", args: [0], node: 10 },
  { fn: "numOr", args: [0.5], node: 1, model: "nonIntegral" },
  { fn: "numOr", args: [NaN], node: 10 },
  { fn: "numOr", args: [Infinity], node: Infinity },
  { fn: "numOr", args: [-Infinity], node: -Infinity },
  // `??=` / `||=` on an optional property (review F1): absent takes the right side, present keeps its value
  // (`||=`: unless falsy, 0 and NaN), as a statement and at a value position.
  { fn: "optNullishAssign", args: [3, true], node: [3, 3, 3] },
  { fn: "optNullishAssign", args: [3, false], node: [7, 9, 9] },
  { fn: "optNullishAssign", args: [0, true], node: [0, 0, 0] },
  { fn: "optNullishAssign", args: [NaN, true], node: [NaN, NaN, NaN] },
  { fn: "optNullishAssign", args: [-Infinity, true], node: [-Infinity, -Infinity, -Infinity] },
  { fn: "optOrAssign", args: [3, true], node: [3, 3, 3] },
  { fn: "optOrAssign", args: [3, false], node: [7, 5, 5] },
  { fn: "optOrAssign", args: [0, true], node: [7, 5, 5] },
  { fn: "optOrAssign", args: [NaN, true], node: [7, 5, 5] },
  { fn: "optOrAssign", args: [Infinity, true], node: [Infinity, Infinity, Infinity] },
  // The same through a non-literal element key `o[k]`, `const k = "n"` (review F2).
  { fn: "optKeyNullishAssign", args: [3, true], node: [3, 3, 3] },
  { fn: "optKeyNullishAssign", args: [3, false], node: [7, 9, 9] },
  { fn: "optKeyNullishAssign", args: [0, true], node: [0, 0, 0] },
  { fn: "optKeyNullishAssign", args: [NaN, true], node: [NaN, NaN, NaN] },
  { fn: "optKeyNullishAssign", args: [-Infinity, true], node: [-Infinity, -Infinity, -Infinity] },
  { fn: "optKeyOrAssign", args: [3, true], node: [3, 3, 3] },
  { fn: "optKeyOrAssign", args: [3, false], node: [7, 5, 5] },
  { fn: "optKeyOrAssign", args: [0, true], node: [7, 5, 5] },
  { fn: "optKeyOrAssign", args: [NaN, true], node: [7, 5, 5] },
  { fn: "optKeyOrAssign", args: [Infinity, true], node: [Infinity, Infinity, Infinity] },
  // A computed `[SURROGATE]` declaration through its constant key (review F2).
  { fn: "optComputedKeyAssign", args: [3, true], node: [3, 3, 3] },
  { fn: "optComputedKeyAssign", args: [3, false], node: [7, 5, 5] },
  { fn: "optComputedKeyAssign", args: [0, true], node: [0, 5, 5] },
  { fn: "optComputedKeyAssign", args: [NaN, false], node: [7, 5, 5] },
  { fn: "strAppend", args: [true], node: 1 },
  { fn: "strAppend", args: [false], node: 0 },
  { fn: "tempHygiene", args: [3], node: 10 },
  { fn: "tempHygiene", args: [NaN], node: NaN },
]

/** A JS value as a Lean term of the model. */
function term(v: unknown): string {
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "TsLean.JsNum.nan"
    if (v === Infinity) return "TsLean.JsNum.posInf"
    if (v === -Infinity) return "TsLean.JsNum.negInf"
    if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
    // `BigInt` prints the exact digits (`String(1e21)` is "1e+21", which is not a Lean literal).
    return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
  }
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** Node's outcome of one row: the value, or the thrown record's tag. */
function nodeOutcome(exports: Record<string, unknown>, row: Row): unknown {
  try {
    return (exports[row.fn] as (...xs: unknown[]) => unknown)(...row.args)
  } catch (error) {
    return { thrown: (error as { _tag: string })._tag }
  }
}

/** `argTerm` renders one argument of one function; the default is the model's term of the JS value. */
function guardFor(row: Row, node: unknown, generic: ReadonlySet<string>, argTerm: (fn: string, arg: unknown) => string = (_, arg) => term(arg)): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => argTerm(row.fn, a)).join(" ")})`
  const doc = `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}`
  // A `match` rather than `=`: a thrown record type has no `DecidableEq`.
  if (row.model !== undefined) return `${doc}; model: ${row.model}\n#guard (match ${call}.run with | some (.error (.model .${row.model})) => true | _ => false)`
  if (node !== null && typeof node === "object" && "thrown" in node) {
    return `${doc}\n#guard (match ${call}.run with | some (.error (.thrown r)) => r._tag == TsLean.JsString.ofUtf16 ${JSON.stringify((node as { thrown: string }).thrown)} | _ => false)`
  }
  return `${doc}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node)}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/loops/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

describe("loops in the real Lean compiler against fresh Node runs (T-P2-32)", () => {
  it("every loop shape agrees with Node (or fails the model where JS computes a fraction)", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const guards = ROWS.map((row) => {
      const node = nodeOutcome(exports, row)
      // The documented Node answer is the fresh one.
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      return guardFor(row, node, generic)
    })
    const emitted = moduleText(mod).join("\n")
    // Every loop reached Lean: no refusal line, no comment in place of a statement.
    expect(emitted).not.toMatch(/-- (TSL-E5|loop:)/)
    expect(emitted).toContain("TsLean.Loop.run")
    expect(emitted).toContain("TsLean.tryFinally")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("forever(1) provably denotes `none` (divergence), never a value", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const proof = [
      "theorem forever_diverges : (forever (ε := Empty) (TsLean.JsNum.int 1)).run = none := by",
      "  unfold forever",
      "  dsimp only",
      "  rw [TsLean.Loop.run_eq_none_of_invariant _ (fun s => s = TsLean.JsNum.int 1) ?h _ rfl]",
      "  · rfl",
      "  · intro s hs",
      "    subst hs",
      "    exact ⟨_, rfl, rfl⟩",
      "#print axioms forever_diverges",
    ].join("\n")
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${proof}\n`)
    expect(result.output).not.toContain("error")
    expect(result.output).not.toContain("sorryAx")
    expect(result.status).toBe(0)
  })

  it("control: the pre-fix answers (sumBelow(4) = 0, the loop dropped) are rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    for (const wrong of [
      "#guard (match (sumBelow (ε := Empty) (TsLean.JsNum.int 4)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 0) | _ => false)",
      // `continue` in do…while must go to the test, not restart the body.
      "#guard (match (doContinue (ε := Empty) (TsLean.JsNum.int 0)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 3) | _ => false)",
    ]) {
      const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
      expectRejected(result, FALSE_GUARD, { about: wrong })
    }
  })
})

// ---------------------------------------------------------------------------
// T-CHK-32: a `default` that is not the last clause (front-end fixture; the refusals are pinned in
// packages/front/test/switch-default-fallthrough.test.ts)
// ---------------------------------------------------------------------------

const MIDDLE_DIR = "packages/front/test/fixtures/switch-default-fallthrough"
const MIDDLE_REL = `${MIDDLE_DIR}/input.ts`

const XS = [-1, 0, 1, 2, 3, 5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const FLAGS = [true, false]
const over = (fn: string, xs: readonly number[]): Row[] => xs.map((x) => ({ fn, args: [x], node: null }))
const withFlag = (fn: string): Row[] => XS.flatMap((x) => FLAGS.map((c) => ({ fn, args: [x, c], node: null })))

/** `node` is filled from the fresh Node run; the rows only choose the inputs. */
const MIDDLE_ROWS: readonly Row[] = [
  ...over("lastWithBreak", XS),
  ...over("lastWithoutBreak", XS), // the controls: a LAST default, with and without `break`
  ...over("lastEmpty", [0, 1, 2]),
  ...withFlag("middleBreak"),
  ...over("middleReturn", XS),
  ...over("middleContinue", [0, 1, 2, 3, 4, 6]), // the default `continue`s the enclosing loop; `case 1`/`case 3` break out of the switch only
  ...over("middleThrow", [-1, 0, 1, 2, 3]),
  ...withFlag("middleIfElse"),
  ...[0, 2, 3].flatMap((x) => FLAGS.flatMap((c) => FLAGS.map((d) => ({ fn: "middleNestedIf", args: [x, c, d], node: null })))),
  ...over("middleBetweenGroups", [-1, 0, 1, 2, 3, 4, 5]),
  ...over("middleFirst", [0, 7, 8]),
  ...[1, 2, 3, 4].flatMap((x) => FLAGS.map((c) => ({ fn: "middleBlock", args: [x, c], node: null }))),
  ...[0, 1, 2, 3].flatMap((x) => [0, 1, 2].map((y) => ({ fn: "middleNestedSwitch", args: [x, y], node: null }))),
  ...over("emptyDefaultAbove", [0, 2, Number.NaN]), // a default with no body shares the next one's (T-P6-324)
]

describe("a middle default that jumps, against fresh Node runs in the real Lean compiler (T-CHK-32)", () => {
  async function middleFixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
    const { program, outcomes } = await recorded(`${MIDDLE_DIR}/tsconfig.json`)
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${MIDDLE_REL}#`))
    // the refusals are not in the module: only the controls reach Lean
    expect(mine.filter((o) => o.decl.includes("#refused")).map((o) => o.status)).toEqual(new Array(6).fill("refused"))
    expect(mine.filter((o) => !o.decl.includes("#refused") && o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === MIDDLE_REL) as TsirModule
    expect(mod.functions.some((f) => f.name.startsWith("refused"))).toBe(false)
    const index = indexProgram([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
    return { mod, generic }
  }

  it("the Node facts the refusals protect: the default falls into the next case in JavaScript, and the model's default slot could not say so", async () => {
    const f = (await import(pathToFileURL(join(REPO, MIDDLE_REL)).href)) as Record<string, (...a: unknown[]) => unknown>
    expect(f.refusedMiddleFall!(-1, true)).toBe(1011) // Lean (the default slot alone) gave 1009
    expect(f.refusedMiddleFall!(1, true)).toBe(1001)
    expect(f.refusedMiddleFall!(2, true)).toBe(1002)
    expect(f.emptyDefaultAbove!(0)).toBe(2) // the empty default runs `case 2`'s body for every x
    expect(f.refusedIfCompletes!(0, false)).toBe(11)
    expect(f.refusedIfCompletes!(0, true)).toBe(9)
    expect(f.middleBreak!(-1, true)).toBe(1009) // the control the refusal must not touch
  })

  it("every extracted control agrees with Node: a last default, and a middle default ending in break, return, continue, throw, an if/else, nested ifs, between empty-case groups, first, around a nested switch", { timeout: 900000 }, async () => {
    const { mod, generic } = await middleFixture()
    const exports = (await import(pathToFileURL(join(REPO, MIDDLE_REL)).href)) as Record<string, unknown>
    const outcomes = new Set<string>()
    const guards = MIDDLE_ROWS.map((row) => {
      const node = nodeOutcome(exports, row)
      outcomes.add(typeof node === "object" && node !== null ? "thrown" : "value")
      return guardFor(row, node, generic)
    })
    expect(guards.length).toBe(122)
    expect(outcomes).toEqual(new Set(["value", "thrown"])) // a throwing default is a row, not only a value
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- (TSL-E|loop:)/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(MIDDLE_REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the answer a falling-through default would give (1011 for `middleBreak(-1, true)`) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await middleFixture()
    const wrong = "#guard (match (middleBreak (ε := Empty) (TsLean.JsNum.int (-1)) true).run with | some (.ok v) => decide (v = TsLean.JsNum.int 1011) | _ => false)"
    const right = "#guard (match (middleBreak (ε := Empty) (TsLean.JsNum.int (-1)) true).run with | some (.ok v) => decide (v = TsLean.JsNum.int 1009) | _ => false)"
    const emitted = moduleText(mod).join("\n")
    const bad = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(MIDDLE_REL)}\n${wrong}\n`)
    expectRejected(bad, FALSE_GUARD)
    const good = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(MIDDLE_REL)}\n${right}\n`)
    expect(good.output).not.toContain("error")
    expect(good.status).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// T-CHK-33: a negative integer `case` label (front-end fixture; the extraction and the refusals are pinned in
// packages/front/test/switch-negative-label.test.ts)
// ---------------------------------------------------------------------------

const NEG_DIR = "packages/front/test/fixtures/switch-negative-label"
const NEG_REL = `${NEG_DIR}/input.ts`

/** Every sign, `-0`, `NaN` and the infinities: the labels are integers, so the three non-integers equal no label. */
const SCRUTINEES = [-5, -4, -3, -2, -1, 0, 1, 2, 3, -0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const rowsOver = (fns: readonly string[], xs: readonly number[]): Row[] => fns.flatMap((fn) => xs.map((x) => ({ fn, args: [x], node: null })))

const NEG_ROWS: readonly Row[] = [
  ...rowsOver(["signCode", "groups", "mixed", "onlyNegative", "negZero", "zeroThenNegZero", "negZeroThenZero", "defaultFirst", "negScrutinee", "shifted"], SCRUTINEES),
  // finite non-integer scrutinees: `==` of `frac` and an `int` is false, so the default runs (as in Node)
  ...rowsOver(["signCode", "groups", "negZero", "defaultFirst"], [0.5, -0.5, 1.5, -1.5]),
  ...rowsOver(["spelled"], [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, Number.NaN]),
  ...rowsOver(["radix"], [-1e21, -9007199254740993, -9007199254740992, -9007199254740991, -1000000, -1000, -16, -5, 5, 1000, 1e21, Number.NaN]),
  // `undefined` equals no label; `JsNum.strictEq` of a `frac` and an `int` is false (only `frac === frac` fails `nonIntegral`)
  ...[-1, 0, 1, undefined, Number.NaN, Number.NEGATIVE_INFINITY, 0.5, -0.5].map((x) => ({ fn: "optional", args: [x], node: null })),
  ...[[], [1], [1, 2, 3]].map((xs) => ({ fn: "lengthOf", args: [xs], node: null })),
  ...rowsOver(["sumSteps"], [-3, -2, -1, 0, 1, 2, 5, Number.NaN]),
  // T-P6-30: `case +1:` is the label 1, `case +-1:` the label -1
  ...rowsOver(["plusLabel"], SCRUTINEES),
]

describe("a negative integer case label, against fresh Node runs in the real Lean compiler (T-CHK-33)", () => {
  async function negativeFixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
    const { program, outcomes } = await recorded(`${NEG_DIR}/tsconfig.json`)
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${NEG_REL}#`))
    // the refusals are not in the module: only the extracted functions reach Lean
    expect(mine.filter((o) => o.decl.includes("#refused")).map((o) => o.status)).toEqual(new Array(17).fill("refused"))
    expect(mine.filter((o) => !o.decl.includes("#refused") && o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === NEG_REL) as TsirModule
    expect(mod.functions.some((f) => f.name.startsWith("refused"))).toBe(false)
    const index = indexProgram([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
    return { mod, generic }
  }

  // `optional` takes an `Option JsNum`: `undefined` is `none`, a number `some`.
  const optionalArg = (fn: string, arg: unknown): string => (fn !== "optional" ? term(arg) : arg === undefined ? "none" : `(some ${term(arg)})`)

  it("the Node facts the refusals protect: a constant, a double negation and a sum are labels in JavaScript too", async () => {
    const f = (await import(pathToFileURL(join(REPO, NEG_REL)).href)) as Record<string, (...a: unknown[]) => unknown>
    expect(f.refusedConstant!(-1)).toBe(1)
    expect(f.refusedVariable!(-3, 3)).toBe(1)
    expect(f.refusedDoubleNegation!(1)).toBe(1)
    expect(f.refusedNegatedNegation!(1)).toBe(1)
    expect(f.refusedNegatedSum!(-2)).toBe(1)
    expect(f.refusedBitNot!(-2)).toBe(1)
    expect(f.refusedNegInfinity!(-Infinity)).toBe(1)
    expect(f.refusedNegString!(-1)).toBe(1) // `-"1"` is -1
    expect(f.refusedNegBoolean!(-1)).toBe(1) // `-true` is -1
    expect(f.refusedMathCall!(2)).toBe(1)
    expect(f.refusedNaN!(NaN)).toBe(0) // `NaN === NaN` is false: no scrutinee ever matches this label
    expect(f.refusedFraction!(-0.5)).toBe(1)
    // and the extracted ones: `-0 === 0`, the first matching case wins, a repeated label is harmless
    expect(f.negZero!(0)).toBe(1)
    expect(f.negZero!(-0)).toBe(1)
    expect(f.zeroThenNegZero!(-0)).toBe(1)
    expect(f.negZeroThenZero!(0)).toBe(1)
    expect(f.signCode!(-1)).toBe(100)
    expect(f.signCode!(-0.5)).toBe(0)
    expect([f.plusLabel!(1), f.plusLabel!(-1), f.plusLabel!(0)]).toEqual([1, 2, 0])
  })

  it("every extracted function agrees with Node: signs, groups, `-0`, spellings, a default first, an optional, a length, a loop, a negated scrutinee", { timeout: 900000 }, async () => {
    const { mod, generic } = await negativeFixture()
    const exports = (await import(pathToFileURL(join(REPO, NEG_REL)).href)) as Record<string, unknown>
    const outcomes = new Set<unknown>()
    const guards = NEG_ROWS.map((row) => {
      const node = nodeOutcome(exports, row)
      outcomes.add(node)
      return guardFor(row, node, generic, optionalArg)
    })
    expect(guards.length).toBe(205)
    // a negative label MATCHES in some rows (100 is `case -1`'s answer, 5 and 4 are the negative-only arms'), and the default runs in others
    expect(outcomes.has(100) && outcomes.has(5) && outcomes.has(4) && outcomes.has(0)).toBe(true)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- (TSL-E|loop:)/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(NEG_REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the answers a dropped or sign-flipped label would give (signCode(-1) = 300, signCode(1) = 100) are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await negativeFixture()
    const emitted = moduleText(mod).join("\n")
    const guard = (x: number, answer: number): string => `#guard (match (signCode (ε := Empty) (TsLean.JsNum.int (${x}))).run with | some (.ok v) => decide (v = TsLean.JsNum.int ${answer}) | _ => false)`
    for (const wrong of [guard(-1, 300), guard(1, 100), guard(-1, 0)]) {
      const bad = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(NEG_REL)}\n${wrong}\n`)
      expectRejected(bad, FALSE_GUARD, { about: wrong })
    }
    const good = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(NEG_REL)}\n${guard(-1, 100)}\n${guard(1, 300)}\n`)
    expect(good.output).not.toContain("error")
    expect(good.status).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// T-P2-33: a `try` that assigns locals declared outside it carries them (TsLean.Carry)
// ---------------------------------------------------------------------------

const TRY_DIR = "packages/translate/test/fixtures/try-state"
const TRY_REL = `${TRY_DIR}/input.ts`

const TRY_ROWS: readonly Row[] = [
  // the task's example: `let r = 0; try { r = f() } catch { r = -1 }; return r`
  { fn: "assignBoth", args: [0], node: -1 },
  { fn: "assignBoth", args: [4], node: 4 },
  // an assignment before the throw reaches the handler (`try { r = 1; g() } catch { return r }` returns 1)
  { fn: "beforeThrow", args: [0], node: 1 },
  { fn: "beforeThrow", args: [3], node: 2 },
  // the handler reads both carried locals; the body ends in an explicit throw on one path
  { fn: "inHandler", args: [1], node: 1101 },
  { fn: "inHandler", args: [7], node: 1707 },
  { fn: "inHandler", args: [3], node: 1003 },
  // `finally` sees the state the body reached; a nested carrying `try` hands it to the enclosing handler
  { fn: "inFinally", args: [0], node: 1010 },
  { fn: "inFinally", args: [3], node: 20 },
  // a `try` in a `for…of` carries the loop's locals; a rethrow after a write in the handler
  { fn: "inLoop", args: [[1, 0, 2]], node: 31 },
  { fn: "inLoop", args: [[0, 0]], node: THROWS },
  { fn: "inLoop", args: [[]], node: 0 },
  // a Lean `for` inside the `try`: its writes survive the throw
  { fn: "forOfInTry", args: [[1, 2, 0, 5]], node: -3 },
  { fn: "forOfInTry", args: [[1, 2]], node: 3 },
  // a reassigned parameter, a `return` from the body and a `break` from the handler of a `try` in a `while`
  { fn: "paramInTry", args: [5], node: 23 },
  { fn: "paramInTry", args: [2], node: 1002 },
  { fn: "paramInTry", args: [20], node: 19 },
  // a record local replaced in the body
  { fn: "fieldInTry", args: [0], node: 10 },
  { fn: "fieldInTry", args: [3], node: 37 },
  // a carried local assigned inside an `if` branch / a `switch` case / a bare block, and a fallible call AFTER that
  // compound statement in the same block: the throw carries the branch's write (review F1, mutant M7)
  { fn: "afterIf", args: [1], node: 11 },
  { fn: "afterIf", args: [2], node: 1 },
  { fn: "afterIf", args: [0], node: 0 },
  { fn: "afterSwitch", args: [1], node: 156 },
  { fn: "afterSwitch", args: [3], node: 78 },
  // the fallible call directly after the `switch` (review F7, mutant M15)
  { fn: "afterSwitchOnly", args: [1], node: 105 },
  { fn: "afterSwitchOnly", args: [3], node: 7 },
  // a non-carrying `try` (with its own `throw`) inside a carrying block (review F4, the `(ε := E)` pin)
  { fn: "innerPlain", args: [7], node: 11 },
  { fn: "innerPlain", args: [1], node: 2 },
  { fn: "innerPlain", args: [3], node: 12 },
  { fn: "innerPlain", args: [6], node: 2 },
]

/** T-P2-61: a `Loop.run` loop inside a carrying `try` that assigns a carried local (was `TSL-E505`). */
const LOOP_TRY_ROWS: readonly Row[] = [
  // a `while` that writes the carried local and throws mid-loop (the state-losing answer is 100)
  { fn: "whileInTry", args: [3], node: 106 },
  { fn: "whileInTry", args: [-1], node: 0 },
  // the labelled `for…of` with `continue outer` (review M13 of T-P2-33)
  { fn: "labelledInTry", args: [[1, 2, 0]], node: 1006 },
  { fn: "labelledInTry", args: [[1, 2]], node: 6 },
  // `do … while`, two carried locals
  { fn: "doWhileInTry", args: [3], node: 1033 },
  { fn: "doWhileInTry", args: [10], node: 355 },
  // `for (;;)` with its own initialiser; a `return` from the iteration
  { fn: "forInTry", args: [2], node: 8 },
  { fn: "forInTry", args: [9], node: 117 },
  // the update writes the carried local, then a fallible step in the same update
  { fn: "updateInTry", args: [2], node: 1020 },
  { fn: "updateInTry", args: [-1], node: 0 },
  // an explicit `throw` from an iteration
  { fn: "throwInLoop", args: [3], node: 30 },
  { fn: "throwInLoop", args: [0], node: 10 },
  // nested `while` loops
  { fn: "nestedWhileInTry", args: [3], node: 1073 },
  { fn: "nestedWhileInTry", args: [9], node: 4237 },
  // the loop in an `if` branch, in a Lean `for`, in a nested handler and `finally`, in the carrying try's own handler
  { fn: "loopInIf", args: [1], node: 106 },
  { fn: "loopInIf", args: [0], node: 0 },
  { fn: "loopInForOf", args: [[2]], node: 103 },
  { fn: "loopInForOf", args: [[]], node: 0 },
  { fn: "loopInNestedHandler", args: [0], node: 106 },
  { fn: "loopInNestedHandler", args: [1], node: 0 },
  { fn: "loopInNestedFinally", args: [0], node: 103 },
  { fn: "loopInNestedFinally", args: [5], node: 108 },
  { fn: "loopInOwnHandler", args: [0], node: 103 },
  { fn: "loopInOwnHandler", args: [1], node: 1 },
  // recursion from the loop (`partial_fixpoint` through `Loop.run` at the pair error type)
  { fn: "recLoopInTry", args: [3], node: 8 },
  { fn: "recLoopInTry", args: [0], node: 0 },
]

describe("a try that assigns enclosing locals, against fresh Node runs in the real Lean compiler (T-P2-33)", () => {
  async function tryFixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
    const { program, outcomes } = await recorded(`${TRY_DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${TRY_REL}#`) && o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === TRY_REL) as TsirModule
    const index = indexProgram([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
    return { mod, generic }
  }

  it("every carried local agrees with Node: before a throw, in the handler, in `finally`, in a loop, through a nested `try`", { timeout: 600000 }, async () => {
    const { mod, generic } = await tryFixture()
    const exports = (await import(pathToFileURL(join(REPO, TRY_REL)).href)) as Record<string, unknown>
    const guards = TRY_ROWS.map((row) => {
      const node = nodeOutcome(exports, row)
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      return guardFor(row, node, generic)
    })
    const emitted = moduleText(mod).join("\n")
    // no function is refused (TSL-E505 was the refusal of every one of them)
    expect(emitted).not.toMatch(/-- TSL-E/)
    for (const used of ["TsLean.Carry.run", "TsLean.Carry.nest", "TsLean.Carry.tag", "TsLean.tryFinallyState"]) expect(emitted).toContain(used)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(TRY_REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("T-P2-61: a `Loop.run` loop inside a carrying `try` keeps the carried locals' values at a throw from any iteration", { timeout: 600000 }, async () => {
    const { mod, generic } = await tryFixture()
    const exports = (await import(pathToFileURL(join(REPO, TRY_REL)).href)) as Record<string, unknown>
    const guards = LOOP_TRY_ROWS.map((row) => {
      const node = nodeOutcome(exports, row)
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      return guardFor(row, node, generic)
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E/)
    // the loops run at the carrying block's error type
    expect(emitted).toMatch(/TsLean\.Loop\.run \(ε := [^)]* × type_of% /)
    // the state-losing answers (the values at the loop's start, or at the iteration's start) are rejected
    const wrong = [
      guardFor({ fn: "whileInTry", args: [3], node: 100 }, 100, generic),
      guardFor({ fn: "labelledInTry", args: [[1, 2, 0]], node: 1000 }, 1000, generic),
      guardFor({ fn: "updateInTry", args: [2], node: 1010 }, 1010, generic),
    ]
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(TRY_REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    for (const bad of wrong) {
      const rejected = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(TRY_REL)}\n${bad}\n`)
      expectRejected(rejected, FALSE_GUARD, { about: bad })
    }
  })

  it("control: the answers that lose the state at the throw (beforeThrow(0) = 0, inFinally(0) = 1000, forOfInTry = 0) are rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await tryFixture()
    const emitted = moduleText(mod).join("\n")
    for (const wrong of [
      guardFor({ fn: "beforeThrow", args: [0], node: 0 }, 0, generic),
      guardFor({ fn: "inFinally", args: [0], node: 1000 }, 1000, generic),
      guardFor({ fn: "forOfInTry", args: [[1, 2, 0]], node: 0 }, 0, generic),
    ]) {
      const bad = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(TRY_REL)}\n${wrong}\n`)
      expectRejected(bad, FALSE_GUARD, { about: wrong })
    }
  })
})

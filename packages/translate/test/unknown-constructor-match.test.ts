import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { leanNum, leanStr, leanUnknown, shownUnknown } from "../../drt/test/unknown-lean.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { ENDS, endGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P0-76: a `typeof` / `Array.isArray` / `=== null` / `=== undefined` test of an `unknown` local whose branch reads
 * that local is emitted as a `match` on the carrier's constructor (`unknown-match.ts`), the read being the arm's payload;
 * every narrowing no match expresses keeps the extraction `(TsLean.Unknown.asX v).getDM failModel` (a user predicate, a
 * narrowing through `&&`, a negated test whose narrowing reaches the code after the `if`, a local the function writes).
 * The fixture (`fixtures/unknown-constructor-match/input.ts`) is pinned by its emitted text and run in Node and by
 * `#guard` in the real Lean compiler on every constructor and `other` tag. */

const DIR = "packages/translate/test/fixtures/unknown-constructor-match"
const REL = `${DIR}/input.ts`

type Result = "num" | "bool" | "nullOrNum" | "optNum" | "str"

const RESULTS: Readonly<Record<string, Result>> = {
  strLen: "num",
  numPlus: "num",
  boolNot: "bool",
  arrLen: "num",
  nullIs: "nullOrNum",
  nullFirst: "nullOrNum",
  undefIs: "optNum",
  typeofUndef: "optNum",
  ladder: "num",
  numOr: "num",
  strLenOr: "num",
  arrSelf: "bool",
  bothStr: "str",
  twice: "num",
  undefOrNone: "optNum",
  predLen: "num",
  andLen: "num",
  notStr: "num",
  written: "num",
  isStrFlag: "num",
  callNil: "optNum",
  strFlag: "num",
  elsePred: "num",
  afterIf: "num",
  condElsePred: "num",
}

/** Each function's emitted body (from its `def` line to the next `def` or `end`). */
function bodies(text: string): ReadonlyMap<string, string> {
  const out = new Map<string, string>()
  const lines = text.split("\n")
  for (const [i, line] of lines.entries()) {
    const m = /^def ([A-Za-z]+) /.exec(line)
    if (m === null) continue
    const end = lines.findIndex((l, k) => k > i && (l.startsWith("def ") || l.startsWith("end ")))
    out.set(m[1] as string, lines.slice(i, end === -1 ? undefined : end).join("\n"))
  }
  return out
}

class Point {
  readonly x: number
  constructor(x: number) {
    this.x = x
  }
}

const VALUES: readonly unknown[] = [
  null, undefined, true, false, 0, -0, 7, 0.5, Number.NaN, Number.POSITIVE_INFINITY, "", "ab", "😀", "\uD800",
  [], [1, "a", null], [null], [[1], { a: 2 }], [1, 2, 3], {}, { a: 1 }, new Date(0), new Point(1), () => 1, Symbol("s"), 5n,
]

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const ONE_ARG = ["strLen", "numPlus", "boolNot", "arrLen", "nullIs", "nullFirst", "undefIs", "typeofUndef", "ladder", "strLenOr", "arrSelf", "twice", "undefOrNone", "predLen", "notStr", "written", "isStrFlag", "strFlag", "elsePred", "afterIf", "condElsePred"]

const ROWS: readonly Row[] = [
  ...ONE_ARG.flatMap((fn) => VALUES.map((v) => ({ fn, args: [v] }))),
  ...VALUES.flatMap((v) => [{ fn: "numOr", args: [v, 9] }, { fn: "andLen", args: [v, true] }, { fn: "andLen", args: [v, false] }]),
  ...VALUES.flatMap((a) => ["x", 1, null].map((b) => ({ fn: "bothStr", args: [a, b] }))),
  ...VALUES.flatMap((v) => ["ab", "abcd"].map((t) => ({ fn: "callNil", args: [v, t] }))),
  ...["", "ab"].flatMap((a) => VALUES.map((b) => ({ fn: "bothStr", args: [a, b] }))),
]

/** A fraction is one erased `frac`: arithmetic on it fails the model. Every other function gives Node's value of it. */
const fractional = (v: unknown): boolean => typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)

function resultTerm(kind: Result, v: unknown): string {
  switch (kind) {
    case "num":
      return leanNum(v as number)
    case "bool":
      return String(v as boolean)
    case "nullOrNum":
      return v === null ? "none" : `(some ${leanNum(v as number)})`
    case "optNum":
      return v === undefined ? "none" : `(some ${leanNum(v as number)})`
    case "str":
      return leanStr(v as string)
  }
}

function argTerm(fn: string, k: number, v: unknown): string {
  if (fn === "numOr" && k === 1) return leanNum(v as number)
  if (fn === "andLen" && k === 1) return String(v as boolean)
  if (fn === "callNil" && k === 1) return leanStr(v as string)
  return leanUnknown(v)
}

type Fn = (...args: unknown[]) => unknown

async function extracted(): Promise<{ readonly mod: TsirModule; readonly codes: ReadonlyMap<string, string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const codes = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o.status]))
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, codes }
}

describe("a constructor test of an `unknown` local is a match on the carrier (T-P0-76)", () => {
  it("every guard of a local whose branch reads it is a match, the read the arm's payload", async () => {
    const { mod, codes } = await extracted()
    for (const fn of Object.keys(RESULTS)) expect(codes.get(fn), fn).toBe("extracted")
    const of = bodies(moduleText(mod).join("\n"))
    const body = (fn: string): string => of.get(fn) as string
    // Statement `if`: the `then` block in the constructor's arm, nothing in `_`.
    expect(body("strLen")).toMatch(/\n {4}match v with\n {4}\| \.str (v_kind_\d+) =>\n {6}return \(TsLean\.JsString\.length \1\)\n {4}\| _ =>\n {6}pure \(\)\n/)
    expect(body("numPlus")).toMatch(/\| \.num (v_kind_\d+) =>\n {6}let add_\d+ ← TsLean\.JsNum\.add \1 \(TsLean\.JsNum\.int 1\)/)
    expect(body("boolNot")).toMatch(/\| \.bool (v_kind_\d+) =>\n {6}return \(!\1\)/)
    expect(body("arrLen")).toMatch(/\| \.arr (v_kind_\d+) =>\n {6}return \(TsLean\.Array\.length \1\)/)
    // A unit constructor binds nothing: the read of the local at `null` / `undefined` is `()` (here converted to `none`).
    for (const fn of ["nullIs", "nullFirst"]) expect(body(fn), fn).toContain("    match v with\n    | .null =>\n      return none\n    | _ =>\n      pure ()\n")
    for (const fn of ["undefIs", "typeofUndef"]) expect(body(fn), fn).toContain("    match v with\n    | .undef =>\n      return none\n    | _ =>\n      pure ()\n")
    // An `else if` ladder: one match per rung, the next rung in the wildcard arm.
    expect(body("ladder")).toMatch(/\| \.str v_kind_\d+ =>\n[^]*\| _ =>\n {6}match v with\n {6}\| \.num v_kind_\d+ =>\n[^]*\| _ =>\n {8}match v with\n {8}\| \.arr v_kind_\d+ =>/)
    // A conditional expression: a term match with pure arms, a bound monadic match otherwise.
    expect(body("numOr")).toMatch(/return \(match v with \| \.num (v_kind_\d+) => \1 \| _ => d\)/)
    expect(body("strLenOr")).toMatch(/let cond_\d+ ← match v with\n {6}\| \.str (v_kind_\d+) => do\n {8}let add_\d+ ← TsLean\.JsNum\.add \(TsLean\.JsString\.length \1\)/)
    // A closure in the arm reads the payload; two locals nest two matches.
    expect(body("arrSelf")).toMatch(/\| \.arr (v_kind_\d+) =>\n[^]*TsLean\.Array\.length \1/)
    expect(body("bothStr")).toMatch(/match a with\n {4}\| \.str (a_kind_\d+) =>\n {6}match b with\n {6}\| \.str (b_kind_\d+) =>\n {8}return \(TsLean\.JsString\.append \1 \2\)/)
    // The same test nested in its own arm: the inner arm's payload inside, the outer arm's restored after it.
    expect(body("twice")).toMatch(/\| \.str (v_kind_\d+) =>\n {6}match v with\n {6}\| \.str (v_kind_\d+) =>\n {8}let n := \(TsLean\.JsString\.length \2\)[^]*\n {6}let add_\d+ ← TsLean\.JsNum\.add \(TsLean\.JsString\.length \1\)/)
    for (const fn of ["strLen", "numPlus", "boolNot", "arrLen", "nullIs", "nullFirst", "undefIs", "typeofUndef", "ladder", "numOr", "strLenOr", "arrSelf", "bothStr", "twice"]) {
      expect(body(fn), fn).not.toContain("getDM")
    }
  })

  it("every narrowing no match expresses keeps the extraction (`getDM`)", async () => {
    const { mod } = await extracted()
    const of = bodies(moduleText(mod).join("\n"))
    const body = (fn: string): string => of.get(fn) as string
    const extraction = /let v_kind_\d+ ← \(TsLean\.Unknown\.asStr v\)\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)/
    // A user predicate, a narrowing through `&&`, a negated test (the narrowing is after the `if`), a written local.
    for (const fn of ["predLen", "andLen", "notStr", "written"]) {
      expect(body(fn), fn).toMatch(extraction)
      expect(body(fn), fn).not.toContain("match v with")
    }
    // An operand only typed `undefined` (a call): the call is kept, the test is the carrier's `isUndef`.
    expect(body("callNil")).toMatch(/let nothing_\d+ ← [A-Za-z.]*\.nothing s\n {4}if \(TsLean\.Unknown\.isUndef v\) then/)
    expect(body("callNil")).not.toContain("match v with")
    // A branch or an arm that never reads the local narrowed: the plain test, no match and no extraction.
    expect(body("isStrFlag")).toContain("if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 \"string\")) then")
    expect(body("strFlag")).toContain("return (if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 \"string\")) then")
    for (const fn of ["isStrFlag", "strFlag"]) expect(body(fn), fn).not.toContain("match")
    // The payload is scoped to its arm: a re-narrowing in the `else` branch, after the `if` and in the conditional's
    // `else` arm is the extraction, and no payload name bound by the match is read outside its arm.
    for (const fn of ["elsePred", "afterIf", "condElsePred"]) {
      const text = body(fn)
      expect(text, fn).toMatch(/match v with\n *\| \.str v_kind_\d+ =>/)
      expect(text, fn).toMatch(extraction)
      const bound = (/\| \.str (v_kind_\d+) =>/.exec(text) as RegExpExecArray)[1] as string
      const armEnd = text.indexOf("| _ =>")
      expect(text.slice(armEnd), fn).not.toContain(bound)
    }
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const emitted = moduleText(mod)
    const guards = ROWS.map((row) => {
      const node = (exports[row.fn] as Fn)(...row.args)
      const call = `(${row.fn} (ε := Empty) ${row.args.map((a, k) => argTerm(row.fn, k, a)).join(" ")})`
      const head = `-- ${row.fn}(${row.args.map(shownUnknown).join(", ")}) — Node: ${shownUnknown(node)}`
      const fails = row.fn === "numPlus" && row.args.some(fractional)
      return `${head}\n${endGuard(call, fails ? ENDS.modelFails("nonIntegral") : ENDS.value(`v == ${resultTerm(RESULTS[row.fn] as Result, node)}`))}`
    })
    const text = `${HEADER([mod])}\n${emitted.join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "UnknownConstructorMatchProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard claiming another answer for a matched read is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    // `strLen("ab")` is 2 in Node.
    const wrong = `#guard (match (strLen (ε := Empty) (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "ab"))).run with | some (.ok v) => v == (TsLean.JsNum.int 3) | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "UnknownConstructorMatchControl" })
    expectRejected(result, FALSE_GUARD)
  })
})

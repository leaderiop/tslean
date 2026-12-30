import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { inWords } from "./support/scalar-terms.ts"
import { leanTerm, throwGuard, valueGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-50: a `&&` / `||` whose operands have different kinds (`n && !b`, `s && n`), read only for its truthiness (an
 * `if` / `while` / `do … while` / ladder test, the test of `? :`, the operand of `!`, an operand of another such
 * condition), is emitted as ToBoolean of each operand with the short circuit kept (ECMA-262 §13.13.1), where its value
 * has no single Lean carrier and the whole function was refused `TSL-E500`. A read of the value itself stays refused.
 * Each row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted
 * Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/mixed-logical-condition"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** The functions this task makes translatable: each was refused `TSL-E500` before (one per test site, plus the nested
 * operand, the short circuit and std-semver's `checkIdentifier`). */
const NEWLY_EMITTED = ["andNumNotBool", "boolAndMixed", "checkIdentifier", "condNumAndStr", "doWhileStrAndNum", "ladder", "nestedMixed", "nestedOptional", "notStrAndNum", "numAndFallible", "shortAnd", "unionAndFallible", "unionOrFallible", "whileNumAndStr"]

type Arg = number | string | boolean | undefined | readonly (string | number)[]

interface Row {
  readonly fn: string
  readonly args: readonly Arg[]
}

/** Numbers: a truthy one, `0`, `-0` and `NaN` (falsy, the Pitfall); strings: `""` (the only falsy one) and a non-empty one. */
const NUMS = [3, 0, -0, NaN]
const STRS = ["", "a"]
const BOOLS = [true, false]
const pairs = <A, B>(as: readonly A[], bs: readonly B[]): [A, B][] => as.flatMap((a) => bs.map((b): [A, B] => [a, b]))
const triples = <A, B, C>(as: readonly A[], bs: readonly B[], cs: readonly C[]): [A, B, C][] => pairs(as, bs).flatMap(([a, b]) => cs.map((c): [A, B, C] => [a, b, c]))

const ROWS: readonly Row[] = [
  ...pairs(NUMS, BOOLS).map(([n, b]) => ({ fn: "andNumNotBool", args: [n, b] })),
  ...pairs(NUMS, BOOLS).map(([n, b]) => ({ fn: "orNumBool", args: [n, b] })),
  ...pairs(STRS, NUMS).map(([s, n]) => ({ fn: "notStrAndNum", args: [s, n] })),
  ...pairs(NUMS, STRS).map(([n, s]) => ({ fn: "notNumOrStr", args: [n, s] })),
  ...pairs(NUMS, STRS).map(([n, s]) => ({ fn: "condNumAndStr", args: [n, s] })),
  ...pairs(NUMS, STRS).map(([n, s]) => ({ fn: "whileNumAndStr", args: [n, s] })),
  ...pairs(STRS, NUMS).map(([s, n]) => ({ fn: "doWhileStrAndNum", args: [s, n] })),
  ...triples([3, 0], BOOLS, STRS).map(([n, b, s]) => ({ fn: "nestedMixed", args: [n, b, s] })),
  ...triples(BOOLS, [3, 0], STRS).map(([b, n, s]) => ({ fn: "boolAndMixed", args: [b, n, s] })),
  ...triples([3, 0, 7, 10], BOOLS, STRS).map(([n, b, s]) => ({ fn: "ladder", args: [n, b, s] })),
  // The short circuit: `boom(x)` throws past 100, so each row shows whether the right operand ran.
  ...pairs(STRS, [2, 0, 1000]).map(([s, n]) => ({ fn: "shortAnd", args: [s, n] })),
  ...pairs([3, 0, NaN], [2, 0, 1000]).map(([n, m]) => ({ fn: "shortOr", args: [n, m] })),
  // Review F1: a union-typed (or number) left operand, whose truthiness is a `match`, before a fallible right operand.
  ...pairs<Arg, Arg>(["", "a", 3, 0, NaN], [2, 0, 1000]).map(([x, n]) => ({ fn: "unionAndFallible", args: [x, n] })),
  ...pairs<Arg, Arg>(["", "a", 3, 0, NaN], [2, 0, 1000]).map(([x, n]) => ({ fn: "unionOrFallible", args: [x, n] })),
  ...pairs([3, 0, NaN], [2, 0, 1000]).map(([n, m]) => ({ fn: "numAndFallible", args: [n, m] })),
  ...triples<Arg, Arg, Arg>(STRS, [3, 0], [undefined, "", "a"]).map(([s, n, o]) => ({ fn: "nestedOptional", args: [s, n, o] })),
  // std-semver `checkIdentifier`: the default (`undefined`), an empty and a non-empty array on each side.
  ...pairs<Arg, Arg>([undefined, [], [1], ["rc"]], [undefined, [], ["rc", 1]]).map(([a, b]) => ({ fn: "checkIdentifier", args: [a, b] })),
]

function guardFor(row: Row, node: { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly thrown: unknown }, generic: ReadonlySet<string>, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a, i) => leanTerm(a, fn.params[i]!.type, mod)).join(" ")}`
  const head = `-- ${row.fn}(${row.args.map(inWords).join(", ")}) — Node: ${node.ok ? inWords(node.value) : "throws"}`
  return `${head}\n${node.ok ? valueGuard(call, leanTerm(node.value, fn.result, mod)) : throwGuard(call, node.thrown, fn.throws, mod)}`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const outcomeOf = (mod: TsirModule, name: string) => translate([mod]).declarations.get(`v:${REL}#${name}`)

describe("a mixed `&&` / `||` read only for its truthiness translates (T-P6-50)", () => {
  it("every function but the value read is emitted; the value read (`const x = n && b`) stays TSL-E500", async () => {
    const mod = await fixture()
    const declarations = translate([mod]).declarations
    const refused = [...declarations].filter(([key, d]) => key.startsWith("v:") && d.status !== "emitted").map(([key]) => key.split("#")[1])
    expect(refused).toEqual(["valueRead"])
    expect(outcomeOf(mod, "valueRead")).toMatchObject({ status: "refused", code: "TSL-E500", detail: "`&&` over a `num` and a `bool` value with a `ref` result has no single Lean carrier" })
    for (const fn of NEWLY_EMITTED) expect({ fn, status: outcomeOf(mod, fn)?.status }).toEqual({ fn, status: "emitted" })
  })

  it("the condition form tests each operand at its own type, `&&` / `||` of Lean `Bool`s, no carrier of the value", async () => {
    const text = moduleText(await fixture()).join("\n")
    const body = (fn: string): string => text.slice(text.indexOf(`def ${fn} `), text.indexOf("\ndef ", text.indexOf(`def ${fn} `) + 1))
    // `if (n && !b)`: ToBoolean(n) && !b, never a `Sum_NumberOrBoolean` value.
    expect(body("andNumNotBool")).toContain("if ((match n with | TsLean.JsNum.int 0 => false | TsLean.JsNum.negZero => false | TsLean.JsNum.nan => false | _ => true) && (!b)) then")
    expect(body("notStrAndNum")).toContain("return (!((!s.units.isEmpty) && (match n with")
    // A boolean left operand that is a flow site of its `&&` is tested as the `Bool` it is, not as the union it lands at.
    expect(body("boolAndMixed")).toContain("if (b && ((match n with | TsLean.JsNum.int 0 => false | TsLean.JsNum.negZero => false | TsLean.JsNum.nan => false | _ => true) && (!s.units.isEmpty))) then")
    // A fallible right operand runs only on the path that reaches it (`boolLogic`).
    expect(body("shortAnd")).toMatch(/let and_\d+ ← if \(\(!s\.units\.isEmpty\) : Bool\) then do\n\s+let boom_\d+ ← /)
    // There the left test sits in a term-mode `if`: a `match` (a union's or a number's truthiness) is ascribed `Bool`,
    // else Lean elaborates it against `Prop` and fails `Decidable (match …)` (review F1).
    expect(body("unionAndFallible")).toMatch(/let and_\d+ ← if \(\(\(fun \(x : [\w.]*\bSum_\w+\) => match x with \| \.string v => .*\) x\) : Bool\) then do\n/)
    expect(body("numAndFallible")).toMatch(/let and_\d+ ← if \(\(match n with \| TsLean\.JsNum\.int 0 => false .* : Bool\) then do\n/)
  })

  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>
    const emitted = moduleText(mod).join("\n")
    const generic = new Set([...emitted.matchAll(/^def (\w+) \{ε : Type\}/gm)].map((m) => m[1]!))
    const guards = ROWS.map((row) => {
      let node: { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly thrown: unknown }
      try {
        node = { ok: true, value: exports[row.fn]!(...row.args) }
      } catch (thrown) {
        node = { ok: false, thrown }
      }
      return guardFor(row, node, generic, mod)
    })
    // The short circuit is observed on both sides: some rows throw in Node, some with the same `boom` argument do not.
    expect(guards.filter((g) => g.includes("Node: throws")).length).toBeGreaterThan(0)
    expect(guards.some((g) => g.startsWith('-- shortAnd("", 1000)') && !g.includes("throws"))).toBe(true)
    expect(guards.some((g) => g.startsWith("-- shortOr(3, 1000)") && !g.includes("throws"))).toBe(true)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // `checkIdentifier([1], [])` is -1 in Node.
    const wrong = guardFor({ fn: "checkIdentifier", args: [[1], []] }, { ok: true, value: 0 }, new Set(["checkIdentifier"]), mod)
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})

describe("only `&&` / `||` take the condition form (T-P6-50)", () => {
  const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
  const NUM: TsirType = { k: "num" }
  const OPT_NUM: TsirType = { k: "option", some: NUM, none: "undef" }
  const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SPAN }) as unknown as TsirExpr
  const lit = (n: number): TsirExpr => ({ k: "lit", value: n, type: NUM, span: SPAN }) as unknown as TsirExpr
  const ifReturn = (cond: TsirExpr): TsirStmt[] =>
    [{ k: "if", cond, then: [{ k: "return", value: lit(1), span: SPAN }], else: [], span: SPAN }, { k: "return", value: lit(0), span: SPAN }] as unknown as TsirStmt[]

  it("`o ?? n` in an `if` whose value has no truthiness stays TSL-E500: ToBoolean(o ?? n) is not ToBoolean(o) || ToBoolean(n) (`0 ?? 5` is falsy)", () => {
    // Hand-built TSIR: a result type whose truthiness the model does not decide (a reference to a type the program does
    // not declare; the option of both absent values was this probe until T-P6-56 gave it a carrier and a ToBoolean).
    const MISSING: TsirType = { k: "ref", decl: "t:input.ts#Missing" } as TsirType
    const OPT_MISSING: TsirType = { k: "option", some: MISSING, none: "undef" }
    const cond = { k: "logic", op: "nullish", l: v("o", OPT_MISSING), r: v("n", MISSING), type: MISSING, span: SPAN } as unknown as TsirExpr
    const { outcome } = translateOne({ stmts: ifReturn(cond) }, { params: { o: OPT_MISSING, n: MISSING }, result: NUM })
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500", detail: "the truthiness of a `ref` value is not decided by its static type" })
  })

  it("a condition that is not a logical expression keeps its refusal (`if (o)` over a value whose truthiness is not decided)", () => {
    // Hand-built TSIR: the read is recorded at a reference to a type the program does not declare, whose truthiness the
    // model does not decide (the option of both absent values was this probe until T-P6-56).
    const { outcome } = translateOne({ stmts: ifReturn(v("o", { k: "ref", decl: "t:input.ts#Missing" } as TsirType)) }, { params: { o: NUM }, result: NUM })
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500", detail: "the truthiness of a `ref` value is not decided by its static type" })
  })
})

import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { at, arrayOf, big, lambda, lit, option, outcome as runOf, undef, BOOL, NUM, VOID } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-161: `xs.find(claims)` with a type predicate, typed at the claimed variant while the row gives the receiver's
 * element. The value found is narrowed to the variant: a claim that is false of it is a model failure, never the claimed
 * variant's tag. Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on
 * the emitted Lean, in the real compiler. */

const DIR = "packages/translate/test/fixtures/narrowing-find"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly arg: unknown
  /** The claim is false of the element found: Node reads that element, the model fails. */
  readonly lied: boolean
}

const u = undefined
const A = { _tag: "A", a: "xyz" }
const B = { _tag: "B", b: 7 }
const YES = { ok: true, v: 1 }
const NO = { ok: false, e: "no" }
const rows = (fns: readonly string[], args: readonly unknown[], lied = false): Row[] => fns.flatMap((fn) => args.map((arg) => ({ fn, arg, lied })))
const lies = (fns: readonly string[], args: readonly unknown[]): Row[] => rows(fns, args, true)
const held = (lists: readonly unknown[]): unknown[] => lists.map((xs) => ({ xs }))

/** Lists whose first element the claim is true of, and lists whose first element it is false of. */
const TRUE = [[], [A], [A, B]]
const FALSE = [[B], [B, A]]

const ROWS: readonly Row[] = [
  ...rows(["data", "tagTrue", "testedTrue", "chainedTrue", "indexedTrue", "plain"], [...TRUE, ...FALSE]),
  ...rows(["kind"], [[], ["abc"], [1, "ab"], [1]]),
  ...rows(["kindClaimed"], [[], ["", "ab", 1]]),
  ...lies(["kindClaimed"], [[1, "ab"], ["", 1]]),
  ...rows(["tag", "tested", "chained", "indexed", "dataClaimed", "returned", "switched", "passed", "reassigned"], TRUE),
  ...lies(["tag", "tested", "chained", "indexed", "dataClaimed", "returned", "switched", "passed", "reassigned"], FALSE),
  ...rows(["flag"], [[], [YES, NO]]),
  ...lies(["flag"], [[NO, YES]]),
  ...rows(["chain", "chainTag", "chainIndexed"], [u, ...held(TRUE)]),
  ...lies(["chain", "chainTag", "chainIndexed"], held(FALSE)),
  ...rows(["chainTrue", "plainOf"], [u, ...held([...TRUE, ...FALSE])]),
  ...rows(["slot"], [{ ys: [] }, ...TRUE.map((xs) => ({ xs, ys: [] }))]),
  ...lies(["slot"], FALSE.map((xs) => ({ xs, ys: [] }))),
  ...rows(["slotOptions"], [u, ...[[], [u], [u, A, B]].map((ys) => ({ ys }))]),
  ...lies(["slotOptions"], [{ ys: [u, B, A] }]),
  ...rows(["options", "optionsTrue"], [[], [u], [u, A, B]]),
  ...rows(["optionsTrue", "plainOption"], [[u, B, A], [A, u, B]]),
  ...lies(["options"], [[u, B, A]]),
  ...rows(["absentClaimed"], [[], [A, B]]),
  ...rows(["literal", "literalIs"], [[], ["a", "b"], ["b", "a"]]),
]
/** The predicates and the function only other ones call. */
const HELPERS = ["claims", "claimsPresent", "isA", "name"]

interface Emitted {
  readonly mod: TsirModule
  readonly others: readonly TsirModule[]
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "lit":
      return term(v, { k: typeof v === "string" ? "str" : typeof v === "boolean" ? "bool" : "num" } as TsirType, e)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "undef":
      return "()"
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "union") {
        const tag = (v as Record<string, string | boolean>)[decl.tagField]!
        const record = { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType
        return `(.${typeof tag === "boolean" ? `«${tag}»` : tag} ${term(v, record, e)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, e)}`).join(", ")} }`
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
      if (decl?.k === "typeofUnion") return `(.${typeof v} ${term(v, { k: typeof v === "string" ? "str" : typeof v === "boolean" ? "bool" : "num" } as TsirType, e)})`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, others: program.modules.filter((m) => m !== mod), text: moduleText(mod).join("\n") }
}

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${term(row.arg, fn.params[0]!.type, e)})`
  const arm = row.lied ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${term(node, fn.result, e)}`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | ${arm} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", ["Union_S"], e.text), ...guards].join("\n") + "\n"

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("the element a find narrowed (T-P6-161)", () => {
  it("every row agrees with Node, or fails the model on a false claim, in the real Lean compiler; every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (arg: unknown) => unknown>
    expect(new Set([...ROWS.map((r) => r.fn), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // Node reads the element found, whatever the claim: the values the constant tag was wrong about.
    expect(["tag", "tested", "chained", "indexed"].map((fn) => exports[fn]!([B, A]))).toEqual(["B", false, "B", "B"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(row.arg), e))), { name: "NarrowingFindProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming the claimed variant's tag for a B is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "tag", arg: [B, A], lied: false }, "A", e)]), { name: "NarrowingFindControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("a find that narrows nothing keeps its text", { timeout: 900000 }, async () => {
    const e = await fixture()
    for (const fn of ["plain", "plainOf", "plainOption", "literal", "literalIs"]) {
      expect(defOf(e.text, fn), fn).toContain("TsLean.Array.find")
      expect(defOf(e.text, fn), fn).not.toMatch(/tsAs_|present_\d/)
    }
  })

  it("a constant whose claim is false is refused where it is, and the constants beside it elaborate with Node's values", { timeout: 900000 }, async () => {
    const e = await fixture()
    const rel = `${DIR}/constants.ts`
    const mod = e.others.find((m) => m.path === rel)!
    const node = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, unknown>
    const names = Object.keys(node)
    const declarations = translate([mod]).declarations
    const lied = names.filter((n) => n.startsWith("claimed"))
    expect(lied).toHaveLength(33)
    for (const n of names) {
      expect(declarations.get(`v:${rel}#${n}`), n).toMatchObject(lied.includes(n) ? { status: "refused", detail: expect.stringContaining("narrowed to a type it does not have") } : { status: "emitted" })
    }
    const own = { ...e, mod }
    const guards = names.filter((n) => !lied.includes(n)).map((n) => `#guard ${n} == ${term(node[n], mod.constants.find((c) => c.name === n)!.type, own)}`)
    const outcome = await lean([HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(rel, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n") + "\n", { name: "NarrowingFindConstants" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a claim the model has no narrowing to, and elements that may be null, are refused", { timeout: 900000 }, async () => {
    const e = await fixture()
    const translation = translate(e.others.filter((m) => m.path === `${DIR}/refused.ts`))
    for (const fn of ["intersection", "intersectionOf"]) {
      expect(translation.declarations.get(`v:${DIR}/refused.ts#${fn}`), fn).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("an intersection of its `A` member with a record the union does not hold") })
    }
    for (const fn of ["nulls", "boths"]) {
      expect(translation.declarations.get(`v:${DIR}/refused.ts#${fn}`), fn).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("`null` and the absent `undefined` would become one value") })
    }
  })

  it("the reference run finds an undefined element held at `unknown` or `void` and a bigint held at `bigint`, and fails one claimed another kind", () => {
    const unknown = { k: "opaque", origin: { k: "lib", name: "unknown" } } as unknown as TsirType
    const firstAt = (type: TsirType, ...items: readonly ReturnType<typeof lit>[]): string => runOf(at({ k: "libCall", model: "x", form: "Array.find", receiver: arrayOf(...items), args: [lambda(["x"], lit(true, BOOL), BOOL)] }, type))
    for (const type of [unknown, option(unknown), VOID, option(VOID)]) expect(firstAt(type, undef())).toMatch(/^undefined$/)
    const bigint = { k: "bigint" } as TsirType
    expect(firstAt(bigint, big("1"))).toBe("1n")
    for (const [type, item] of [[NUM, undef()], [VOID, lit(1)], [NUM, big("1")], [bigint, lit(1)]] as const) expect(firstAt(type, item)).toContain("narrowed to a type it does not have")
    // A `filter` typed at no list (the value of the chain is discarded) has no element type to check against.
    expect(runOf(at({ k: "libCall", model: "x", form: "Array.filter", receiver: arrayOf(lit(1)), args: [lambda(["x"], lit(true, BOOL), BOOL)] }, VOID))).toBe("[1]")
  })
})

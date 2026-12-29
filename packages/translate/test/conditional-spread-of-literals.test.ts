import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-287: an object literal that spreads one of two literals is the record, or the member of a tagged union, its place demands.
 * Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, in
 * the real compiler. The TSIR, and what stays refused, is in `packages/front/test/conditional-spread-of-literals.test.ts`. */

const DIR = "packages/translate/test/fixtures/conditional-spread-of-literals"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
const each = (names: string, ...rows: readonly Args[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, rows])
const BOTH: readonly Args[] = [[true], [false]]
const FOUR: readonly Args[] = [[true, true], [true, false], [false, true], [false, false]]
const COUNTED: readonly Args[] = [[7, true], [7, false]]

/** The arguments of every function of the fixture. */
const CASES = new Map<string, readonly Args[]>([
  ...each("returned assigned reassigned argument listed held arrow satisfied cast toOptional toWide toNil toKinds parenthesized", ...BOTH),
  ...each("noPlace noPlaceTag inferred inferredFlows inferredText tagWhole tagBoolean tagEmptyList tagSidesEmpty", ...BOTH),
  ...each("branch nested addsOne twice", ...FOUR),
  ...each("overridden tagFirst tagLast tagFixed tagOver tagUnderNil tagListed tagInferred tagInferredFlows tagRecord tagHeld tagHeldListed", ...COUNTED),
  ["mayFail", [...COUNTED, [0, true]]],
  ["orElse", [[undefined, true], [undefined, false], [{ a: 5, b: true }, false]]],
  ["overBase", [[{ a: 5, b: true }, true], [{ a: 5, b: true }, false], [{ a: 5, b: false }, true]]],
  ...each("tagNested tagTwice tagInBranch", ...FOUR.map((row) => [7, ...row])),
  ...each("tagOverVariant tagOfValues", [{ k: "a", n: 7 }, true], [{ k: "a", n: 7 }, false]),
  ["tagEmptyOverBase", [[{ n: 7 }, true], [{ n: 7 }, false]]],
  ["tagEmptyOverVariant", [[{ k: "a", n: 7, f: [1] }, true], [{ k: "a", n: 7, f: [1] }, false]]],
])

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "lit":
      return term(v, { k: typeof type.value === "boolean" ? "bool" : "str" }, e)
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((each) => each.id === type.decl)
      const fields = v as Record<string, unknown>
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "typeofUnion") return `(${e.names.ref(decl.id, decl.k)}.record ${term(v, decl.members.find((m) => m.k === "ref")!, e)})`
      if (decl?.k === "record") {
        // The model gives an absent key and one that holds `undefined` one value.
        const at = (field: (typeof decl.fields)[number]): string => (!field.optional ? term(fields[field.name], field.type, e) : fields[field.name] === undefined ? "none" : `some ${term(fields[field.name], field.type.k === "option" ? field.type.some : field.type, e)}`)
        return `({ ${decl.fields.map((field) => `${field.name} := ${at(field)}`).join(", ")} } : ${e.names.ref(decl.id, decl.k)})`
      }
      if (decl?.k === "union") {
        const variant = decl.variants.find((each) => each.tag === fields[decl.tagField])!
        return `(${ctorName(e.names, decl, variant.tag)} ${term(v, { k: "ref", decl: variant.record }, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const probe = (e: Emitted, guards: readonly string[]): string => {
  // The record that holds a union comes after it.
  const unions = e.mod.types.filter((each) => each.k === "union").map((each) => e.names.ref(each.id, each.k))
  const holder = e.mod.functions.find((each) => each.name === "tagHeld")!.result as Extract<TsirType, { readonly k: "ref" }>
  const compared = [...unions, e.names.ref(holder.decl, "record")]
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", compared, e.text), ...guards].join("\n")
}

type Outcome = { readonly value: unknown } | { readonly thrown: string }

function run(fn: (...args: Args) => unknown, args: Args): Outcome {
  try {
    return { value: fn(...args) }
  } catch (error) {
    return { thrown: (error as Error).message }
  }
}

function guardFor(name: string, args: Args, node: Outcome, e: Emitted): string {
  const fn = e.mod.functions.find((each) => each.name === name)!
  const error = e.text.includes(`def ${name} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${name}${error} ${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  const arm = "thrown" in node ? `.error (.thrown error)) => reprStr error == reprStr (TsLean.JsError.construct (TsLean.JsString.ofUtf16 "Error") (TsLean.JsString.ofUtf16 ${JSON.stringify(node.thrown)}))` : `.ok v) => v == (${term(node.value, fn.result, e)} : type_of% v)`
  return `-- ${name}(${JSON.stringify(args)}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (${arm} | _ => false)`
}

describe("an object literal that spreads one of two literals (T-P6-287)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guardFor(name, args, run(node[name]!, args), e)))
    const outcome = await lean(probe(e, guards), { name: "ConditionalSpreadOfLiterals", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the other side, another variant and another error are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [
      guardFor("returned", [true], { value: { a: 1, b: false } }, e),
      guardFor("tagLast", [7, true], { value: { k: "b", n: 7 } }, e),
      guardFor("mayFail", [0, true], { thrown: "not zero" }, e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "ConditionalSpreadOfLiteralsControl", runTimeoutMs: 600000 })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })
})

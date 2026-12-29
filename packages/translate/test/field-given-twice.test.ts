import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-283: a field that nested object literals give twice has the last value, and the value it replaces is evaluated when it
 * may fail. Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the
 * emitted Lean, in the real compiler. The TSIR of each form is in `packages/front/test/field-given-twice.test.ts`. */

const DIR = "packages/translate/test/fixtures/field-given-twice"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
const o = { a: 5, b: true }
const each = (names: string, ...rows: readonly Args[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, rows])

/** The arguments of every function of the fixture. An argument that makes a call of the literal throw is among the numbers. */
const CASES = new Map<string, readonly Args[]>([
  ...each("nested beside thrice deep computed computedLast reassigned branch inBranch joinedInBranch undef inField", [o, true], [o, false]),
  ["aroundAbsent", [[{ a: 5 }, true], [{ a: 5 }, false]]],
  ...each("around before noSpread noSpreadBeside computedPlain mergedAround spreadBetween", [7, true], [7, false]),
  ["merged", [[o, 7, true], [o, 7, false]]],
  ["otherType", [[o, "x"], [o, "y"]]],
  ["otherTypePlain", [[7, "x"], [7, "y"]]],
  ...each("otherTypeInBranches otherTypeInElse", [o, "x", true], [o, "y", true], [o, "x", false], [o, "y", false]),
  ["otherTypeKept", [[1, "x"], [2, "x"], [3, "x"], [4, "x"]]],
  ["oneBranch", [[o, true, true], [o, true, false]]],
  ...each("fails failsUndef", [o, 1], [o, 2]),
  ["failsInOrder", [1, 2, 3, 4].map((n) => [{ s: "s", a: 5 }, n])],
  ["orderKept", [[{ s: "s", a: 5 }, 1, 9], [{ s: "s", a: 5 }, 2, 9]]],
  ...each("swapped replacedBeforeCall", [1, 9], [2, 9]),
  ...each("failsBefore failsPlain dict replacedByCall dictFirstPlaces", [1], [2], [3]),
  ...each("failsInBranch failsAfterBranch", [o, 1, true], [o, 2, true], [o, 1, false]),
  ...each("tag json jsonBeside dictKept", [7]),
  ["tagOver", [[{ k: "a", n: 7 }]]],
  ["list", [[o, 7]]],
  ["dictPlaces", [[1, 1], [2, 1], [2, 2], [3, 3]]],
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
    case "map":
      return `(TsLean.JsMap.mk [${Object.entries(v as object).map(([k, x]) => `(TsLean.JsKey.str ${term(k, type.key, e)}, ${term(x, type.value, e)})`).join(", ")}])`
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "tuple":
      return `(${(v as Args).map((x, i) => term(x, type.elems[i]!, e)).join(", ")})`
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
  // A tagged union and a map are compared by a `BEq` derived here; that of a map reads the order of its keys.
  const unions = e.mod.types.filter((each) => each.k === "union").map((each) => e.names.ref(each.id, each.k))
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, "deriving instance BEq for TsLean.JsMap", derivingInstance("BEq", unions, e.text), ...guards].join("\n")
}

const codec = valueCodec(typeTable([]))

function run(f: (...args: Args) => unknown, args: Args): { readonly threw: boolean; readonly value: unknown } {
  try {
    return { threw: false, value: f(...args) }
  } catch (error) {
    return { threw: true, value: error }
  }
}

function guardFor(name: string, args: Args, node: ReturnType<typeof run>, e: Emitted): string {
  const fn = e.mod.functions.find((each) => each.name === name)!
  const error = e.text.includes(`def ${name} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${name}${error} ${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  if (node.threw) return `-- ${name}(${JSON.stringify(args)}) Node throws ${JSON.stringify(node.value)}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(JSON.stringify(toJson(codec.encodeUntyped(node.value))))} | _ => false)`
  return `-- ${name}(${JSON.stringify(args)}) Node: ${JSON.stringify(node.value)}\n#guard (match ${call}.run with | some (.ok v) => v == (${term(node.value, fn.result, e)} : type_of% v) | _ => false)`
}

describe("a field that nested object literals give twice (T-P6-283)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    const runs = [...CASES].flatMap(([name, rows]) => rows.map((args) => ({ name, args, outcome: run(node[name]!, args) })))
    // Each value that is replaced and may fail does so in a row.
    expect(new Set(runs.filter((row) => row.outcome.threw).map((row) => row.name))).toEqual(new Set("fails failsUndef failsInOrder orderKept swapped failsBefore failsPlain failsInBranch failsAfterBranch otherTypeKept dict dictPlaces dictFirstPlaces replacedByCall replacedBeforeCall".split(" ")))
    const outcome = await lean(probe(e, runs.map((row) => guardFor(row.name, row.args, row.outcome, e))), { name: "FieldGivenTwice", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the first value, the other order of the keys and the other error are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [
      guardFor("nested", [o, true], { threw: false, value: { a: 5, b: true } }, e),
      guardFor("fails", [o, 1], { threw: false, value: { a: 7, b: true } }, e),
      guardFor("dictKept", [7], { threw: false, value: { b: 2, a: 3 } }, e),
      guardFor("json", [7], { threw: false, value: '{"a":2,"b":3}' }, e),
      guardFor("orderKept", [{ s: "s", a: 5 }, 1, 9], { threw: true, value: "boom 1" }, e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "FieldGivenTwiceControl", runTimeoutMs: 600000 })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("a value that is replaced, may fail and does not fit the field is refused, located at the field", { timeout: 120000 }, async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const { declarations } = translate(program.modules)
    const refused = [...declarations.values()].filter((d) => String(d.id).includes("/refused.ts#") && d.status === "refused").map((d) => [String(d.id).split("#")[1], (d as { readonly code?: string }).code])
    expect(refused).toEqual([["otherType", "TSL-E512"], ["otherTypePlain", "TSL-E512"]])
  })
})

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
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-263: an object literal that holds an empty list is the record its place demands, with a spread as without one. Every row
 * runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, in the real
 * compiler. What stays refused is in `packages/front/test/spread-with-an-empty-array.test.ts`. */

const DIR = "packages/translate/test/fixtures/spread-with-an-empty-array"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
const f = { kids: [3, 4], n: 7 }
const t = { kids: [5], t: "x" }
const q = { r: [t], o: t, n: 2 }
const each = (names: string, ...rows: readonly Args[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, rows])

/** The arguments of every function of the fixture. */
const CASES = new Map<string, readonly Args[]>([
  ...each("own alias toWide toOptional annotated assigned argument optional optionalPlain nullable nils nilsPlain listed cast checked kinds emptyBeside", [f]),
  ...each("nestedRecord nestedArray noSpread", [q]),
  ["inTuple", [[{ p: [[1, 2], "y"], n: 2 }]]],
  ["nestedSpread", [[{ q, n: 1 }]]],
  ...each("added wideAdded tagWritten tagConstant tagUnderNil tagBoolean", [{ n: 7 }], [{ n: 0 }]),
  ["optionalKept", [[f], [{ kids: [1] }]]],
  ["optionalList", [[f], [{ n: 7 }]]],
  ...each("undefinedKept undefinedWider", [{ ...f, m: 1 }], [{ kids: [1], n: undefined, m: 1 }]),
  ["undefinedAdded", [[{ n: 7, m: 1 }], [{ n: undefined, m: 1 }], [{ m: 1 }]]],
  ["extraKey", [[{ ...f, t: "x" }]]],
  ["several", [[7, "x"]]],
  ...each("before tagPlain", [7]),
  ["replaced", [[[3, 4]], [[]]]],
  ...each("oneSide branch", [f, true], [f, false]),
  ["bothSides", [[7, true], [7, false]]],
  ["inOrder", [[[3, 4]]]],
  ["listOrNil", [[true], [false]]],
  ["viaFunction", [[f]]],
  ...each("viaPlain viaList", [7], [0]),
  ...each("viaEmpty viaNothing", []),
  ["keptMerge", [[7, "x"]]],
  ["viaBlock", [[f, true], [f, false]]],
  ["viaMerge", [[7, 4]]],
  ...each("fallback orElse", [f, undefined], [f, { kids: [1], n: 1 }]),
  ["mapped", [[[]], [[f, { kids: [], n: 1 }]]]],
  ["tagSpread", [[{ tag: "a", n: 7 }]]],
  ...each("tagOfVariant tagReplaced", [{ tag: "a", ...f }]),
  ...each("tagNarrowed tagIntoField", [{ tag: "a", ...f }], [{ tag: "b", kids: [1] }]),
  ...each("tagOfOtherUnion tagOfOtherIntoField", [{ tag: "a", ...f }], [{ tag: "c", c: "x" }]),
  ["undefinedToOptional", [[{ n: 7 }], [{ n: undefined }]]],
  ...each("nothing nothingUnderNil", []),
  ["tagOnBothSides", [[{ n: 7 }, true], [{ n: 7 }, false]]],
  ...each("table wideTable tableInRecord", [{ n: 7 }, 4]),
  ...each("tableExtraKey tableMerged tableBothSides tableMergedInRecord", [7, 4], [7, 0]),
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
  const shape = (name: string): string => e.text.match(new RegExp(`^abbrev Record_${name} := (\\S+)$`, "m"))?.[1] ?? `Record_${name}`
  // A record that holds a map, and a tagged union, is compared by a `BEq` derived here.
  const compared = [shape("Table"), shape("WideTable"), shape("Box"), ...e.mod.types.filter((each) => each.k === "union").map((each) => e.names.ref(each.id, each.k))]
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, "deriving instance BEq for TsLean.JsMap", ...compared.map((name) => `deriving instance BEq for ${name}`), ...guards].join("\n")
}

function guardFor(name: string, args: Args, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((each) => each.name === name)!
  const error = e.text.includes(`def ${name} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${name}${error} ${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  return `-- ${name}(${JSON.stringify(args)}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == (${term(node, fn.result, e)} : type_of% v) | _ => false)`
}

describe("an object literal that holds an empty list, with a spread (T-P6-263)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guardFor(name, args, node[name]!(...args), e)))
    const outcome = await lean(probe(e, guards), { name: "SpreadWithAnEmptyArray", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the list of the value spread, another variant and another copied field are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [
      guardFor("own", [f], f, e),
      guardFor("toWide", [f], { kids: [], n: undefined }, e),
      guardFor("tagReplaced", [{ tag: "a", ...f }], { tag: "a", kids: [], n: 7 }, e),
      guardFor("table", [{ n: 7 }, 4], { n: 7, m: {} }, e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "SpreadWithAnEmptyArrayControl", runTimeoutMs: 600000 })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })
})

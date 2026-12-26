import { resolve } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-226: a union written in place in a field of an alias was declared under the name of the field, so it took the place of the
 * alias, interface, enum or class of that name, or of the union at another field of that name. Only the alias that declares a
 * union names it. `packages/translate/test/field-named-union.test.ts` compares the emitted Lean with Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/field-named-union"

const bareName = (name: string): string => name.replace(/-[0-9a-f]{12}$/, "")

/** A type as text, each synthesized union spelled by its variants' fields: `p{n} | q{}`; `Opt<R, undef>`; `{R: …}` for a record
 * with a structural name. */
function shown(type: TsirType, module: TsirModule): string {
  if (type.k === "option") return `Opt<${shown(type.some, module)}, ${type.none}>`
  if (type.k === "array") return `${shown(type.elem, module)}[]`
  if (type.k !== "ref") return type.k
  const decl = module.types.find((t) => t.id === type.decl)!
  if (decl.name === bareName(decl.name)) return decl.name
  if (decl.k === "record") return `{${decl.fields.map((f) => `${f.name}${f.optional ? "?" : ""}: ${shown(f.type, module)}`).join("; ")}}`
  if (decl.k === "union") return decl.variants.map((v) => `${String(v.tag)}${shown({ k: "ref", decl: v.record }, module)}`).join(" | ")
  return bareName(decl.name)
}

let modules: ReadonlyMap<string, TsirModule>
let refused: readonly string[]

beforeAll(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  modules = new Map(program.modules.map((m) => [m.path.slice(DIR.length + 1), m]))
  refused = outcomes.filter((o) => o.status !== "extracted" && o.codes.length > 0).map((o) => `${o.decl} ${o.codes.join()}`)
}, 120000)

const parameters = (file: string): Record<string, string> =>
  Object.fromEntries(modules.get(file)!.functions.filter((f) => f.params.length === 1).map((f) => [f.name, shown(f.params[0]!.type, modules.get(file)!)]))
const declared = (file: string, name: string): TsirTypeDecl => modules.get(file)!.types.find((t) => t.name === name)!
const tags = (decl: TsirTypeDecl): readonly unknown[] => (decl.k === "union" ? decl.variants.map((v) => v.tag) : [decl.k])

describe("a union in a field of an alias has a structural name (T-P6-226)", () => {
  it("no declaration of the fixture is refused", () => {
    expect(refused).toEqual([])
  })

  it.each(["alias-first.ts", "alias-last.ts"])("beside the alias with the name of the field: %s", (file) => {
    expect(tags(declared(file, "R"))).toEqual(["x", "y"])
    expect(parameters(file)).toEqual({ r: "R", s: "{R: p{} | q{}}" })
  })

  it("while that alias is in flight, and holding it in turn", () => {
    expect(tags(declared("recursive.ts", "R"))).toEqual(["x", "y"])
    expect(parameters("recursive.ts")).toEqual({ r: "R", s: "{R: p{back: R} | q{}}" })
  })

  it("two unions at a field of one name are two declarations, and one union at two names is one", () => {
    expect(parameters("one-field-name.ts")).toEqual({ a: "{body: p{n: num} | q{}}", b: "{body: p{t: str} | q{}}", c: "{other: p{n: num} | q{}}" })
    expect(modules.get("one-field-name.ts")!.types.filter((t) => t.k === "union")).toHaveLength(2)
  })

  it("beside an interface, an enum, a class and a record alias with the name of the field", () => {
    expect(["Face", "Kind", "Counter"].map((name) => declared("declarations.ts", name).k)).toEqual(["record", "enum", "record"])
    const { face, kind, counter, plain, named } = parameters("declarations.ts")
    expect([face, kind, counter, plain]).toEqual(["Face", "Kind", "Counter", "{w: str}"])
    expect(named).toBe("{Face: p{} | q{}; Kind: p{m: num} | q{}; Counter: p{t: str} | q{}; Plain: p{b: bool} | q{}}")
  })

  it("nested, optional, beside a nil, computed and with boolean tags; an alias keeps the union it declares", () => {
    const pq = "p{} | q{}"
    expect(parameters("places.ts")).toEqual({
      nested: `{in: {R: ${pq}}}`,
      optional: `{R?: Opt<${pq}, undef>}`,
      inPlace: `{R?: Opt<${pq}, undef>}`,
      nil: `{R: Opt<${pq}, null>}`,
      computed: `{R: ${pq}}`,
      flagged: "{R: true{} | false{}}",
      declared: "{S: R; o?: Opt<R, undef>; list: R[]}",
      r: "R",
    })
  })

  it("the statement of the alias that declares a union is the only one that gives it its variants", () => {
    expect(parameters("two-aliases.ts")).toEqual({ first: "First", second: "First", third: "Opt<First, undef>" })
    expect(tags(declared("two-aliases.ts", "First"))).toEqual(["a", "b"])
  })

  it("an alias of a type literal declares one record, the one its values have", () => {
    // Before, `Optional` also declared a record whose field was the bare union.
    const records = modules.get("places.ts")!.types.filter((t) => bareName(t.name) === "RecordR")
    expect(records.map((t) => shown({ k: "ref", decl: t.id }, modules.get("places.ts")!)).sort()).toEqual(
      [`{R: p{} | q{}}`, `{R: Opt<p{} | q{}, null>}`, `{R: true{} | false{}}`, `{R?: Opt<p{} | q{}, undef>}`].sort(),
    )
  })
})

import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirProgram, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"

/** T-CHK-14: a type parameter's default fills a parameter no explicit argument and no call argument bound (the TypeScript 7 AST
 * names the property `defaultType`; the planner used to read `default`, which is never present, so every defaulted generic was
 * refused TSL-E122). One declaration per row of the task's table; `packages/translate/test/mono-defaults.test.ts` runs the
 * accepted rows through the real Lean compiler against fresh Node values. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/mono-defaults"
const INPUT = `${DIR}/input.ts`

const extract = async (tsconfig: string) => extractProgram(`${DIR}/${tsconfig}`, { repoRoot: root })
const functionsOf = (program: TsirProgram): readonly TsirFunction[] => program.modules.flatMap((m) => m.functions)
const named = (program: TsirProgram, name: string): TsirFunction | undefined => functionsOf(program).find((f) => f.name === name)
const instancesOf = (program: TsirProgram, base: string): string[] =>
  functionsOf(program)
    .map((f) => f.name)
    .filter((n) => n.startsWith(`${base}__`))
    .sort()
const e122 = (program: TsirProgram) => program.diagnostics.filter((d) => d.code === "TSL-E122").map((d) => d.message)
const refusalOf = (program: TsirProgram, name: string): string[] => e122(program).filter((m) => m.includes(`${name} is generic`))
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }

describe("type parameter defaults (T-CHK-14)", () => {
  it("the adapter reads a declared default (the AST names it `defaultType`) and nothing for a parameter without one", () => {
    const read = withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }) => {
      const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/mono-defaults/input.ts"))!
      const found = new Map<string, string | undefined>()
      input.forEachChild(function visit(node: Node) {
        if (node.kind === SyntaxKind.TypeParameter) {
          const nameNode = (node as unknown as { name: Node }).name
          const owner = adapter.parentOf(node)
          const declared = owner === undefined ? undefined : adapter.nodeText((owner as unknown as { name?: Node }).name ?? owner).split("\n")[0]
          const fallback = adapter.nodeText(owner ?? node).slice(0, 40)
          const def = adapter.typeParameterDefault(node)
          found.set(`${declared ?? fallback}.${adapter.nodeText(nameNode)}`, def === undefined ? undefined : adapter.nodeText(def))
        }
        node.forEachChild(visit)
      })
      return found
    })
    expect(read.get("f.T")).toBe("string")
    expect(read.get("m.T")).toBeUndefined()
    expect(read.get("m.U")).toBe("T")
    expect(read.get("mArr.U")).toBe("T[]")
    expect(read.get("p.T")).toBe('"a"')
    expect(read.get("bare.T")).toBeUndefined()
  })

  it("every default row is extracted, and no refusal is left for a defaulted generic", async () => {
    const { program, outcomes } = await extract("tsconfig.json")
    const refused = outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status === "refused").map((o) => o.decl.split("#")[1])
    // w (inference failure), bare (nothing to bind), sp (a spread argument) and cr (the call's context decides T) are the refusals the
    // fixture holds, and the wrappers follow them. au, au2 and tq (a union of records) are instances since T-CHK-43 (the occurrence
    // rule they guarded is pinned in mono-inference.test.ts by a callback argument the unifier binds nothing from); their wrappers
    // refuse their own parameter, a union with no tag (TSL-E103).
    expect(refused.sort()).toEqual(["bare", "cr", "crU", "leak", "sp", "useAu", "useAu2", "useBare", "useCr", "useCrU", "useLeak", "useSp", "useTq", "useW", "w"])
    expect(e122(program).filter((m) => m.includes("Generic declaration") && !/ (w|bare|cr|crU|leak|sp|class Box|Pair) is generic/.test(m))).toEqual([])
  })

  it("string default: `f()` is the instance T = string, the empty list typed List String", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "f")).toEqual(["f__num", "f__str"])
    expect(named(program, "f__str")?.result).toEqual({ k: "array", elem: STR, readonly: false })
  })

  it("number default: `g()` is T = number", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "g")).toEqual(["g__num"])
  })

  it("union default (a discriminated string-literal union): the instance is keyed by the union's declaration", async () => {
    const { program } = await extract("tsconfig.json")
    const [name] = instancesOf(program, "h")
    expect(name).toMatch(/^h__ref\(t:.*%23EnumAB\)$/)
    expect(named(program, name!)?.result).toMatchObject({ k: "array", elem: { k: "ref" } })
  })

  it("object default: the record is declared once and keys the instance; the same field at another type is another record (T-CHK-11)", async () => {
    const { program } = await extract("tsconfig.json")
    const [a] = instancesOf(program, "k")
    const [b] = instancesOf(program, "k2")
    expect(a).toMatch(/^k__ref\(t:.*%23RecordA-[0-9a-f]+\)$/)
    expect(b).toMatch(/^k2__ref\(t:.*%23RecordA-[0-9a-f]+\)$/)
    expect(a!.split("ref(")[1]).not.toBe(b!.split("ref(")[1])
    // The key percent-encodes the type id (`#` is `%23`, T-P6-28): decode it back to the declared type id.
    const ids = [a!, b!].map((n) => decodeURIComponent(n.slice(n.indexOf("ref(") + 4, -1)))
    const fieldTypes = ids.map((id) => {
      const declared = program.modules.flatMap((m) => m.types).filter((t) => t.id === id)
      expect(declared, "declared exactly once").toHaveLength(1)
      const record = declared[0]!
      return record.k === "record" ? record.fields.map((f) => f.type.k).join() : "?"
    })
    expect(fieldTypes).toEqual(["num", "str"])
  })

  it("dependent default: `U = T` is T's binding (number), not the unsubstituted T", async () => {
    const { program } = await extract("tsconfig.json")
    // `m(1)` and `m(true)`: TypeScript widens the literal (T is not the return type at top level), so `m(1)` is the instance of `m(n)` (T-CHK-43)
    expect(instancesOf(program, "m")).toEqual(["m__bool_bool", "m__num_num"])
    const instance = named(program, "m__num_num")
    expect(instance?.params.map((p) => p.type)).toEqual([NUM])
    expect(instance?.result).toEqual({ k: "tuple", elems: [NUM, { k: "array", elem: NUM, readonly: false }], readonly: false })
  })

  it("dependent default inside a larger type: `U = T[]` is the array of T's binding", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "mArr")).toEqual(["mArr__num_arr(num)"])
    const instance = named(program, "mArr__num_arr(num)")
    expect(instance?.result).toEqual({ k: "tuple", elems: [NUM, { k: "array", elem: { k: "array", elem: NUM, readonly: false }, readonly: false }], readonly: false })
  })

  it("explicit arguments: the default is unused (`f<number>()`), and an explicit prefix leaves the rest to its defaults (`pre<number>()`)", async () => {
    const { program } = await extract("tsconfig.json")
    expect(named(program, "f__num")?.result).toEqual({ k: "array", elem: NUM, readonly: false })
    expect(instancesOf(program, "pre")).toEqual(["pre__num_str"])
    expect(named(program, "pre__num_str")?.result).toEqual({ k: "tuple", elems: [NUM, { k: "array", elem: STR, readonly: false }], readonly: false })
  })

  it("inference beats the default: `d(\"x\")` binds T from the argument, so the instance is never keyed by the default (number); T is the return type at top level, so TypeScript keeps the literal", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "d")).toEqual(['d__lit("x")'])
    const inferred = named(program, "useDInferred")
    expect(JSON.stringify(inferred?.body)).toContain('d__lit(\\"x\\")')
  })

  it("inference through a structure beats the default: an array element and a record field bind T to number, a union member to its argument type, never to the string default", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "el")).toEqual(["el__num"])
    // The union member binds T to number, as TypeScript infers: the `undefined` members match and T takes what is left (T-CHK-43).
    expect(instancesOf(program, "un")).toEqual(["un__num"])
    expect(instancesOf(program, "pr")).toEqual(["pr__num"])
  })

  it("an argument that is a union of records binds T from its members (T-CHK-43), never the default", async () => {
    const { program } = await extract("tsconfig.json")
    // T-CHK-14 refused these by the occurrence rule while the unifier bound nothing from a union argument; T = number is
    // TypeScript's inference, never the string default.
    expect(instancesOf(program, "au")).toEqual(["au__num"])
    expect(instancesOf(program, "au2")).toEqual(["au2__num"])
  })

  it("TypeScript's own answer for the call decides when a default is used: the context `(): string[] => cr()` infers T = string, so the default (number) is not the instance", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "cr")).toEqual([])
    expect(refusalOf(program, "cr")).toEqual([expect.stringContaining("is not the type TypeScript gave it")])
    // the same declarations with the context agreeing with the default are instances (f, g, q)
    expect(instancesOf(program, "f")).toContain("f__str")
  })

  it("a literal argument is widened as the checker widens it: `m(1)` is the instance T = number (T-CHK-43)", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "m")).toContain("m__num_num")
    expect(instancesOf(program, "m").some((name) => name.includes("lit("))).toBe(false)
  })

  it("a boolean literal is widened like a number or string literal (the call-type check compares modulo every literal kind); a default chain binds each default under the ones before it", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "m")).toContain("m__bool_bool")
    expect(instancesOf(program, "chain")).toEqual(["chain__num_arr(num)_arr(num)"])
    expect(named(program, "chain__num_arr(num)_arr(num)")?.result).toEqual({ k: "array", elem: { k: "array", elem: NUM, readonly: false }, readonly: false })
  })

  it("a context the call's type cannot be mapped under (unknown[]) is never agreed with: no instance; a type query reaching a union of records binds T from it (T-CHK-43)", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "crU")).toEqual([])
    expect(refusalOf(program, "crU")).toEqual([expect.stringContaining("is not the type TypeScript gave it")])
    // the type-query occurrence rule itself is pinned in mono-inference.test.ts (a callback the unifier binds nothing from)
    expect(instancesOf(program, "tq")).toEqual(["tq__num"])
  })

  it("the bindings a default was mapped under do not outlive the mapping: a self-call in a generic whose call came first is still polymorphic recursion", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "leak")).toEqual([])
    expect(refusalOf(program, "leak")).toEqual([expect.stringContaining("polymorphic recursion")])
  })

  it("a property named like the type parameter is not an occurrence of it (the default is used); a spread argument may supply any parameter (no default)", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "sh")).toEqual(["sh__str"])
    expect(instancesOf(program, "sp")).toEqual([])
    expect(refusalOf(program, "sp")).toEqual([expect.stringContaining("type parameter T occurs in the type of a parameter that receives an argument")])
  })

  it("inference failure is not rescued by the default: an argument that cannot be mapped refuses the call, naming no instance", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "w")).toEqual([])
    expect(refusalOf(program, "w")).toHaveLength(1)
  })

  it("a constrained default: `p()` is T = \"a\"", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "p")).toEqual(['p__lit("a")'])
  })

  it("an arrow generic takes its default like a function", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "q")).toEqual(["q__num"])
    expect(named(program, "q__num")?.result).toEqual({ k: "array", elem: NUM, readonly: false })
  })

  it("a parameter with no candidate and no default is still refused TSL-E122, naming the parameter", async () => {
    const { program } = await extract("tsconfig.json")
    expect(instancesOf(program, "bare")).toEqual([])
    expect(refusalOf(program, "bare")).toEqual([expect.stringContaining("type parameter T has no inference candidate and no default")])
  })

  it("generic classes stay refused (v0 scope), and the refusal names the default it does not read", async () => {
    const { program } = await extract("tsconfig.json")
    const messages = e122(program)
    expect(messages.some((m) => m.includes("class Box is generic") && m.includes("T = number"))).toBe(true)
    expect(messages.some((m) => m.includes("Pair is generic") || m.includes("Duo is generic"))).toBe(false)
  })

  it("a generic interface and a generic type alias map by named instantiation, their defaults applied (T-P6-13)", async () => {
    const { program, outcomes } = await extract("tsconfig.json")
    const types = `${DIR}/types.ts`
    const fn = (name: string) => program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
    // `Pair` = `Pair<string, string>` (B = A), `Duo<number>` = `Duo<number, number>` (B = A).
    expect(fn("usePair")?.params[0]?.type).toEqual({ k: "ref", decl: `t:${types}#Pair__str_str` })
    expect(fn("useDuo")?.params[0]?.type).toEqual({ k: "ref", decl: `t:${types}#Duo__num_num` })
    for (const name of ["Pair", "Duo"]) expect(outcomes.find((o) => o.decl === `t:${types}#${name}`)?.status, name).toBe("typeOnly")
    for (const name of ["usePair", "useDuo"]) expect(outcomes.find((o) => o.decl === `v:${types}#${name}`)?.status, name).toBe("extracted")
  })

  it("programs TypeScript itself rejects (the pipeline refuses them before extraction): the planner's behaviour is recorded", async () => {
    const { program } = await extract("invalid/tsconfig.json")
    // too many explicit type arguments: never an instance
    expect(instancesOf(program, "one")).toEqual([])
    // a default naming a LATER parameter is never mapped (the parameter is named)
    expect(instancesOf(program, "later")).toEqual([])
    expect(refusalOf(program, "later")).toEqual([expect.stringContaining("the default of type parameter T")])
    // a default naming a later parameter that the call infers: still never mapped as that binding
    expect(instancesOf(program, "later2")).toEqual([])
    // a default that violates the constraint: the planner does not check constraints (TypeScript does, TS2344), but the call's own type
    // (number[] here, from the wrapper's context) is not the type under the default, so no instance either
    expect(instancesOf(program, "violating")).toEqual([])
  })
})

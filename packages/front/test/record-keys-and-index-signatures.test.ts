import { describe, expect, it } from "vitest"
import { valuePlaceKey, type DeclaredValues, type TsirFunction } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { run } from "./support/lower-panic-sweep.ts"

/** T-P6-327: an interface with a string index signature is the dictionary that the type literal of the same members is, and a call that a generic
 * makes of itself is resolved in each of its instances. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/record-keys-and-index-signatures"
type Extracted = Awaited<ReturnType<typeof extractTypeValid>> & { readonly declaredValues: DeclaredValues }
/** What the tests read of the one extraction. */
const extraction = memoInTests(async () => {
  const extracted: Extracted = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO, schemaDomains: true })
  const outcomesOf = (file: string): Record<string, string> =>
    Object.fromEntries(extracted.outcomes.filter((o) => o.decl.slice(2).startsWith(`${DIR}/${file}#`)).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), [o.status, ...o.codes].join(" ")]))
  const functionsOf = (file: string): readonly TsirFunction[] => extracted.program.modules.find((m) => m.path === `${DIR}/${file}`)!.functions
  const messages = (file: string, code: string): readonly string[] => extracted.program.diagnostics.filter((d) => d.span.file === `${DIR}/${file}` && d.code === code).map((d) => d.message.slice(d.message.indexOf(": ") + 2))
  /** The functions that `name` calls. */
  const callees = (name: string, file = "self-calls.ts"): readonly string[] => {
    const found = new Set<string>()
    JSON.stringify(functionsOf(file).find((fn) => fn.name === name)!.body, (key, value: unknown) => {
      if (key === "callee" && typeof value === "string" && value.startsWith("v:")) found.add(value.slice(value.indexOf("#") + 1))
      return value
    })
    return [...found].sort()
  }
  const instancesOf = (generic: string): readonly string[] => Object.entries(outcomesOf("self-calls.ts")).filter(([name, outcome]) => name.startsWith(`${generic}__`) && outcome === "extracted").map(([name]) => name).sort()
  return { declaredValues: extracted.declaredValues, outcomesOf, functionsOf, messages, callees, instancesOf }
})

describe("an interface with a string index signature", () => {
  it("has the outcomes and the TSIR of the type literal, form by form", async () => {
    const { outcomesOf, functionsOf } = await extraction()
    expect(outcomesOf("interface.ts")).toEqual(outcomesOf("literal.ts"))
    const text = (file: string): unknown => JSON.parse(JSON.stringify(functionsOf(file), (key, value: unknown) => (key === "span" ? undefined : value)).replaceAll(`${DIR}/${file}`, "FILE"))
    expect(text("interface.ts")).toEqual(text("literal.ts"))
    expect(Object.values(outcomesOf("interface.ts")).filter((outcome) => outcome === "extracted").length).toBe(10)
  })

  it("is one from another module too", async () => {
    const { outcomesOf, functionsOf } = await extraction()
    expect(outcomesOf("other.ts")).toMatchObject({ read: "extracted", swapped: "extracted" })
    expect(functionsOf("other.ts").find((fn) => fn.name === "read")!.params[0]!.type).toEqual({ k: "map", key: { k: "str" }, value: { k: "num" }, plain: true })
  })

  it("is refused where it is no dictionary, and so is what uses it", async () => {
    const { outcomesOf, messages } = await extraction()
    const outcomes = outcomesOf("refused.ts")
    for (const name of ["Numeric", "Mixed", "Both", "Extended"]) expect(outcomes[name], name).toBe("refused TSL-E104")
    expect(messages("refused.ts", "TSL-E104").map((m) => m.split(": ")[0])).toEqual(["numeric index signature", "index signature mixed with properties", "several index signatures", "index signature mixed with properties"])
    expect(outcomes).toMatchObject({ Symbols: "refused TSL-E102", OfRefused: "refused TSL-E102", Itself: "refused TSL-E118" })
    for (const name of ["Callable", "numeric", "mixed", "ofRefused"]) expect(outcomes[name], name).toMatch(/^refused/)
    expect(messages("refused.ts", "TSL-E102").some((m) => m.startsWith("interface OfRefused is refused because it depends on"))).toBe(true)
  })
})

describe("a generic that calls itself", () => {
  it("calls the same instance with the same type arguments", async () => {
    const { callees, instancesOf } = await extraction()
    expect(instancesOf("size")).toEqual(["size__num", `size__ref(t:${DIR}/other.ts%23Point)`, `size__ref(t:${DIR}/third.ts%23Point)`, "size__str"])
    expect(callees("size__num")).toEqual(["size__num"])
    expect(callees("size__str")).toEqual(["size__str"])
  })

  it("calls another instance with other type arguments, which is made even if nothing else calls it", async () => {
    const { callees, instancesOf } = await extraction()
    expect(instancesOf("swap")).toEqual(["swap__bool_ref(t:packages/front/test/fixtures/record-keys-and-index-signatures/other.ts%23Point)", "swap__num_str", "swap__ref(t:packages/front/test/fixtures/record-keys-and-index-signatures/other.ts%23Point)_bool", "swap__str_num"])
    expect(callees("swap__num_str")).toEqual(["swap__str_num"])
    expect(callees("swap__str_num")).toEqual(["swap__num_str"])
    expect(callees("settle__num_str")).toEqual(["settle__str_str"])
    expect(callees("settle__str_str")).toEqual(["settle__str_str"])
  })

  it("calls one of two instances with the same body, for records of two modules with the same members", async () => {
    const { outcomesOf, callees } = await extraction()
    expect([outcomesOf("other.ts").sized, outcomesOf("third.ts").sized]).toEqual(["extracted", "extracted"])
    for (const module of ["other", "third"]) expect(callees(`size__ref(t:${DIR}/${module}.ts%23Point)`)).toEqual([`size__ref(t:${DIR}/other.ts%23Point)`])
  })

  it("takes a default from the arguments of the call, not of the function around it", async () => {
    const { instancesOf } = await extraction()
    expect(instancesOf("turned")).toEqual(["turned__num_str_num", "turned__str_num_str"])
  })

  it("says of no argument that it is 1 or 2 where another call passes any number", async () => {
    const { callees, declaredValues } = await extraction()
    const place = (instance: string, parameter: number): string => valuePlaceKey({ owner: `v:${DIR}/self-calls.ts#${instance}`, path: [parameter] })
    expect(callees("numbers__num_str")).toEqual(["numbers__str_num"])
    expect(declaredValues.get(place("numbers__str_num", 1))).toBeUndefined()
    expect(declaredValues.get(place("anyNumber", 1))).toEqual({ k: "values", values: [1, 2] })
  })

  it("is one in a function inside the generic too", async () => {
    const { callees } = await extraction()
    expect(callees("walked__num")).toEqual(["walked__num"])
  })

  it("can have as many instances as the limit", async () => {
    const { outcomesOf, instancesOf } = await extraction()
    expect(instancesOf("sixteen").length).toBe(16)
    expect(outcomesOf("self-calls.ts").all).toBe("extracted")
  })

  it("is resolved as before where the call names no type parameter", async () => {
    const { callees, instancesOf } = await extraction()
    expect(instancesOf("kept")).toEqual(["kept__num", "kept__str"])
    expect(callees("kept__num")).toEqual(["kept__str"])
  })

  it("is refused where the type arguments have no end, or too many instances", async () => {
    const { outcomesOf, messages, instancesOf } = await extraction()
    const said = messages("self-calls.ts", "TSL-E122")
    for (const [name, caller] of [["deeper", "deep"], ["wider", "wide"], ["orders", "ordered"]] as const) {
      expect(said.filter((m) => m.startsWith(`${name} is generic: polymorphic recursion: its calls of itself lead to more than 16 different tuples of type arguments, the last by the call at line `))).toHaveLength(1)
      expect(outcomesOf("self-calls.ts")).toMatchObject({ [name]: "refused TSL-E122", [caller]: "refused TSL-E217" })
      expect(instancesOf(name)).toEqual([])
    }
  })

  it("is refused where nothing else calls it, and where another generic is between", async () => {
    const { outcomesOf, messages } = await extraction()
    expect(messages("self-calls.ts", "TSL-E122")).toContain("onlyItself is generic — no monomorphic call site resolved a type-argument tuple (only its own body calls it)")
    expect(outcomesOf("self-calls.ts")).toMatchObject({ pong: "refused TSL-E122", pings: "refused TSL-E217" })
  })

  it("keeps a conditional type of its signature to calls whose type arguments are the same", async () => {
    const { outcomesOf, instancesOf } = await extraction()
    expect(instancesOf("same")).toEqual(["same__num_str"])
    // Two records with one name in the module of the generic: the conditional type could tell them apart.
    expect([outcomesOf("other.ts").sameHere, outcomesOf("third.ts").sameHere]).toEqual(["refused TSL-E217", "refused TSL-E217"])
    expect(outcomesOf("self-calls.ts")).toMatchObject({ sameKind: "extracted", "other__num_str": "refused TSL-E122", "other__str_num": "refused TSL-E122", otherKind: "refused TSL-E217" })
  })

  it("is refused where an instance that only it calls has the name of a declaration", async () => {
    const { outcomesOf } = await extraction()
    expect(outcomesOf("self-calls.ts")).toMatchObject({ clash: "refused TSL-E122", clashes: "refused TSL-E217" })
  })
})

describe("instances whose type arguments are the same in the module of the generic", () => {
  const TWO = `${DIR}/two-modules`

  it("get what each of them passes: the first of the two gets any number from the second", async () => {
    const { declaredValues, program }: Extracted = await extractTypeValid(`${TWO}/tsconfig.json`, { repoRoot: REPO, schemaDomains: true })
    const instances = program.modules.find((module) => module.path === `${TWO}/generics.ts`)!.functions.filter(({ name }) => name.startsWith("few__"))
    const first = instances.find(({ name }) => name.includes("first.ts"))!
    const called = instances.map(({ body }) => JSON.stringify(body)).filter((body) => body.includes(JSON.stringify(first.id)))
    expect([instances.length, called.length]).toEqual([2, 2])
    expect(declaredValues.get(valuePlaceKey({ owner: `v:${TWO}/first.ts#one`, path: [1] }))).toEqual({ k: "values", values: [1, 2] })
    expect(declaredValues.get(valuePlaceKey({ owner: first.id, path: [1] }))).toBeUndefined()
  }, 120_000)

  it("are refused both where a conditional type could tell them apart, also when the checker loses an answer about the call of one", async () => {
    const target = { fixture: "record-keys-and-index-signatures/two-modules" }
    const kept = ({ outcomes }: Awaited<ReturnType<typeof run>>): readonly (string | undefined)[] => ["first", "second"].map((file) => outcomes[`v:${TWO}/${file}.ts#kept`])
    const base = await run(target, undefined, true)
    expect(kept(base)).toEqual(["refused:TSL-E217", "refused:TSL-E217"])
    const asked = base.keys.flatMap((key, at) => (key.startsWith("resolvedSignature @ src/mono.ts:") ? [at] : []))
    expect(asked.length).toBeGreaterThan(4)
    const both: number[] = []
    for (const at of asked) if (kept(await run(target, at)).every((outcome) => outcome === "extracted:")) both.push(at)
    expect(both).toEqual([])
  }, 300_000)
})

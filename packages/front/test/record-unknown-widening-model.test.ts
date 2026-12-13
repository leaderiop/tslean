import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P2-25: a checker-typed `Record<string, V>` (an interface field, a parameter, a result; `Readonly<…>` of one) maps to
 * the same TSIR `map` its alias declaration maps to from syntax, for every mappable `V`; it was the unresolved-mapped-type
 * refusal TSL-E106, because the instantiated mapped type carries no property (its one string index signature does).
 * Over `unknown` (`Readonly<Record<string, unknown>>`, the open bag of `fixtures/apps/record-unknown-widening.ts`) the
 * map holds the carrier `TsLean.Unknown` (H-14), and the `unknown` model judges it: a record field that stores it, and a
 * binding that passes it through, are TSL-E101 (only an inspected `unknown` is admitted, T-P0-45; passthrough is
 * T-P0-46's slice). Tested at `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/record-unknown-widening-model/tsconfig.json"
const FILE = "record-unknown-widening-model/input.ts"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`${FILE}#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function typeDecl(result: ExtractResult, name: string): TsirTypeDecl {
  const found = result.program.modules.flatMap((m) => m.types).find((t) => t.name === name)
  if (found === undefined) throw new Error(`no type ${name}`)
  return found
}

function signature(result: ExtractResult, name: string): { readonly params: readonly TsirType[]; readonly result: TsirType | null } {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return { params: found.params.map((p) => p.type), result: found.result }
}

/** The 1-based line of the fixture's `export … <name>` declaration. */
function lineOf(name: string): number {
  const lines = readFileSync(`${repositoryRoot()}/packages/front/test/fixtures/${FILE}`, "utf8").split("\n")
  const index = lines.findIndex((l) => new RegExp(`^export (?:interface|type|const) ${name}\\b`).test(l))
  if (index < 0) throw new Error(`no declaration ${name} in the fixture`)
  return index + 1
}

/** The messages of the error diagnostics on the line of the fixture's declaration `name`. */
function messagesAt(result: ExtractResult, name: string): string[] {
  const line = lineOf(name)
  return result.program.diagnostics.filter((d) => d.category === "error" && d.span.file.endsWith(FILE) && d.span.line === line).map((d) => `${d.code} ${d.message}`)
}

const strMap = (value: TsirType): TsirType => ({ k: "map", key: { k: "str" }, value })

describe("a checker-typed Record<string, V> maps to a TSIR map (T-P2-25)", () => {
  it("maps every field of Bags, plain and Readonly, to the map its alias declaration maps to", async () => {
    const result = await extracted()
    const bags = typeDecl(result, "Bags")
    expect(bags.k).toBe("record")
    const point = (typeDecl(result, "Point") as { readonly id: string }).id
    const fields = Object.fromEntries((bags as Extract<TsirTypeDecl, { k: "record" }>).fields.map((f) => [f.name, f.type]))
    expect(fields).toEqual({
      counts: strMap({ k: "num" }),
      names: strMap({ k: "str" }),
      flags: strMap({ k: "bool" }),
      lists: strMap({ k: "array", elem: { k: "num" }, readonly: true }),
      points: strMap({ k: "ref", decl: point }),
      nested: strMap(strMap({ k: "bool" })),
      // The alias field: the syntax path, the same map.
      lookup: strMap({ k: "num" }),
    })
    expect(outcomeOf(result, "Bags")).toEqual({ status: "typeOnly", codes: [] })
  })

  it("maps a Record parameter and a Record result", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "namesOf")).toEqual({ status: "extracted", codes: [] })
    expect(signature(result, "namesOf").result).toEqual(strMap({ k: "str" }))
    expect(outcomeOf(result, "sameLookup")).toEqual({ status: "extracted", codes: [] })
    expect(signature(result, "sameLookup")).toEqual({ params: [strMap({ k: "num" })], result: strMap({ k: "num" }) })
  })

  it("refuses a numeric index signature TSL-E104 and a key-less mapped type TSL-E106", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "ByIndex")).toEqual({ status: "refused", codes: ["TSL-E104"] })
    expect(messagesAt(result, "ByIndex")).toEqual(["TSL-E104 interface ByIndex is refused, field byIndex: Index signatures are outside `Record<string, V>`: numeric index signature"])
    expect(outcomeOf(result, "NoKeys")).toEqual({ status: "refused", codes: ["TSL-E106"] })
    expect(messagesAt(result, "NoKeys")).toEqual(["TSL-E106 interface NoKeys is refused, field none: This mapped type does not resolve to a supported shape: unresolved mapped type"])
  })
})

describe("the open bag Readonly<Record<string, unknown>> is the unknown model's passthrough (T-P2-25)", () => {
  it("maps the alias Resource to a map of the carrier, a type-only declaration", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "Resource")).toEqual({ status: "typeOnly", codes: [] })
  })

  it("refuses the record that stores the bag TSL-E101, naming the field", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "Stamped")).toEqual({ status: "refused", codes: ["TSL-E101"] })
    const [message] = messagesAt(result, "Stamped")
    expect(message).toContain("TSL-E101 interface Stamped is refused, field attributes")
    expect(message).toContain("a record that stores an `unknown` value passes it through")
    expect(message).not.toContain("mapped type")
  })

  it("refuses stamp, which builds that record, and resourceIdentity, which passes the bag through, TSL-E101", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "stamp")).toEqual({ status: "refused", codes: ["TSL-E101"] })
    expect(messagesAt(result, "stamp").join("\n")).toContain("`unknown` in field `attributes`")
    expect(outcomeOf(result, "resourceIdentity")).toEqual({ status: "refused", codes: ["TSL-E101"] })
    expect(messagesAt(result, "resourceIdentity")).toEqual(["TSL-E101 A value typed `unknown` is used other than by an inspection: the parameter `self` holds an `unknown` value inside a map type"])
  })

  it("never reports the unresolved-mapped-type refusal for an open bag", async () => {
    const result = await extracted()
    const e106 = result.program.diagnostics.filter((d) => d.code === "TSL-E106" && d.span.file.endsWith(FILE))
    expect(e106.map((d) => d.span.line)).toEqual([lineOf("NoKeys")])
  })
})

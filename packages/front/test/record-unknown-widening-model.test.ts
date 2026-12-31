import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P2-25: a checker-typed `Record<string, V>` (an interface field, a parameter, a result; `Readonly<…>` of one) maps to
 * the same TSIR `map` its alias declaration maps to from syntax, for every mappable `V`; it was the unresolved-mapped-type
 * refusal TSL-E106, because the instantiated mapped type carries no property (its one string index signature does).
 * Over `unknown` (`Readonly<Record<string, unknown>>`, the open bag of `fixtures/apps/record-unknown-widening.ts`) the
 * map holds the carrier `TsLean.Unknown` (H-14), and the `unknown` model judges it: a record field that stores it, and a
 * binding that passes it through, are its passthrough (T-P0-46; they were TSL-E101 until then), while a read of the bag
 * stays TSL-E101 (only an inspected `unknown` is admitted, T-P0-45). Tested at `extractProgram`. */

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

/** A `Record<string, V>` is a string-keyed plain object: its map carries the plain marker (T-P2-158). */
const strMap = (value: TsirType): TsirType => ({ k: "map", key: { k: "str" }, value, plain: true })

describe("a checker-typed Record<string, V> maps to a TSIR map (T-P2-25)", () => {
  it("maps every field of Bags, plain and Readonly, to the map its alias declaration maps to", async () => {
    const result = await extracted()
    const bags = typeDecl(result, "Bags")
    expect(bags.k).toBe("record")
    const point = typeDecl(result, "Point").id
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
    expect(messagesAt(result, "ByIndex")).toEqual(["TSL-E104 interface ByIndex is refused, field byIndex: Index signatures are outside `Record<string, V>`: numeric index signature: the keys of a dictionary are strings here, so write an array, a `Map<number, V>` or a `Record<string, V>`"])
    expect(outcomeOf(result, "NoKeys")).toEqual({ status: "refused", codes: ["TSL-E106"] })
    expect(messagesAt(result, "NoKeys")).toEqual(["TSL-E106 interface NoKeys is refused, field none: This mapped type does not resolve to a supported shape: unresolved mapped type"])
  })
})

describe("the open bag Readonly<Record<string, unknown>> is the unknown model's passthrough (T-P2-25, T-P0-46)", () => {
  it("maps the alias Resource to a map of the carrier, a type-only declaration", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "Resource")).toEqual({ status: "typeOnly", codes: [] })
  })

  it("maps the record that stores the bag, its field the map of the carrier (T-P0-46; was TSL-E101)", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "Stamped")).toEqual({ status: "typeOnly", codes: [] })
    expect(messagesAt(result, "Stamped")).toEqual([])
    const stamped = typeDecl(result, "Stamped") as Extract<TsirTypeDecl, { k: "record" }>
    expect(stamped.fields.find((f) => f.name === "attributes")?.type).toEqual(strMap(UNKNOWN_TYPE))
  })

  it("extracts stamp, which builds that record, and resourceIdentity, which passes the bag through (T-P0-46; were TSL-E101)", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "stamp")).toEqual({ status: "extracted", codes: [] })
    expect(signature(result, "stamp").params[1]).toEqual(strMap(UNKNOWN_TYPE))
    expect(outcomeOf(result, "resourceIdentity")).toEqual({ status: "extracted", codes: [] })
    expect(signature(result, "resourceIdentity")).toEqual({ params: [strMap(UNKNOWN_TYPE)], result: strMap(UNKNOWN_TYPE) })
    expect(messagesAt(result, "stamp")).toEqual([])
    expect(messagesAt(result, "resourceIdentity")).toEqual([])
  })

  it("never reports the unresolved-mapped-type refusal for an open bag", async () => {
    const result = await extracted()
    const e106 = result.program.diagnostics.filter((d) => d.code === "TSL-E106" && d.span.file.endsWith(FILE))
    expect(e106.map((d) => d.span.line)).toEqual([lineOf("NoKeys")])
  })
})

/** The index-signature branch reads the key type, not only "numeric or not": the adapter reports `symbol`, a template
 * literal and a string mapping as a non-numeric key alike, and the relaxed TSL-E106 guard lets a checker-typed
 * `Record<K, V>` of any such `K` reach that branch. The key maps exactly as the alias spelling's key does (review F1). */
describe("an index key that is not string maps as its alias spelling maps it (T-P2-25 F1)", () => {
  const SYMBOL = "TSL-E102 A symbol-typed value is outside the verified subset: `symbol`"
  const MAPPING = "TSL-E110 String-mapped types are outside the verified subset: string-mapped type"

  it("refuses the alias declarations of a symbol and a string-mapping key, as before", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "SymbolLookup")).toEqual({ status: "refused", codes: ["TSL-E102"] })
    expect(outcomeOf(result, "UpperLookup")).toEqual({ status: "refused", codes: ["TSL-E110"] })
  })

  it("refuses a symbol-keyed Record field TSL-E102, plain and Readonly, and a string-mapping one TSL-E110", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "SymbolKeyed")).toEqual({ status: "refused", codes: ["TSL-E102"] })
    expect(messagesAt(result, "SymbolKeyed")).toEqual([`TSL-E102 interface SymbolKeyed is refused, field bySymbol: ${SYMBOL.slice(9)}`])
    expect(outcomeOf(result, "ReadonlySymbolKeyed")).toEqual({ status: "refused", codes: ["TSL-E102"] })
    expect(outcomeOf(result, "UpperKeyed")).toEqual({ status: "refused", codes: ["TSL-E110"] })
    expect(messagesAt(result, "UpperKeyed")).toEqual([`TSL-E110 interface UpperKeyed is refused, field byUpper: ${MAPPING.slice(9)}`])
  })

  it("refuses a symbol-keyed and a string-mapping Record parameter and result, and a parameter typed by the refused alias", async () => {
    const result = await extracted()
    for (const name of ["symbolIn", "symbolOut", "symbolAliasIn"]) {
      expect(outcomeOf(result, name), name).toEqual({ status: "refused", codes: ["TSL-E102"] })
      expect(messagesAt(result, name), name).toEqual([SYMBOL])
    }
    for (const name of ["upperIn", "upperOut"]) {
      expect(outcomeOf(result, name), name).toEqual({ status: "refused", codes: ["TSL-E110"] })
      expect(messagesAt(result, name), name).toEqual([MAPPING])
    }
  })

  it("refuses a literal symbol index signature TSL-E102, in a field and a parameter (F1b, the same branch)", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "SymbolIndexed")).toEqual({ status: "refused", codes: ["TSL-E102"] })
    expect(outcomeOf(result, "symbolIndexIn")).toEqual({ status: "refused", codes: ["TSL-E102"] })
    expect(messagesAt(result, "symbolIndexIn")).toEqual([SYMBOL])
  })

  it("maps a template literal key to str, as the alias declaration and a template literal value do (T-P0-74)", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "PatternLookup")).toEqual({ status: "typeOnly", codes: [] })
    expect(outcomeOf(result, "PatternKeyed")).toEqual({ status: "typeOnly", codes: [] })
    const fields = (typeDecl(result, "PatternKeyed") as Extract<TsirTypeDecl, { k: "record" }>).fields.map((f) => f.type)
    expect(fields).toEqual([strMap({ k: "num" }), strMap({ k: "num" }), strMap({ k: "num" })])
    expect(outcomeOf(result, "samePattern")).toEqual({ status: "extracted", codes: [] })
    expect(signature(result, "samePattern")).toEqual({ params: [strMap({ k: "num" })], result: strMap({ k: "num" }) })
  })
})

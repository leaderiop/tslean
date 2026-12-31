import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { Context, Data, Effect, Exit, Option, Result } from "effect"
import type { TsirExpr, TsirProgram, TsirStmt, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { decodeTsirProgram } from "@ts-lean/tsir"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { extractProgram } from "../src/lower/module.ts"
import { bindLocal } from "../src/lower/context.ts"
import { makeLowerContext } from "../src/lower/lowerers.ts"
import { lowerExpr } from "../src/lower/expr.ts"
import { collectTypeDecls, createTypeMapContext, registerDeclaration, type TypeMapContext } from "../src/types.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"
import { mapEffectType, NEVER, serviceTable } from "../src/adapters/effect-types.ts"
import { embedsError, embedsRequirements } from "../src/adapters/effect.ts"
import { boundedToolchain, resolveLake } from "../../cli/src/lean/start.ts"
import type { LeanRun } from "../../cli/src/lean/start.ts"
import { extractCached } from "./support/extract-cache.ts"
import { FALSE_GUARD, expectRejected } from "../../translate/test/support/rejected.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLeanCorpus.Apps.TaggedDataUnion")

/** T-P5-02 — the Effect adapter, front-end half (EL-COMP-011, ADR-EL-016).
 *
 * Every admitted form lowers to the TSIR encoding of EL-COMP-011 §10, every
 * other Effect form is a located adapter refusal (TSL-E401…E405). Since
 * T-P5-03b no Effect computation is withheld (the TSL-E400 gate is gone: the
 * translator emits it or refuses it, `packages/translate/src/effect.ts`); the
 * TEST-ONLY `keepEffectComputations` extraction option has no effect left
 * (T-BLT-22 retires it), so both extractions below are the same program.
 * The semantic claims the encoding relies on are re-run against the pinned
 * runtime (`effect@4.0.0-rc.117`), and the data classes that DO reach Lean are
 * checked Node-against-Lean. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/effect-adapter/tsconfig.json"
const DIR = "packages/front/test/fixtures/effect-adapter"

type Extraction = Awaited<ReturnType<typeof extractProgram>>

let kept: Promise<Extraction> | undefined
const keptFixture = (): Promise<Extraction> => (kept ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot(), keepEffectComputations: true }))
let withheld: Promise<Extraction> | undefined
const defaultFixture = (): Promise<Extraction> => (withheld ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

const outcomeOf = (x: Extraction, file: string, name: string) => x.outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}` || o.decl === `t:${DIR}/${file}#${name}`)
const functionOf = (x: Extraction, file: string, name: string) =>
  x.program.modules.find((m) => m.path === `${DIR}/${file}`)?.functions.find((f) => f.name === name)
const typesOf = (x: Extraction, file: string): readonly TsirTypeDecl[] => x.program.modules.find((m) => m.path === `${DIR}/${file}`)?.types ?? []
/** The id of the services record whose synthesized base name is `base`: the base, `-`, then 12 hex digits of the structural digest. */
const servicesId = (x: Extraction, base: string): TypeId => {
  const found = typesOf(x, "services.ts").filter((d) => new RegExp(`#${base}-[0-9a-f]{12}$`).test(d.id))
  expect(found.map((d) => d.id)).toHaveLength(1)
  return found[0]!.id
}
const messageAt = (x: Extraction, file: string, code: string, line: number): string | undefined =>
  x.program.diagnostics.find((d) => d.code === code && d.span.file === `${DIR}/${file}` && d.span.line === line)?.message

/** Every node of a lowered body, depth-first. */
function nodes(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (value === null || typeof value !== "object") return out
  if (Array.isArray(value)) {
    for (const item of value) nodes(item, out)
    return out
  }
  out.push(value as Record<string, unknown>)
  for (const child of Object.values(value)) nodes(child, out)
  return out
}
const libCalls = (value: unknown, model: string) => nodes(value).filter((n) => n["k"] === "libCall" && n["model"] === model) as unknown as (TsirExpr & { k: "libCall" })[]
const effectType = (a: TsirType, e: TsirType, r: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [a, e, r] })
/** `AppError` (declared in data.ts) seen from rows.ts: a union imported from
 * another module maps as a union of that module (the type mapper's rule for
 * every cross-module union), `NotFound | Invalid` by their tags. */
// An unnamed union is keyed by its structural identity (T-CHK-11): its name ends in the digest of its tag field and variant records.
const APP_ERROR = { k: "ref", decl: expect.stringMatching(new RegExp(`^t:${DIR.replaceAll(/[.\/]/g, "\\$&")}/rows\\.ts#UnionInvalidNotFound-[0-9a-f]{12}$`)) } as unknown as TsirType

describe("T-P5-02 admitted rows lower to the EL-COMP-011 §10 encoding", () => {
  it("extracts every row and the service forms, and the TSIR decodes", async () => {
    const x = await keptFixture()
    expect(() => decodeTsirProgram(x.program as TsirProgram)).not.toThrow()
    for (const name of ["succeedRow", "failRow", "syncRow", "mapRow", "flatMapRow", "catchTagRow", "catchRow", "orElseRow", "resultRow", "optionRow", "genRow", "bump"]) {
      expect(outcomeOf(x, "rows.ts", name), name).toMatchObject({ status: "extracted", codes: [] })
    }
    for (const name of ["Store.get", "readClock", "readStore", "clockLabel", "storeViaUse", "both"]) {
      expect(outcomeOf(x, "services.ts", name), name).toMatchObject({ status: "extracted", codes: [] })
    }
    for (const name of ["Clock", "ClockTag", "StoreShape", "Store"]) {
      expect(outcomeOf(x, "services.ts", name)?.status, name).toBe("typeOnly")
    }
  })

  it("types an Effect as lib Effect [A, E, R] with never as lib:ts/never#type", async () => {
    const x = await keptFixture()
    expect(functionOf(x, "rows.ts", "succeedRow")?.result).toEqual(effectType({ k: "num" }, NEVER, NEVER))
    const fail = functionOf(x, "rows.ts", "failRow")!
    expect(fail.result).toEqual(effectType({ k: "num" }, APP_ERROR, NEVER))
    const [call] = libCalls(fail.body, "pkg:effect/Effect#fail")
    expect(call?.args.map((a) => a.k)).toEqual(["var"])
    expect(call?.type).toEqual(effectType(NEVER, APP_ERROR, NEVER))
  })

  it("lowers each §4 row data-first, keeping the arguments in JavaScript order", async () => {
    const x = await keptFixture()
    const row = (fn: string, model: string) => libCalls(functionOf(x, "rows.ts", fn)?.body, model)[0]!
    expect(row("syncRow", "pkg:effect/Effect#sync").args[0]).toMatchObject({ k: "lambda", params: [] })
    expect(row("mapRow", "pkg:effect/Effect#map").args.map((a) => a.k)).toEqual(["var", "lambda"])
    expect(row("flatMapRow", "pkg:effect/Effect#flatMap").args.map((a) => a.k)).toEqual(["var", "lambda"])
    const catchTag = row("catchTagRow", "pkg:effect/Effect#catchTag")
    expect(catchTag.args.map((a) => a.k)).toEqual(["var", "lit", "lambda"])
    expect(catchTag.args[1]).toMatchObject({ value: "NotFound" })
    expect(row("catchRow", "pkg:effect/Effect#catch").args.map((a) => a.k)).toEqual(["var", "lambda"])
    // The orElse row: `Effect.catch(fst, () => snd)` (EL-COMP-011 §4).
    expect(row("orElseRow", "pkg:effect/Effect#catch").args[1]).toMatchObject({ k: "lambda", params: [] })
    const result = row("resultRow", "pkg:effect/Effect#result")
    expect(result.type).toEqual(effectType({ k: "lib", model: "pkg:effect/Result#Result", args: [{ k: "num" }, APP_ERROR] }, NEVER, NEVER))
    const option = row("optionRow", "pkg:effect/Effect#option")
    expect(option.type).toEqual(effectType({ k: "lib", model: "pkg:effect/Option#Option", args: [{ k: "num" }] }, NEVER, NEVER))
  })

  it("lowers Effect.gen to its libCall around a genBlock lambda, and yield* to yieldStar typed by the success channel", async () => {
    const x = await keptFixture()
    const gen = functionOf(x, "rows.ts", "genRow")!
    const [call] = libCalls(gen.body, "pkg:effect/Effect#gen")
    expect(call?.type).toEqual(effectType({ k: "num" }, APP_ERROR, NEVER))
    const lambda = call?.args[0] as TsirExpr & { k: "lambda" }
    expect(lambda.params).toEqual([])
    expect(new Set(lambda.captures)).toEqual(new Set(["l:ea", "l:onNegative"]))
    expect(lambda.type).toEqual({ k: "fn", params: [], result: call?.type, throws: null })
    const block = (lambda.body as readonly TsirStmt[])[0] as TsirStmt & { k: "genBlock" }
    expect(block).toMatchObject({ k: "genBlock", lib: "pkg:effect/Effect#gen" })
    const yields = nodes(block.body).filter((n) => n["k"] === "yieldStar") as unknown as (TsirExpr & { k: "yieldStar" })[]
    expect(yields).toHaveLength(2)
    expect(yields[0]!.type).toEqual({ k: "num" })
    // `return yield* Effect.fail(e)`: the bound value is `never`.
    expect(yields[1]!.type).toEqual(NEVER)
  })

  it("encodes Effect.all over a tuple with the tuple of the members' successes", async () => {
    const registry = await libraryRegistry
    const root = repositoryRoot()
    await withProject({ repoRoot: root, tsconfig: TSCONFIG }, (project) => {
      const sf = project.sourceFiles.find((f) => f.fileName.endsWith("/effect-adapter/rows.ts"))!
      const types = createTypeMapContext({ adapter: project.adapter, sourceFile: sf, sourceFiles: project.sourceFiles, repoRoot: root })
      collectTypeDecls(types, [sf])
      const ctx = makeLowerContext({ adapter: project.adapter, program: project.program, sf, sourceFiles: project.sourceFiles, repoRoot: root, declIds: new Set(), diagnostics: [], assumptions: [], registry, types, keepEffectComputations: true })
      let all: Node | undefined
      sf.forEachChild(function visit(node: Node) {
        if (all === undefined && node.kind === SyntaxKind.CallExpression && node.getText() === "Effect.all([a, b])") all = node
        node.forEachChild(visit)
      })
      // `a` and `b` are locals of the enclosing function: bound by the symbol
      // the references carry (the function lowering binds them the same way).
      all!.forEachChild(function bind(node: Node) {
        const text = (node as unknown as { text?: string }).text
        if (node.kind === SyntaxKind.Identifier && (text === "a" || text === "b")) bindLocal(ctx, node, text)
        node.forEachChild(bind)
      })
      const lowered = lowerExpr(ctx, all!) as TsirExpr
      expect(lowered).toMatchObject({ k: "libCall", model: "pkg:effect/Effect#all", receiver: null })
      expect((lowered as TsirExpr & { k: "libCall" }).args[0]).toMatchObject({ k: "array" })
      expect(lowered.type).toEqual(effectType({ k: "tuple", elems: [{ k: "num" }, { k: "str" }], readonly: false }, NEVER, NEVER))
    })
    // The declaration itself extracts: its declared `[number, string]` is a fixed tuple (T-CHK-06; the type mapper
    // refused every tuple before, T-P0-53). The translator has no row for `Effect.all`, which is its own refusal.
    expect(outcomeOf(await keptFixture(), "rows.ts", "allRow")).toMatchObject({ status: "extracted", codes: [] })
  })
})

describe("T-P5-02 service ports (EL-COMP-011 §5)", () => {
  it("reads a port with `yield* Tag` and applies its operations", async () => {
    const x = await keptFixture()
    const fn = functionOf(x, "services.ts", "readClock")!
    // The services record is named by the structural identity digest (T-CHK-11): `ServicesApp_Clock-<12 hex>`.
    const services = servicesId(x, "ServicesApp_Clock")
    expect(fn.result).toEqual(effectType({ k: "num" }, NEVER, { k: "ref", decl: services }))
    const [read] = libCalls(fn.body, "pkg:effect/Context#Service")
    expect(read?.args).toMatchObject([{ k: "lit", value: "app/Clock" }])
    expect(read?.type).toEqual(effectType({ k: "ref", decl: `t:${DIR}/services.ts#Clock` }, NEVER, { k: "ref", decl: services }))
    const [op] = libCalls(fn.body, "pkg:effect/Context#Service.op")
    expect(op?.receiver).toMatchObject({ k: "field", name: "now", obj: { k: "var", ref: "l:clock" } })
    expect(op?.args).toEqual([])
    // The services record: one field per port KEY, typed by the port's operations.
    expect(typesOf(x, "services.ts").find((d) => d.id === services)).toEqual({
      k: "record", id: services, name: services.slice(services.indexOf("#") + 1), exact: true,
      fields: [{ name: "app/Clock", type: { k: "ref", decl: `t:${DIR}/services.ts#Clock` }, optional: false }],
      // Synthesized: spanned at a site in its own module (tsir/0.10, T-P0-27).
      span: expect.objectContaining({ file: `${DIR}/services.ts` }),
    })
  })

  it("keeps one record field per key when a block needs two ports", async () => {
    const x = await keptFixture()
    const id = servicesId(x, "ServicesApp_ClockApp_Store")
    expect(functionOf(x, "services.ts", "both")?.result).toEqual(effectType({ k: "num" }, { k: "str" }, { k: "ref", decl: id }))
    const record = typesOf(x, "services.ts").find((d) => d.id === id)
    expect(record?.k === "record" ? record.fields.map((f) => f.name) : []).toEqual(["app/Clock", "app/Store"])
  })

  it("lowers a class-form static accessor to a function, and a call of it to a call", async () => {
    const x = await keptFixture()
    const accessor = functionOf(x, "services.ts", "Store.get")!
    expect(accessor.params.map((p) => p.name)).toEqual(["key"])
    // `Tag.use(f)` is the port read followed by f (Context.js: withFiber(f(get(context, tag)))).
    const [use] = libCalls(accessor.body, "pkg:effect/Effect#flatMap")
    expect(use?.args[0]).toMatchObject({ k: "libCall", model: "pkg:effect/Context#Service", args: [{ value: "app/Store" }] })
    expect(use?.args[1]).toMatchObject({ k: "lambda" })
    const calls = nodes(functionOf(x, "services.ts", "readStore")?.body).filter((n) => n["k"] === "call")
    expect(calls).toMatchObject([{ callee: `v:${DIR}/services.ts#Store.get` }])
  })

  it("refuses a service class's other members one by one and keeps the port and its accessors", async () => {
    const x = await keptFixture()
    expect(outcomeOf(x, "refusals.ts", "StrayMember")?.status).toBe("typeOnly")
    expect(outcomeOf(x, "refusals.ts", "StrayMember.get")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcomeOf(x, "refusals.ts", "StrayMember.layer")).toMatchObject({ status: "refused", codes: ["TSL-E402"] })
  })

  it("lowers `Tag.useSync(f)` to a map over the port read", async () => {
    const x = await keptFixture()
    const [map] = libCalls(functionOf(x, "services.ts", "clockLabel")?.body, "pkg:effect/Effect#map")
    expect(map?.args[0]).toMatchObject({ model: "pkg:effect/Context#Service" })
    expect(map?.type).toEqual(effectType({ k: "str" }, NEVER, { k: "ref", decl: servicesId(x, "ServicesApp_Clock") }))
  })
})

describe("T-CHK-13 adapter inputs the sweep and the fixtures never reached (T-CHK-05 reviewer gaps)", () => {
  it("a NAMED import of an Effect function lowers as the same libCall of its origin as the namespace call (`import { succeed } from \"effect/Effect\"`)", async () => {
    const x = await keptFixture()
    expect(outcomeOf(x, "named.ts", "namedSucceed")).toMatchObject({ status: "extracted", codes: [] })
    const fn = functionOf(x, "named.ts", "namedSucceed")!
    const calls = libCalls(fn.body, "pkg:effect/Effect#succeed")
    expect(calls).toHaveLength(1)
    expect(calls[0]?.args).toMatchObject([{ k: "lit", value: 1 }])
    // The same row as `Effect.succeed(1)` of `rows.ts`: identical model, form and argument shape.
    const namespaced = libCalls(functionOf(x, "rows.ts", "succeedRow")!.body, "pkg:effect/Effect#succeed")[0]!
    expect({ ...calls[0], args: calls[0]!.args.map((a) => ({ k: a.k })) }).toMatchObject({ model: namespaced.model, form: namespaced.form, receiver: namespaced.receiver })
    // Nothing of it is an opaque external call.
    expect(nodes(fn.body).filter((node) => node["k"] === "extCall")).toEqual([])
    expect(x.program.modules.find((m) => m.path === `${DIR}/named.ts`)?.externals ?? []).toEqual([])
  })

  it("a two-type-argument const-form port is identified by its FIRST type argument, not its shape: two ports with one shape stay two ports", async () => {
    const x = await keptFixture()
    for (const name of ["readA", "readB", "readBoth"]) expect(outcomeOf(x, "ports2.ts", name), name).toMatchObject({ status: "extracted", codes: [] })
    const idOf = (base: string): TypeId => {
      const found = typesOf(x, "ports2.ts").filter((d) => new RegExp(`#${base}-[0-9a-f]{12}$`).test(d.id))
      expect(found.map((d) => d.id), base).toHaveLength(1)
      return found[0]!.id
    }
    const a = idOf("ServicesApp_PortA")
    const b = idOf("ServicesApp_PortB")
    const both = idOf("ServicesApp_PortAApp_PortB")
    expect(new Set([a, b, both]).size).toBe(3)
    // Each reader's requirement is the services record of ITS port; the two-port reader's is the union of both.
    expect(functionOf(x, "ports2.ts", "readA")?.result).toEqual(effectType({ k: "num" }, NEVER, { k: "ref", decl: a }))
    expect(functionOf(x, "ports2.ts", "readB")?.result).toEqual(effectType({ k: "num" }, NEVER, { k: "ref", decl: b }))
    expect(functionOf(x, "ports2.ts", "readBoth")?.result).toEqual(effectType({ k: "num" }, NEVER, { k: "ref", decl: both }))
    const record = (id: TypeId) => { const d = typesOf(x, "ports2.ts").find((t) => t.id === id); return d?.k === "record" ? d.fields.map((f) => f.name) : undefined }
    expect(record(a)).toEqual(["app/PortA"])
    expect(record(b)).toEqual(["app/PortB"])
    expect(record(both)).toEqual(["app/PortA", "app/PortB"])
    // The shape (both ports share it) types the value read from the port.
    const [read] = libCalls(functionOf(x, "ports2.ts", "readA")?.body, "pkg:effect/Context#Service")
    expect(read?.args).toMatchObject([{ k: "lit", value: "app/PortA" }])
    expect(read?.type).toEqual(effectType({ k: "ref", decl: `t:${DIR}/ports2.ts#PortShape` }, NEVER, { k: "ref", decl: a }))
  })
})

describe("T-P5-02 tagged data classes (EL-COMP-011 §6)", () => {
  it("maps each data class as the record of its declared fields plus _tag", async () => {
    const x = await keptFixture()
    const record = (name: string) => typesOf(x, "data.ts").find((d) => d.id === `t:${DIR}/data.ts#${name}`)
    const fields = (name: string) => { const d = record(name); return d?.k === "record" ? d.fields.map((f) => `${f.name}:${f.type.k === "lit" ? JSON.stringify(f.type.value) : f.type.k}`) : undefined }
    expect(new Set(fields("NotFound"))).toEqual(new Set(["_tag:\"NotFound\"", "id:str"]))
    expect(new Set(fields("Invalid"))).toEqual(new Set(["_tag:\"Invalid\"", "reason:str", "code:num"]))
    expect(new Set(fields("Granted"))).toEqual(new Set(["_tag:\"Granted\"", "subject:str"]))
    expect(new Set(fields("Pair"))).toEqual(new Set(["left:str", "right:num"]))
    expect(new Set(fields("Missing"))).toEqual(new Set(["_tag:\"Missing\"", "name:str"]))
    // No type argument: the fields default to `{}`.
    expect(fields("Empty")).toEqual(["_tag:\"Empty\""])
    // Another module has the same fields: no literal of a data class is a constant of its type (EL-COMP-018).
    const there = typesOf(x, "rows.ts").flatMap((d) => (d.k === "record" && d.fields.length === 1 && d.fields[0]!.name === "_tag" ? [d.fields[0]!.type] : []))
    expect(there).toContainEqual({ k: "lit", value: "Empty" })
    for (const name of ["NotFound", "Invalid", "Granted", "Refused", "Pair", "Missing", "Empty", "AppError", "Verdict", "AnyFailure"]) {
      expect(outcomeOf(x, "data.ts", name)?.status, name).toBe("typeOnly")
    }
  })

  it("makes a union of data classes a _tag union, flattening a union alias member", async () => {
    const x = await keptFixture()
    const union = typesOf(x, "data.ts").find((d) => d.id === `t:${DIR}/data.ts#AnyFailure`)
    expect(union?.k).toBe("union")
    expect(union?.k === "union" ? union.variants.map((v) => v.tag).sort() : []).toEqual(["Invalid", "Missing", "NotFound"])
    for (const name of ["errorKey", "isGranted", "pairLeft", "invalidCode", "emptyTag"]) {
      expect(outcomeOf(x, "data.ts", name), name).toMatchObject({ status: "extracted", codes: [] })
    }
  })
})

/** The refusals, by declaration: code and the located message's substance. */
const REFUSED: readonly (readonly [file: string, name: string, code: string, line: number, text: string])[] = [
  ["refusals.ts", "dataLast", "TSL-E401", 8, "Effect.map in its data-last (curried) form"],
  ["refusals.ts", "dieRow", "TSL-E401", 9, "Effect.die is not a row"],
  ["refusals.ts", "pipeMethod", "TSL-E401", 10, "Pipeable.pipe is not a row"],
  ["refusals.ts", "pipeFunction", "TSL-E401", 11, "Function.pipe is not a row"],
  ["refusals.ts", "allOptions", "TSL-E401", 13, "Effect.all with 2 arguments"],
  ["refusals.ts", "allRecord", "TSL-E401", 15, "Effect.all over something other than a tuple"],
  ["refusals.ts", "catchTagArray", "TSL-E401", 17, "a tag that is not one string literal"],
  ["refusals.ts", "catchTagFallback", "TSL-E401", 19, "Effect.catchTag with 4 arguments"],
  ["refusals.ts", "genOptions", "TSL-E401", 20, "Effect.gen with the options argument"],
  ["refusals.ts", "effectVoid", "TSL-E401", 23, "the Effect value Effect.void"],
  ["refusals.ts", "yieldError", "TSL-E401", 26, "yield* of a value that is not an Effect"],
  ["refusals.ts", "WithMembers", "TSL-E401", 28, "declares members"],
  ["refusals.ts", "readMessage", "TSL-E401", 33, "the member message of a Data.TaggedError instance"],
  ["refusals.ts", "exitParam", "TSL-E401", 34, "the Effect type exit.Exit"],
  ["refusals.ts", "layerConst", "TSL-E402", 37, "layerConst is a Layer"],
  ["refusals.ts", "layerFunction", "TSL-E402", 38, "layerFunction returns a Layer"],
  ["refusals.ts", "layerUntyped", "TSL-E402", 39, "Layer.succeed(…) binds a concrete value to a port"],
  ["refusals.ts", "tagValue", "TSL-E403", 42, "the service tag ClockTag is used as a value"],
  ["refusals.ts", "tagKey", "TSL-E403", 43, "the member key of a service tag"],
  ["refusals.ts", "tagOf", "TSL-E403", 44, "Store.of is neither Tag.use/useSync nor a static accessor"],
  ["refusals.ts", "notAPort", "TSL-E403", 48, "the requirement Plain is not a Context.Service port"],
  ["refusals.ts", "StrayMember.count", "TSL-E403", 50, "the service class StrayMember member count is not a `static readonly` accessor"],
  ["refusals.ts", "StrayMember.layer", "TSL-E402", 51, "StrayMember.layer is a Layer"],
  ["refusals.ts", "dupUser", "TSL-E403", 60, "two services share the key \"app/Dup\""],
  ["refusals.ts", "serviceAsType", "TSL-E403", 67, "the service class Store is a port, not a value type"],
  ["refusals.ts", "throwInGen", "TSL-E404", 72, "raises a defect, not a typed failure"],
  ["refusals.ts", "tryInGen", "TSL-E404", 77, "`try` inside an Effect.gen body"],
  ["refusals.ts", "catchTagNotAUnion", "TSL-E405", 90, "not a _tag union with a \"Solo\" variant"],
  ["refusals.ts", "catchTagOtherSuccess", "TSL-E405", 92, "succeeds with another type"],
  ["refusals.ts", "catchTagWiderError", "TSL-E405", 94, "fails with an error type that is not never or a sub-union"],
  ["refusals.ts", "catchOtherSuccess", "TSL-E405", 96, "the handler of Effect.catch succeeds with another type"],
]

describe("T-P5-02 every other Effect form is a located refusal (EL-COMP-011 §9)", () => {
  it.each(REFUSED)("%s#%s refuses %s at line %i", async (file, name, code, line, text) => {
    const x = await keptFixture()
    expect(outcomeOf(x, file, name)).toMatchObject({ status: "refused", codes: [code] })
    expect(messageAt(x, file, code, line)).toContain(text)
  })

  it("refuses the same forms without the test-only option (the refusals are not the gate)", async () => {
    const x = await defaultFixture()
    for (const [file, name, code] of REFUSED) expect(outcomeOf(x, file, name), name).toMatchObject({ status: "refused", codes: [code] })
  })
})

describe("T-P5-03b the TSL-E400 gate is gone: no Effect computation is withheld", () => {
  it("extracts every admitted Effect computation in the production extraction, the plain helpers and the types with them", async () => {
    const x = await defaultFixture()
    const computations = [
      ["rows.ts", ["succeedRow", "failRow", "syncRow", "mapRow", "flatMapRow", "catchTagRow", "catchRow", "orElseRow", "resultRow", "optionRow", "allRow", "genRow"]],
      ["services.ts", ["Store.get", "readClock", "readStore", "clockLabel", "storeViaUse", "both"]],
      ["refusals.ts", ["StrayMember.get"]],
    ] as const
    for (const [file, names] of computations) {
      for (const name of names) expect(outcomeOf(x, file, name), name).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(outcomeOf(x, "rows.ts", "bump")).toMatchObject({ status: "extracted" })
    for (const name of ["errorKey", "isGranted", "pairLeft", "invalidCode"]) expect(outcomeOf(x, "data.ts", name)?.status, name).toBe("extracted")
    // No declaration carries the retired code, and the Effect encoding reaches the extracted program.
    expect(x.outcomes.filter((o) => o.codes.includes("TSL-E400" as never))).toEqual([])
    expect(x.program.diagnostics.filter((d) => d.code === "TSL-E400")).toEqual([])
    const text = JSON.stringify(x.program.modules.flatMap((m) => [m.functions, m.constants]))
    expect(text).toMatch(/pkg:effect\/Effect#gen/)
    expect(text).toMatch(/genBlock/)
    expect(text).toMatch(/yieldStar/)
  })

  it("is set by no production source: not the CLI, not a generator, not a script", () => {
    const root = repositoryRoot()
    const users: string[] = []
    const scan = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".lake" || name === ".git" || name === "test" || name === "tests") continue
        const path = join(dir, name)
        if (statSync(path).isDirectory()) scan(path)
        else if (/\.(?:ts|mts|mjs|js)$/.test(name) && readFileSync(path, "utf8").includes("keepEffectComputations")) users.push(path.slice(root.length + 1))
      }
    }
    for (const dir of ["packages", "scripts"]) scan(join(root, dir))
    expect(users.sort()).toEqual(["packages/front/src/lower/context.ts", "packages/front/src/lower/module.ts"])
  })
})

const EFFECT_FIXTURES = [
  "authorization-service", "class-service-port", "cross-module-tagged-error", "decisions-fail-closed", "identity-schema",
  "ledger-service", "matcher-union", "payment-port", "payment-service", "schema-alias-widening", "schema-struct-widening",
  "schema-union-widening", "service-port", "signature-history", "tagged-data-union",
] as const

/** The documented refusals of the 15 Effect fixtures once the encoding is kept:
 * Layer wiring (§5, TSL-E402), a `Schema.Defect()` field typed `unknown`
 * (TSL-E101), and the Schema §6 refusals the type mapper owned before P5
 * (untagged Schema unions, regex-checked schema builders). A brand on a
 * string is its base string since T-P6-71 (`RoleName`, `SubjectId`,
 * `Signature`, `describeRole`, `describeSignature` extract). A
 * `Schema.Unknown` field is the `unknown` carrier passed through since
 * T-P0-46. No E213 and no unexpected code. */
const DOCUMENTED: Readonly<Record<string, readonly string[]>> = {
  "t:apps/cross-module-tagged-error.ts#AccessFailure": ["TSL-E101"],
  "v:apps/cross-module-tagged-error.ts#failureSubjectId": ["TSL-E101"],
  // T-P0-46: `Matcher` (its `LiteralRef` member's `value: Schema.Unknown`) and its twelve functions pass the `unknown` value
  // through and extract; `valueRefKind` meets its next refusal, the `void` of its exhaustiveness check.
  "v:apps/matcher-union.ts#valueRefKind": ["TSL-E203"],
  "v:apps/schema-alias-widening.ts#segmentBrand": ["TSL-E401"],
  "v:apps/schema-alias-widening.ts#RoleName": ["TSL-E107"],
  "v:apps/schema-struct-widening.ts#segmentBrand": ["TSL-E401"],
  "v:apps/signature-history.ts#SignatureHistoryNone": ["TSL-E402"],
  "v:apps/signature-history.ts#signatureHistoryFromSignatures": ["TSL-E402"],
}

/** The Effect computations of the corpus that TSL-E400 withheld before T-P5-03b. */
const WITHHELD = [
  "v:apps/authorization-service.ts#authorize",
  "v:apps/class-service-port.ts#Directory.findUser",
  "v:apps/class-service-port.ts#lookupName",
  "v:apps/decisions-fail-closed.ts#resolveAttribute",
  "v:apps/ledger-service.ts#transfer",
  "v:apps/payment-port.ts#checkout",
  "v:apps/payment-service.ts#processPayment",
  "v:apps/service-port.ts#activate",
  "v:apps/signature-history.ts#SignatureHistory.signaturesFor",
  "v:apps/signature-history.ts#signatureCount",
] as const

const inEffectFixture = (decl: string): boolean => EFFECT_FIXTURES.some((f) => decl.includes(`apps/${f}.ts#`))

describe("T-P5-02 the 15 Effect fixtures", () => {
  it("lower to valid TSIR with only the documented refusals when the encoding is kept", { timeout: 60000 }, async () => {
    const x = await extractProgram("tsconfig.json", { repoRoot: resolve(repositoryRoot(), "fixtures"), keepEffectComputations: true })
    expect(() => decodeTsirProgram(x.program as TsirProgram)).not.toThrow()
    const refused = Object.fromEntries(x.outcomes.filter((o) => o.status === "refused" && inEffectFixture(o.decl)).map((o) => [o.decl, [...o.codes]]))
    expect(refused).toEqual(DOCUMENTED)
    for (const decl of WITHHELD) expect(x.outcomes.find((o) => o.decl === decl)?.status, decl).toBe("extracted")
  })

  it("the production extraction withholds none of them (T-P5-03b, T-P6-72): only the documented refusals, with no E213 left", { timeout: 60000 }, async () => {
    const x = await extractCached("tsconfig.json", resolve(repositoryRoot(), "fixtures"))
    const refused = Object.fromEntries(x.outcomes.filter((o) => o.status === "refused" && inEffectFixture(o.decl)).map((o) => [o.decl, [...o.codes]]))
    // T-P6-72: `signaturesFor` hands its `query` record to the port operation, which R-External (EL-COMP-007 §9) judges
    // by the Layer binding's ASSUMED contract (recorded at the call), so it and `signatureCount` extract: no masked verdict is left.
    expect(refused).toEqual(DOCUMENTED)
    for (const decl of WITHHELD) expect(x.outcomes.find((o) => o.decl === decl)?.status, decl).toBe("extracted")
    expect(x.outcomes.filter((o) => inEffectFixture(o.decl) && o.codes.includes("TSL-E213" as never))).toEqual([])
  })
})

describe("T-P5-02 channel embedding (composition widening, EL-COMP-011 §4)", () => {
  const declsOf: readonly TsirTypeDecl[] = [
    { k: "union", id: "t:m#E", name: "E", tagField: "_tag", variants: [{ tag: "A", record: "t:m#EA" }, { tag: "B", record: "t:m#EB" }] },
    { k: "record", id: "t:m#EA", name: "EA", exact: true, fields: [{ name: "n", type: { k: "num" }, optional: false }] },
    { k: "record", id: "t:m#EB", name: "EB", exact: true, fields: [] },
    { k: "record", id: "t:m#A", name: "A", exact: true, fields: [{ name: "_tag", type: { k: "lit", value: "A" }, optional: false }, { name: "n", type: { k: "num" }, optional: false }] },
    { k: "record", id: "t:m#Z", name: "Z", exact: true, fields: [{ name: "_tag", type: { k: "lit", value: "Z" }, optional: false }] },
    // Constants beside the tag (EL-COMP-018): the same ones as the variant's, fewer, and another value.
    { k: "union", id: "t:m#F", name: "F", tagField: "_tag", variants: [{ tag: "C", record: "t:m#FC" }] },
    { k: "record", id: "t:m#FC", name: "FC", exact: true, fields: [{ name: "n", type: { k: "num" }, optional: false }], constants: [{ name: "_tag", value: "C" }, { name: "fatal", value: true }] },
    { k: "record", id: "t:m#C", name: "C", exact: true, fields: [{ name: "fatal", type: { k: "lit", value: true }, optional: false }, { name: "n", type: { k: "num" }, optional: false }], constants: [{ name: "_tag", value: "C" }] },
    { k: "record", id: "t:m#CFew", name: "CFew", exact: true, fields: [{ name: "n", type: { k: "num" }, optional: false }], constants: [{ name: "_tag", value: "C" }] },
    { k: "record", id: "t:m#COther", name: "COther", exact: true, fields: [{ name: "n", type: { k: "num" }, optional: false }], constants: [{ name: "_tag", value: "C" }, { name: "fatal", value: false }] },
    { k: "enum", id: "t:m#Lits", name: "Lits", members: ["x", "y"] },
    { k: "record", id: "t:m#R2", name: "R2", exact: true, fields: [{ name: "a", type: { k: "ref", decl: "t:m#EA" }, optional: false }, { name: "b", type: { k: "ref", decl: "t:m#EB" }, optional: false }] },
    { k: "record", id: "t:m#R1", name: "R1", exact: true, fields: [{ name: "a", type: { k: "ref", decl: "t:m#EA" }, optional: false }] },
  ]
  /** A real context over the types fixture's project, with the declarations registered through the mapper's own writer. */
  const withCtx = <A>(use: (ctx: TypeMapContext) => A): A =>
    withProject({ repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/types/tsconfig.json" }, ({ adapter, sourceFiles }) => {
      const ctx = createTypeMapContext({ adapter, sourceFile: sourceFiles[0]!, sourceFiles, repoRoot: repositoryRoot() })
      for (const decl of declsOf) registerDeclaration(ctx, decl)
      return use(ctx)
    })
  const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as `t:${string}#${string}` })
  it("embeds never, the same type, literals into enums and strings, and variants into their union", () => withCtx((ctx) => {
    expect(embedsError(ctx, NEVER, ref("t:m#E"))).toBe(true)
    expect(embedsError(ctx, ref("t:m#E"), ref("t:m#E"))).toBe(true)
    expect(embedsError(ctx, { k: "lit", value: "x" }, ref("t:m#Lits"))).toBe(true)
    expect(embedsError(ctx, { k: "lit", value: "z" }, ref("t:m#Lits"))).toBe(false)
    expect(embedsError(ctx, ref("t:m#Lits"), { k: "str" })).toBe(true)
    expect(embedsError(ctx, ref("t:m#EA"), ref("t:m#E"))).toBe(true)
    expect(embedsError(ctx, ref("t:m#A"), ref("t:m#E"))).toBe(true)
    expect(embedsError(ctx, ref("t:m#Z"), ref("t:m#E"))).toBe(false)
    expect(embedsError(ctx, { k: "str" }, ref("t:m#E"))).toBe(false)
    expect(["C", "CFew", "COther"].map((name) => embedsError(ctx, ref(`t:m#${name}`), ref("t:m#F")))).toEqual([true, false, false])
  }))
  it("embeds a requirement record into one with more ports", () => withCtx((ctx) => {
    expect(embedsRequirements(ctx, NEVER, ref("t:m#R2"))).toBe(true)
    expect(embedsRequirements(ctx, ref("t:m#R1"), ref("t:m#R2"))).toBe(true)
    expect(embedsRequirements(ctx, ref("t:m#R2"), ref("t:m#R1"))).toBe(false)
  }))
})

describe("T-CHK-05 the Effect adapter recognises declarations through the checker adapter", () => {
  it("a renamed/re-exported Effect import is recognised through the adapter's canonical symbol", () =>
    withProject({ repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/effect-alias/tsconfig.json" }, ({ adapter, sourceFiles }) => {
      const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/effect-alias/input.ts"))!
      // `ServiceHost.Service` (renamed through a re-export) and `Ctx.Service` (renamed at the import) are both `Context.Service`.
      const table = serviceTable(adapter, sourceFiles)
      expect(table.ports.map((port) => `${port.form}:${port.key}`)).toEqual(["const:app/Counter", "class:app/Cell"])
      // One table per adapter: asked again it is the same object.
      expect(serviceTable(adapter, sourceFiles)).toBe(table)
      const ctx = createTypeMapContext({ adapter, sourceFile: input, sourceFiles, repoRoot: repositoryRoot() })
      const declared = (name: string): Node => {
        for (const statement of input.statements) {
          if (statement.kind !== SyntaxKind.VariableStatement) continue
          for (const declaration of (statement as unknown as { declarationList: { declarations: readonly Node[] } }).declarationList.declarations) {
            if ((declaration as unknown as { name: { text: string } }).name.text === name) return declaration
          }
        }
        throw new Error(`no declaration ${name}`)
      }
      const mapped = (name: string) => {
        const node = declared(name)
        return mapEffectType(ctx, adapter.typeAt((node as unknown as { name: Node }).name)!, node, 0)
      }
      // `Computation.Effect<number, never, Counter>` and `Fx.Effect<number>` are both `Effect.Effect`: the `lib` Effect type, never an opaque import-text match.
      expect(mapped("viaRename")).toEqual({ k: "lib", model: "pkg:effect/Effect#Effect", args: [{ k: "num" }, NEVER, NEVER] })
      const viaReexport = mapped("viaReexport")
      expect(viaReexport).toMatchObject({ k: "lib", model: "pkg:effect/Effect#Effect" })
      const args = (viaReexport as unknown as { args: unknown[] }).args
      expect(args[0]).toEqual({ k: "num" })
      expect(args[2]).toMatchObject({ k: "ref" })
    }))
})

/** The pinned runtime's behaviour the encoding and the model rely on
 * (effect@4.0.0-rc.117; EL-COMP-011 §2/§4/§5/§7). A newer RC that changes one
 * of these is a matrix event (§1), caught here. */
describe("T-P5-02 pinned runtime claims (effect@4.0.0-rc.117)", () => {
  const exitOf = <A, E>(eff: Effect.Effect<A, E>) => {
    const exit = Effect.runSyncExit(eff)
    if (Exit.isSuccess(exit)) return { success: exit.value as unknown }
    const reasons = (exit.cause as unknown as { reasons: readonly { _tag: string; error?: unknown; defect?: unknown }[] }).reasons
    return { failure: reasons.map((r) => [r._tag, r.error ?? r.defect ?? null]) }
  }
  class A extends Data.TaggedError("A")<{ readonly n: number }> {}
  class B extends Data.TaggedError("B")<{ readonly n: number }> {}

  it("keeps the typed failure, the defect and the interruption apart", () => {
    expect(exitOf(Effect.fail("e"))).toEqual({ failure: [["Fail", "e"]] })
    expect(exitOf(Effect.die("d"))).toEqual({ failure: [["Die", "d"]] })
    expect(exitOf(Effect.interrupt).failure?.[0]?.[0]).toBe("Interrupt")
  })

  it("turns a JavaScript exception inside a gen body or a callback into a defect", () => {
    expect(exitOf(Effect.gen(function* () { throw "boom" }))).toEqual({ failure: [["Die", "boom"]] })
    expect(exitOf(Effect.sync(() => { throw "s" }))).toEqual({ failure: [["Die", "s"]] })
    expect(exitOf(Effect.map(Effect.succeed(1), () => { throw "m" }))).toEqual({ failure: [["Die", "m"]] })
    expect(exitOf(Effect.flatMap(Effect.succeed(1), () => { throw "f" }))).toEqual({ failure: [["Die", "f"]] })
  })

  it("catches only typed failures, by _tag for catchTag", () => {
    expect(exitOf(Effect.catchTag(Effect.fail(new A({ n: 1 })), "A", (e) => Effect.succeed(e.n)))).toEqual({ success: 1 })
    expect(exitOf(Effect.catchTag(Effect.fail(new B({ n: 2 })) as Effect.Effect<never, A | B>, "A", () => Effect.succeed(0))).failure?.[0]?.[0]).toBe("Fail")
    const dieA: Effect.Effect<number, A> = Effect.die(new A({ n: 1 }))
    expect(exitOf(Effect.catchTag(dieA, "A", () => Effect.succeed(0))).failure?.[0]?.[0]).toBe("Die")
    expect(exitOf(Effect.catch(Effect.fail("e"), (e) => Effect.succeed(`got ${e}`)))).toEqual({ success: "got e" })
    expect(exitOf(Effect.catch(Effect.die("d"), () => Effect.succeed(0))).failure?.[0]?.[0]).toBe("Die")
    expect(exitOf(Effect.catch(Effect.interrupt, () => Effect.succeed(0))).failure?.[0]?.[0]).toBe("Interrupt")
  })

  it("embeds a typed failure in result/option and lets defects through", () => {
    const r = Effect.runSync(Effect.result(Effect.fail("e")))
    expect(Result.isFailure(r) && r.failure).toBe("e")
    expect(Result.isSuccess(Effect.runSync(Effect.result(Effect.succeed(1))))).toBe(true)
    expect(Option.isNone(Effect.runSync(Effect.option(Effect.fail("e"))))).toBe(true)
    expect(exitOf(Effect.result(Effect.die("d"))).failure?.[0]?.[0]).toBe("Die")
    expect(exitOf(Effect.option(Effect.die("d"))).failure?.[0]?.[0]).toBe("Die")
    expect(typeof (Effect as unknown as Record<string, unknown>)["orElse"]).toBe("undefined")
    expect(typeof (Effect as unknown as Record<string, unknown>)["either"]).toBe("undefined")
  })

  it("runs Effect.all over a tuple in order and stops at the first failure", () => {
    expect(exitOf(Effect.all([Effect.succeed(1), Effect.succeed("a")]))).toEqual({ success: [1, "a"] })
    expect(exitOf(Effect.all([Effect.fail("first"), Effect.fail("second")]))).toEqual({ failure: [["Fail", "first"]] })
  })

  it("reads a port by its key and implements Tag.use / Tag.useSync as flatMap / map of the read", () => {
    interface Db { readonly f: (x: number) => number }
    const Tag = Context.Service<Db>("Db")
    const Same = Context.Service<Db>("Db")
    const provide = <A, E>(eff: Effect.Effect<A, E, Db>, f: (x: number) => number) => Effect.runSync(Effect.provideService(eff, Tag, { f }))
    expect(provide(Effect.gen(function* () { const d = yield* Tag; return d.f(2) }), (x) => x + 1)).toBe(3)
    expect(provide(Tag.use((d) => Effect.succeed(d.f(10))), (x) => x * 2)).toBe(20)
    expect(provide(Tag.useSync((d) => d.f(5)), (x) => x - 1)).toBe(4)
    // The key, not the tag object, is the identity: a second tag with the key reads the same slot.
    expect(provide(Effect.gen(function* () { const d = yield* Same; return d.f(1) }), (x) => x + 100)).toBe(101)
    expect(exitOf(Effect.provideService(Tag.use(() => { throw "u" }), Tag, { f: (x) => x })).failure?.[0]).toEqual(["Die", "u"])
  })

  it("gives a data class exactly its declared fields plus _tag as own data, and validates Schema.TaggedError input", async () => {
    const { MissingResource, Allow, Stamp } = await import("../../../fixtures/apps/tagged-data-union.ts")
    const m = new MissingResource({ attribute: "a" })
    expect([m._tag, m.attribute]).toEqual(["MissingResource", "a"])
    expect(Object.keys(new Allow({ subjectId: "s", durationMillis: 1 })).sort()).toEqual(["_tag", "durationMillis", "subjectId"])
    expect(Object.keys(new Stamp({ subjectId: "s", event: "e" })).sort()).toEqual(["event", "subjectId"])
    // Why `new` of a Schema class stays refused: its constructor decodes.
    expect(() => new MissingResource({ attribute: 5 as unknown as string })).toThrow()
  })
})

/** Node on the real classes, then the SAME cases `#guard`-evaluated on the
 * committed corpus Lean (`lean/TsLeanCorpus/Apps/TaggedDataUnion.lean`). */
describe("T-P5-02 tagged data classes: Node against the emitted Lean", () => {
  it("agrees on errorCode, isAllow, missingAttribute and stampSubjectId", { timeout: 600000 }, async () => {
    const fixture = await import("../../../fixtures/apps/tagged-data-union.ts")
    const { MissingResource, CircularRoleInheritance, InvalidBoundedPermits, Allow, Deny, Stamp } = fixture
    const cases = {
      codeMissing: fixture.errorCode(new MissingResource({ attribute: "a" })),
      codeCircular: fixture.errorCode(new CircularRoleInheritance({ roleName: "r", cycle: ["x", "y"] })),
      codeInvalid: fixture.errorCode(new InvalidBoundedPermits({ permits: 3 })),
      allow: fixture.isAllow(new Allow({ subjectId: "s", durationMillis: 5 })),
      deny: fixture.isAllow(new Deny({ subjectId: "s", reason: "no" })),
      attribute: fixture.missingAttribute(new MissingResource({ attribute: "attr" })),
      subject: fixture.stampSubjectId(new Stamp({ subjectId: "s1", event: "e" })),
    }
    expect(cases).toEqual({ codeMissing: "ACL001", codeCircular: "ACL002", codeInvalid: "ACL003", allow: true, deny: false, attribute: "attr", subject: "s1" })
    const str = (v: string) => `(s ${JSON.stringify(v)})`
    const text = [
      "import TsLean",
      "import TsLeanCorpus.External",
      "import TsLeanCorpus.Apps.TaggedDataUnion",
      "open TsLean TsLeanCorpus.Apps.TaggedDataUnion",
      "def s (x : String) : JsString := JsString.ofUtf16 x",
      `#guard (errorCode (ε := Empty) (.MissingResource ⟨s "a"⟩)).run = some (.ok ${str(cases.codeMissing)})`,
      `#guard (errorCode (ε := Empty) (.CircularRoleInheritance ⟨[s "x", s "y"], s "r"⟩)).run = some (.ok ${str(cases.codeCircular)})`,
      `#guard (errorCode (ε := Empty) (.InvalidBoundedPermits ⟨JsNum.int 3⟩)).run = some (.ok ${str(cases.codeInvalid)})`,
      `#guard (isAllow (ε := Empty) (.Allow ⟨JsNum.int 5, s "s"⟩)).run = some (.ok ${cases.allow})`,
      `#guard (isAllow (ε := Empty) (.Deny ⟨s "no", s "s"⟩)).run = some (.ok ${cases.deny})`,
      `#guard (missingAttribute (ε := Empty) ⟨s "MissingResource", s "attr"⟩).run = some (.ok ${str(cases.attribute)})`,
      `#guard (stampSubjectId (ε := Empty) ⟨s "e", s "s1"⟩).run = some (.ok ${str(cases.subject)})`,
      "",
    ].join("\n")
    const result = await leanProbe(text, "TsLeanCorpus.Apps.TaggedDataUnion")
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard holding the wrong answer fails in Lean, through the same probe", { timeout: 600000 }, async () => {
    const text = [
      "import TsLean",
      "import TsLeanCorpus.External",
      "import TsLeanCorpus.Apps.TaggedDataUnion",
      "open TsLean TsLeanCorpus.Apps.TaggedDataUnion",
      "def s (x : String) : JsString := JsString.ofUtf16 x",
      `#guard (isAllow (ε := Empty) (.Deny ⟨s "no", s "s"⟩)).run = some (.ok true)`,
      "",
    ].join("\n")
    const result = await leanProbe(text, "TsLeanCorpus.Apps.TaggedDataUnion")
    expectRejected(result, FALSE_GUARD)
  })
})

async function leanProbe(text: string, target: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const root = repositoryRoot()
  const render = (run: LeanRun): string => {
    const rows = [...run.diagnostics.map((d) => `${d.file}:${d.line}:${d.column}: ${d.severity}: ${d.message}`), ...run.lines]
    return rows.length === 0 ? "" : `${rows.join("\n")}\n`
  }
  const build = boundedToolchain(resolveLake(), { timeoutMs: 400000 }).build(root, [target])
  expect(build.exit, render(build)).toBe(0)
  const run = boundedToolchain(resolveLake(), { timeoutMs: 200000 }).elaborate(root, { name: "Probe", file: "Probe.lean", text })
  return { status: run.exit, output: render(run) }
}

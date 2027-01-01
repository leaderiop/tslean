import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { SCHEMA_VERSION, decodeTsirModule, type TsirExpr, type TsirProgram, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { assertTypeValid, extractProgram, type ExtractResult } from "../src/extract.ts"
import { externalHandOffViolations } from "../src/ownership/external.ts"
import { LibraryRegistry, discoverAreaEntries, type LibraryModelEntry } from "../src/registry/index.ts"
import { syntheticProgram } from "../../tsir/test/support/positions.ts"

/** T-P3-10 (spec 007 R-External, `TSL-E309`): mutation the built-in table cannot see. The receiver-mutation
 * check (T-P0-47) is exact for the ES built-ins the catalogue names; a package external, a function value
 * whose body is not in the program, and a built-in that calls such a value can each write what they are
 * handed while the model keeps the value from before the call. `ownership/external.ts` finds every such
 * hand-off; the fixture lists one declaration per shape, refused (`refused*`) or safe (`kept*`).
 *
 * T-P3-17: an external whose registry entry carries a contract (`LibraryModelEntry.contract`, copied onto the TSIR
 * external record, `tsir/0.9`) is judged place by place. The `contract*` declarations are extracted twice: with the
 * default registry (every `tsl-probe` export uncontracted, `EXPECTED`) and with one that adds `CONTRACTS`
 * (`CONTRACTED`). */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const FIXTURE = join(repositoryRoot(), "packages/front/test/fixtures/external-and-callback-mutation")
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const PROBE = "pkg:tsl-probe/tsl-probe#"
/** The contracts the contracted extraction's registry adds (T-P3-17), each on a function declared `deterministic` (T-P6-89:
 * without that its calls are refused `TSL-E214` whatever the contract): `Gauge#read` and `Gauge#reset` are package
 * members, keyed like every package origin by export name. */
const CONTRACTS: readonly LibraryModelEntry[] = [
  { id: `${PROBE}peek`, kind: "fn", status: "opaque", contract: { modifies: [], captures: [] }, deterministic: true },
  { id: `${PROBE}fill`, kind: "fn", status: "opaque", contract: { modifies: [0], captures: [] }, deterministic: true },
  { id: `${PROBE}keep`, kind: "fn", status: "opaque", contract: { modifies: [], captures: [0] }, deterministic: true },
  { id: `${PROBE}copyInto`, kind: "fn", status: "opaque", contract: { modifies: [1], captures: [] }, deterministic: true },
  { id: `${PROBE}read`, kind: "method", status: "opaque", contract: { modifies: [], captures: [] }, deterministic: true },
  { id: `${PROBE}reset`, kind: "method", status: "opaque", contract: { modifies: ["receiver"], captures: [] }, deterministic: true },
]

const extractions = new Map<string, Promise<ExtractResult>>()
/** The fixture in a temporary project with the `tsl-probe` package under `node_modules` (ignored by git).
 * `reportOwnershipOnly` (the default here): the ownership findings are computed on the lowered program, not
 * applied; `applied`: extraction as the pipeline runs it, every finding refusing its declaration. `contracted`
 * (T-P3-17): the registry also holds `CONTRACTS`. */
function extracted(applied = false, contracted = false): Promise<ExtractResult> {
  const key = `${applied}:${contracted}`
  let extraction = extractions.get(key)
  if (extraction === undefined) {
    extraction = (async () => {
      const dir = mkdtempSync(join(tmpdir(), "tsl-ext-mutation-"))
      dirs.push(dir)
      const pkg = join(dir, "node_modules/tsl-probe")
      mkdirSync(pkg, { recursive: true })
      for (const name of ["package.json", "index.d.ts"]) writeFileSync(join(pkg, name), readFileSync(join(FIXTURE, "pkg-src", name), "utf8"))
      for (const name of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, name), readFileSync(join(FIXTURE, name), "utf8"))
      const registry = contracted ? new LibraryRegistry([...(await discoverAreaEntries()), ...CONTRACTS]) : undefined
      return extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir, reportOwnershipOnly: !applied, onLoaded: assertTypeValid, ...(registry === undefined ? {} : { registry }) })
    })()
    extractions.set(key, extraction)
  }
  return extraction
}

/** name -> the fragments the one finding of the declaration contains, or `null` for no finding. */
const EXPECTED: Readonly<Record<string, readonly string[] | null>> = {
  // 1. package externals
  refusedPkgLocal: ["the local `box`", "the external `tsl-probe#sink`", "nothing says that it leaves the value unchanged"],
  refusedPkgParam: ["the parameter `b`", "the external `tsl-probe#sink`"],
  refusedPkgArrayLocal: ["the local `xs`", "`tsl-probe#sinkArr`"],
  refusedPkgReadonly: ["the parameter `xs`", "`tsl-probe#sinkRo`"],
  refusedPkgField: ["the field `box` of the parameter `o`", "`tsl-probe#sink`"],
  refusedPkgFreshHoldingShared: ["a fresh value that holds a value another name reaches", "`tsl-probe#sinkNested`"],
  refusedPkgReceiver: ["the parameter `c`", "the external `tsl-probe#bump`"],
  refusedPkgReceiverLocal: ["the local `c`", "the external `tsl-probe#bump`"],
  keptPkgFreshCopy: null,
  keptPkgFresh: null,
  keptPkgPrimitive: null,
  // A `typeofUnion` value (`string | number`, T-P6-08) holds no writable slot, like an enum.
  keptPkgTypeofUnion: null,
  keptPkgCallback: null,
  keptPkgResult: null,
  // 2. function values
  refusedFnParam: ["the local `xs`", "the function value `f`", "whose body is not in the program"],
  refusedFnParamReadonly: ["the local `xs`", "the function value `f`"],
  refusedFnSharedArgument: ["the parameter `b`", "the function value `f`"],
  refusedFnLambdaParameter: ["the parameter `xs`", "the function value `g`"],
  refusedFnMutableLocal: ["the parameter `xs`", "the function value `g`"],
  chosen: null,
  keptFnModuleConstant: null,
  keptFnFresh: null,
  keptFnFreshSpread: null,
  refusedFnFreshHoldingArrays: ["a fresh value that holds a value another name reaches", "the function value `f`"],
  keptFnPrimitive: null,
  keptFnTypeofUnion: null,
  refusedFnTypeofUnionRecord: ["the parameter `h`", "the function value `f`"],
  keptFnKnownLocal: null,
  knownConstant: null,
  keptFnKnownConstant: null,
  helper: null,
  keptFnKnownFunction: null,
  // 3. built-ins calling a function value of unknown body
  refusedCbReceiver: ["passes the parameter `f` to `Array#map`", "calls it with the parameter `xs`"],
  refusedCbElements: ["`Array#forEach`", "the elements of the parameter `xss`"],
  refusedCbStatic: ["`ArrayConstructor.from`", "the elements of the parameter `xss`"],
  refusedCbSeed: ["`Array#reduce`", "the parameter `acc`"],
  keptCbComparator: null,
  keptCbLambda: null,
  keptCbKnownFunction: null,
  keptCbString: null,
  // A string's elements are strings.
  keptCbFromString: null,
  // `groupBy` hands its callback an element and an index, never the collection itself.
  keptCbGroupBy: null,
  refusedCbGroupByRecords: ["`MapConstructor.groupBy`", "the elements of the parameter `xs`"],
  // 4. the contracted externals, under the default registry: uncontracted, so judged like section 1
  contractPeekParam: ["the parameter `b`", "the external `tsl-probe#peek`", "nothing says that it leaves the value unchanged"],
  contractPeekLocal: ["the local `box`", "the external `tsl-probe#peek`", "nothing says that it leaves the value unchanged"],
  contractFillParam: ["the parameter `b`", "the external `tsl-probe#fill`", "nothing says that it leaves the value unchanged"],
  contractFillFresh: null,
  contractKeepParam: ["the parameter `b`", "the external `tsl-probe#keep`", "nothing says that it leaves the value unchanged"],
  contractKeepFresh: null,
  contractCopyIntoReadPlace: ["the parameter `b`", "the external `tsl-probe#copyInto`", "nothing says that it leaves the value unchanged"],
  contractCopyIntoWrittenPlace: ["the parameter `b`", "the external `tsl-probe#copyInto`", "nothing says that it leaves the value unchanged"],
  contractReadReceiver: ["the parameter `g`", "the external `tsl-probe#read`", "nothing says that it leaves the value unchanged"],
  contractResetReceiver: ["the parameter `g`", "the external `tsl-probe#reset`", "nothing says that it leaves the value unchanged"],
}

/** The `contract*` declarations under the registry that adds `CONTRACTS` (T-P3-17); every other declaration keeps its
 * `EXPECTED` finding. A place the contract neither modifies nor captures is only read; a `captures` place is refused
 * unless uniquely owned; a `modifies` place too, since the model does not carry an external's write back. */
const CONTRACTED: Readonly<Record<string, readonly string[] | null>> = {
  contractPeekParam: null,
  contractPeekLocal: null,
  contractFillParam: ["the parameter `b`", "the external `tsl-probe#fill`", "declares that it modifies argument 0", "does not carry an external's write back to the call site"],
  contractFillFresh: null,
  contractKeepParam: ["the parameter `b`", "the external `tsl-probe#keep`", "declares that it captures argument 0", "a later write to the retained value"],
  contractKeepFresh: null,
  contractCopyIntoReadPlace: null,
  contractCopyIntoWrittenPlace: ["the parameter `b`", "the external `tsl-probe#copyInto`", "declares that it modifies argument 1"],
  contractReadReceiver: null,
  contractResetReceiver: ["the parameter `g`", "the external `tsl-probe#reset`", "declares that it modifies its receiver"],
}
/** The accepted ones that hand an external an object it could tell from another with the same fields: a contract does not say it
 * reads no key order, identity or frozen state, so the extraction refuses each `TSL-E214` (T-P6-293), and no longer `TSL-E309`. */
const LOSSY: ReadonlySet<string> = new Set(["contractPeekParam", "contractPeekLocal", "contractCopyIntoReadPlace", "contractReadReceiver"])
const EXPECTED_CONTRACTED: Readonly<Record<string, readonly string[] | null>> = { ...EXPECTED, ...CONTRACTED }

/** Non-ES receivers the lib reaches through DOM (Goal item 2): refused upstream with registered codes,
 * the decision of T-P3-10 (refuse as unmodelled; no catalogue row). */
const NON_ES: Readonly<Record<string, readonly string[]>> = {
  nonEsSearchParams: ["TSL-E205"],
  nonEsSearchParamsParam: ["TSL-E118"],
  nonEsAbort: ["TSL-E230"],
  nonEsStructuredClone: ["TSL-E213"],
  nonEsStructuredCloneTransfer: ["TSL-E118"],
}

const nameOf = (decl: string): string => decl.slice(decl.indexOf("#") + 1)

describe("R-External over the fixture (T-P3-10)", () => {
  it("lists every declaration of the fixture", async () => {
    const { outcomes } = await extracted()
    const own = outcomes.filter((o) => o.decl.includes("input.ts#"))
    const names = own.filter((o) => o.status !== "typeOnly").map((o) => nameOf(o.decl))
    expect([...names].sort()).toEqual([...Object.keys(EXPECTED), ...Object.keys(NON_ES)].sort())
    expect(own.filter((o) => o.status === "typeOnly").map((o) => nameOf(o.decl)).sort()).toEqual(["HoldsSN", "SN"])
  })

  it("`SN` lowers to a `typeofUnion` (tsir/0.7, T-P6-08), so the `*TypeofUnion*` rows exercise that kind", async () => {
    const { program } = await extracted()
    const types = program.modules.flatMap((m) => m.types)
    const field = types.find((t) => t.name === "HoldsSN")
    expect(field).toMatchObject({ k: "record", fields: [{ name: "sn", type: { k: "ref" } }] })
    const sn = field?.k === "record" && field.fields[0]?.type.k === "ref" ? field.fields[0].type.decl : undefined
    expect(types.find((t) => t.id === sn)).toMatchObject({ k: "typeofUnion", members: [{ k: "str" }, { k: "num" }] })
  })

  it("the hand-offs and the safe variants lower: nothing upstream refuses them", async () => {
    const { outcomes } = await extracted()
    for (const name of Object.keys(EXPECTED)) {
      expect(outcomes.find((o) => nameOf(o.decl) === name), name).toMatchObject({ status: "extracted", codes: [] })
    }
  })

  it.each(Object.entries(EXPECTED))("%s", async (name, fragments) => {
    const { program } = await extracted()
    const found = externalHandOffViolations(program).filter((v) => nameOf(v.decl) === name)
    if (fragments === null) {
      expect(found.map((v) => v.message)).toEqual([])
      return
    }
    expect(found, name).toHaveLength(1)
    expect(found[0]?.code).toBe("TSL-E309")
    for (const fragment of fragments) expect(found[0]?.message, name).toContain(fragment)
    expect(found[0]?.message).toContain("(spec 007 R-External)")
  })

  it.each(Object.entries(NON_ES))("non-ES receiver %s is refused upstream with its registered code", async (name, codes) => {
    const { outcomes } = await extracted()
    expect(outcomes.find((o) => nameOf(o.decl) === name)).toMatchObject({ status: "refused", codes })
  })
})

/** The `tsl-probe` callers R-External finds nothing against under the default registry. No entry says what fixes the
 * functions' results, so extraction refuses them for that (T-P6-89, `nondeterministic-externals.test.ts`). */
const UNKNOWN_RESULT: ReadonlySet<string> = new Set(["keptPkgFreshCopy", "keptPkgFresh", "keptPkgPrimitive", "keptPkgTypeofUnion", "keptPkgCallback", "keptPkgResult", "contractFillFresh", "contractKeepFresh"])

/** The pass wired into extraction (`integrate.ts#ownershipFindings`): each finding refuses its declaration
 * with `TSL-E309` and a located error, and every safe variant of a body in the program is still extracted. */
describe("R-External refuses through extraction (T-P3-10)", () => {
  it.each(Object.entries(EXPECTED))("%s", async (name, fragments) => {
    const { outcomes, program } = await extracted(true)
    const outcome = outcomes.find((o) => nameOf(o.decl) === name)
    const kept = program.modules.some((m) => [...m.functions, ...m.constants].some((d) => nameOf(d.id) === name))
    if (UNKNOWN_RESULT.has(name)) {
      expect(outcome, name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      return
    }
    if (fragments === null) {
      expect(outcome, name).toMatchObject({ status: "extracted", codes: [] })
      expect(kept, name).toBe(true)
      return
    }
    expect(outcome, name).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
    expect(kept, name).toBe(false)
    const located = program.diagnostics.find((d) => d.category === "error" && d.code === "TSL-E309" && d.message.includes(name))
    expect(located?.span.line, name).toBeGreaterThan(1)
    for (const fragment of fragments) expect(located?.message, name).toContain(fragment)
  })
})

/** Hand-built TSIR for the knownness and writability rules a source fixture cannot reach (a function value
 * bound to a program function that writes its parameters is refused upstream when extracted). */
describe("R-External: known function values and writable types (hand-built TSIR)", () => {
  const span = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const arr: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
  const fnType: TsirType = { k: "fn", params: [arr], result: { k: "num" }, throws: null }
  const v = (ref: string, type: TsirType, start = 10): TsirExpr => ({ k: "var", ref: ref as never, type, span: span(start) })
  const call = (callee: string, args: readonly TsirExpr[]): TsirExpr => ({ k: "call", callee: callee as never, args, type: { k: "num" }, span: span(30) })
  const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value })
  const bind = (id: string, init: TsirExpr, mutable = false): TsirStmt => ({ k: "let", id: id as never, name: id.slice(2), type: fnType, mutable, init })
  const program = (body: readonly TsirStmt[], extra: Parameters<typeof syntheticProgram>[0] = []): TsirProgram =>
    syntheticProgram([
      { name: "touch", exported: false, params: [{ name: "p", type: arr }], mutated: ["p"], body: [ret({ k: "lit", value: 0, type: { k: "num" }, span: span(1) })] },
      { name: "calm", exported: false, params: [{ name: "p", type: arr }], body: [ret({ k: "lit", value: 0, type: { k: "num" }, span: span(2) })] },
      { name: "probe", exported: false, params: [{ name: "xs", type: arr }], body },
      ...extra,
    ])
  const messages = (p: TsirProgram) => externalHandOffViolations(p).map((x) => x.message)
  const xs = () => v("l:probe_xs", arr, 40)

  it("a direct call of a program function is R-UniqueParam's, whatever it writes", () => {
    expect(messages(program([ret(call("v:input.ts#touch", [xs()]))]))).toEqual([])
  })

  it("a program function that writes its parameters, reached through a value, is a function value of unknown effect", () => {
    expect(messages(program([bind("l:g", v("v:input.ts#touch", fnType)), ret(call("l:g", [xs()]))]))).toHaveLength(1)
    expect(messages(program([bind("l:g", v("v:input.ts#calm", fnType)), ret(call("l:g", [xs()]))]))).toEqual([])
  })

  it("a local bound twice, or mutably, to a known value is not known", () => {
    const lambda: TsirExpr = { k: "lambda", params: [], body: { k: "lit", value: 0, type: { k: "num" }, span: span(3) }, captures: [], type: fnType, span: span(3) }
    expect(messages(program([bind("l:g", lambda), ret(call("l:g", [xs()]))]))).toEqual([])
    expect(messages(program([bind("l:g", lambda, true), ret(call("l:g", [xs()]))]))).toHaveLength(1)
    expect(messages(program([bind("l:g", lambda), bind("l:g", lambda), ret(call("l:g", [xs()]))]))).toHaveLength(1)
    // A local bound to itself never loops.
    expect(messages(program([bind("l:g", v("l:g", fnType)), ret(call("l:g", [xs()]))]))).toHaveLength(1)
  })

  it("a module constant bound to a known function value is known; one bound to a writer of its parameters is not", () => {
    const withConstant = (target: string) => {
      const p = program([ret(call("v:input.ts#alias", [xs()]))])
      ;(p.modules[0] as { constants: unknown }).constants = [{ id: "v:input.ts#alias", name: "alias", exported: false, type: fnType, value: v(target, fnType), span: span(5) }]
      return messages(p)
    }
    expect(withConstant("v:input.ts#calm")).toEqual([])
    expect(withConstant("v:input.ts#touch")).toHaveLength(1)
  })

  it("a static built-in hands its callback the contents of its collection operand: writable exactly when an element, key or value is", () => {
    const str: TsirType = { k: "str" }
    const rec: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
    const fromWith = (type: TsirType) => {
      const from: TsirExpr = { k: "extCall", ext: "x:es/ArrayConstructor#from" as never, args: [v("l:probe_a", type), v("l:probe_f", fnType)], type: arr, span: span(30) }
      const p = syntheticProgram([{ name: "probe", exported: false, params: [{ name: "a", type }, { name: "f", type: fnType }], body: [ret(from)] }])
      ;(p.modules[0] as { types: unknown }).types = [
        { k: "alias", id: "t:input.ts#Strs", name: "Strs", target: { k: "array", elem: str, readonly: true } },
        { k: "alias", id: "t:input.ts#Recs", name: "Recs", target: { k: "array", elem: rec, readonly: true } },
        { k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [], exact: true },
      ]
      return messages(p)
    }
    expect(fromWith({ k: "tuple", elems: [str, { k: "num" }], readonly: true })).toEqual([])
    expect(fromWith({ k: "tuple", elems: [str, rec], readonly: true })).toHaveLength(1)
    expect(fromWith({ k: "map", key: str, value: { k: "num" } })).toEqual([])
    expect(fromWith({ k: "map", key: str, value: rec })).toHaveLength(1)
    expect(fromWith({ k: "map", key: rec, value: str })).toHaveLength(1)
    expect(fromWith({ k: "set", elem: str })).toEqual([])
    expect(fromWith({ k: "option", some: { k: "set", elem: str }, none: "undef" })).toEqual([])
    expect(fromWith({ k: "option", some: { k: "set", elem: rec }, none: "undef" })).toHaveLength(1)
    expect(fromWith({ k: "ref", decl: "t:input.ts#Strs" as never })).toEqual([])
    expect(fromWith({ k: "ref", decl: "t:input.ts#Recs" as never })).toHaveLength(1)
    // A record, a library or an opaque type: what it iterates is not known, so it is writable.
    expect(fromWith(rec)).toHaveLength(1)
    expect(fromWith({ k: "lib", model: "lib:es/Iterable#type" as never, args: [str] })).toHaveLength(1)
  })

  it("a callee that names a declaration the program no longer holds is not this rule's (its caller is TSL-E217)", () => {
    expect(messages(program([ret(call("v:input.ts#gone", [xs()]))]))).toEqual([])
  })

  it("a primitive, an option of one, a function and an enum hold no writable slot; a record, an array and an unknown type do", () => {
    const withParam = (type: TsirType) =>
      messages(syntheticProgram([{ name: "probe", exported: false, params: [{ name: "a", type }, { name: "f", type: fnType }], body: [ret(call("l:probe_f", [v("l:probe_a", type)]))] }]))
    expect(withParam({ k: "num" })).toEqual([])
    expect(withParam({ k: "option", some: { k: "str" }, none: "undef" })).toEqual([])
    expect(withParam(fnType)).toEqual([])
    expect(withParam(arr)).toHaveLength(1)
    expect(withParam({ k: "option", some: arr, none: "undef" })).toHaveLength(1)
    expect(withParam({ k: "ref", decl: "t:input.ts#Unknown" as never })).toHaveLength(1)
  })

  it("a type is resolved through its declaration: an enum, a typeofUnion and an alias of a primitive hold nothing writable, a record and a tagged union do", () => {
    const decls = [
      { k: "enum", id: "t:input.ts#Color", name: "Color", members: [] },
      { k: "typeofUnion", id: "t:input.ts#SN", name: "SN", members: [{ k: "str" }, { k: "num" }] },
      { k: "union", id: "t:input.ts#Shape", name: "Shape", tagField: "kind", variants: [{ tag: "a", record: "t:input.ts#Rec" }] },
      { k: "alias", id: "t:input.ts#SNs", name: "SNs", typeParams: [], target: { k: "array", elem: { k: "ref", decl: "t:input.ts#SN" }, readonly: false } },
      { k: "alias", id: "t:input.ts#Name", name: "Name", typeParams: [], target: { k: "str" } },
      { k: "alias", id: "t:input.ts#Names", name: "Names", typeParams: [], target: arr },
      { k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [], exact: true },
    ]
    const withRef = (decl: string) => {
      const type: TsirType = { k: "ref", decl: decl as never }
      const p = syntheticProgram([{ name: "probe", exported: false, params: [{ name: "a", type }, { name: "f", type: fnType }], body: [ret(call("l:probe_f", [v("l:probe_a", type)]))] }])
      ;(p.modules[0] as { types: unknown }).types = decls
      return messages(p)
    }
    expect(withRef("t:input.ts#Color")).toEqual([])
    expect(withRef("t:input.ts#SN")).toEqual([])
    expect(withRef("t:input.ts#Shape")).toHaveLength(1)
    // An array of `SN` holds writable slots (its elements), unlike an `SN`.
    expect(withRef("t:input.ts#SNs")).toHaveLength(1)
    expect(withRef("t:input.ts#Name")).toEqual([])
    expect(withRef("t:input.ts#Names")).toHaveLength(1)
    expect(withRef("t:input.ts#Rec")).toHaveLength(1)
  })
})

/** T-P3-17: the external contract, from the registry entry to the TSIR external record to R-External. */
describe("contracted externals (T-P3-17)", () => {
  it("every `contract*` declaration is listed in both tables", () => {
    expect(Object.keys(CONTRACTED).every((name) => name in EXPECTED)).toBe(true)
    expect(Object.keys(EXPECTED).filter((name) => name.startsWith("contract")).sort()).toEqual(Object.keys(CONTRACTED).sort())
  })

  it("the lowering copies the registry entry's contract onto the external record of its origin, and only there", async () => {
    const contractOf = (result: ExtractResult) =>
      new Map(result.program.modules.flatMap((m) => m.externals).map((e) => [e.id as string, e.contract] as const))
    const plain = contractOf(await extracted())
    const contracted = contractOf(await extracted(false, true))
    for (const entry of CONTRACTS) {
      const id = `x:${entry.id.slice("pkg:".length)}`
      expect(plain.has(id), id).toBe(true)
      expect(plain.get(id), id).toBeUndefined()
      expect(contracted.get(id), id).toEqual(entry.contract)
    }
    // An origin without a registry contract stays uncontracted in the contracted extraction.
    expect(contracted.has("x:tsl-probe/tsl-probe#sink")).toBe(true)
    expect(contracted.get("x:tsl-probe/tsl-probe#sink")).toBeUndefined()
  })

  it("the contracted modules are valid tsir/0.9 modules: each decodes under the strict codec to itself", async () => {
    const { program } = await extracted(true, true)
    expect(program.schemaVersion).toBe(SCHEMA_VERSION)
    for (const module of program.modules) expect(decodeTsirModule(SCHEMA_VERSION, JSON.parse(JSON.stringify(module)))).toEqual(module)
    // An external leaves the module with its last caller, so only `fill` and `keep` (`contractFillFresh`, `contractKeepFresh`) are there.
    expect(program.modules.flatMap((m) => m.externals).filter((e) => e.contract !== undefined)).toHaveLength(2)
  })

  it.each(Object.entries(EXPECTED_CONTRACTED))("%s (contracted registry, findings)", async (name, fragments) => {
    const { program } = await extracted(false, true)
    const found = externalHandOffViolations(program).filter((v) => nameOf(v.decl) === name)
    if (fragments === null) {
      expect(found.map((v) => v.message)).toEqual([])
      return
    }
    expect(found, name).toHaveLength(1)
    expect(found[0]?.code).toBe("TSL-E309")
    for (const fragment of fragments) expect(found[0]?.message, name).toContain(fragment)
  })

  it.each(Object.entries(CONTRACTED))("%s (contracted registry, through extraction)", async (name, fragments) => {
    const { outcomes, program } = await extracted(true, true)
    const outcome = outcomes.find((o) => nameOf(o.decl) === name)
    const kept = program.modules.some((m) => m.functions.some((d) => nameOf(d.id) === name))
    if (fragments === null) {
      expect(outcome, name).toMatchObject(LOSSY.has(name) ? { status: "refused", codes: ["TSL-E214"] } : { status: "extracted", codes: [] })
      expect(kept, name).toBe(!LOSSY.has(name))
      return
    }
    expect(outcome, name).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
    expect(kept, name).toBe(false)
    const located = program.diagnostics.find((d) => d.category === "error" && d.code === "TSL-E309" && d.message.includes(name))
    for (const fragment of fragments) expect(located?.message, name).toContain(fragment)
  })

  it("acceptance: a contracted external with `modifies: []` handed a parameter record is no TSL-E309, which it is uncontracted", async () => {
    const outcomeOf = async (contracted: boolean) => (await extracted(true, contracted)).outcomes.find((o) => nameOf(o.decl) === "contractPeekParam")
    expect(await outcomeOf(true)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(await outcomeOf(false)).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
  })
})

describe("the registry accepts a contract only where an external can carry it (T-P3-17)", () => {
  const entry = (fields: Partial<LibraryModelEntry>): LibraryModelEntry => ({ id: `${PROBE}peek`, kind: "fn", status: "opaque", contract: { modifies: [], captures: [] }, ...fields })

  it("an opaque package entry in its one spelling is accepted, and `get` returns its contract", () => {
    const registry = new LibraryRegistry([entry({ contract: { modifies: ["receiver", 0, 2], captures: [1] } })])
    expect(registry.get(`${PROBE}peek`)?.contract).toEqual({ modifies: ["receiver", 0, 2], captures: [1] })
  })

  it.each(["modelled", "block-owner", "adapter"] as const)("a contract on a %s entry is refused (its calls are no opaque external)", (status) => {
    expect(() => new LibraryRegistry([entry({ status })])).toThrow(new RegExp(`a contract belongs only on an opaque entry .* not on a ${status} one`))
  })

  it("a contract on an ES built-in is refused (the catalogue's writes fact is exact)", () => {
    expect(() => new LibraryRegistry([entry({ id: "lib:es/Array#prototype.push" })])).toThrow(/an ES built-in carries no contract/)
  })

  it("a contract out of its one spelling is refused, naming the list", () => {
    expect(() => new LibraryRegistry([entry({ contract: { modifies: [1, 0], captures: [] } })])).toThrow(/library model pkg:tsl-probe\/tsl-probe#peek: the contract's `modifies` places must be distinct and in place order/)
    expect(() => new LibraryRegistry([entry({ contract: { modifies: [], captures: [0, "receiver"] } })])).toThrow(/the contract's `captures` places/)
  })

  it("an entry without a contract is unchanged", () => {
    expect(new LibraryRegistry([{ id: `${PROBE}peek`, kind: "fn", status: "modelled" }]).get(`${PROBE}peek`)?.contract).toBeUndefined()
  })
})

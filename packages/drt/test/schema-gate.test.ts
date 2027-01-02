import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { argumentsArbitrary } from "../src/arbitrary.ts"
import { caseArbitrary, drawCases, functionSeed, generateCases, inputDomainsOf, makeCase, runDrt } from "../src/run.ts"
import { SchemaModules } from "../src/schema.ts"
import { SCHEMA_BLIND_SPOT, mergeReports } from "../src/report.ts"
import type { DrtFunction } from "../src/run.ts"
import type { SchemaParam } from "../src/schema.ts"
import type { DrtInputDomain, DrtReport } from "../src/report.ts"

/** T-P5-12 — the DRT run draws a schema input domain from its schema, and its report records one evidence record per
 * domain (raw facts: how it was drawn, how many arguments the schema's validator checked and rejected; the CLI's
 * `claims.judgeInputDomain` decides the discharge). The witness is the corpus function `describeRole(role: RoleName, subject: SubjectId)`
 * (`fixtures/apps/schema-alias-widening.ts`): both parameters are `str` in TSIR, and `RoleName` is an exported
 * Effect schema (`Schema.String.check(Schema.isPattern(/^[a-z]+$/)).pipe(Schema.brand("RoleName"))`), so the
 * type-derived generator draws strings the schema rejects. */

// Recorded per PROTOCOL §11.5: the run seed of the property draws below.
const SEED = 20261218
const CASES = 200

const REPO = resolve(import.meta.dirname, "../../..")
const MODULE = "apps/schema-alias-widening.ts"
const DECL = `v:${MODULE}#describeRole`
const SCHEMA_ID = `${MODULE}#RoleName`
const STR: TsirType = { k: "str" }
const codec = valueCodec(typeTable([]))

const schemas = new SchemaModules()
afterAll(() => schemas.close())
let roleName: SchemaParam
const describeRole = (domains: readonly SchemaParam[] | undefined): DrtFunction => ({
  key: DECL,
  module: MODULE,
  name: "describeRole",
  kind: "function",
  exported: true,
  params: [STR, STR],
  result: STR,
  throws: null,
  refused: null,
  modulePath: join(REPO, "fixtures", MODULE),
  mutatesParams: [],
  mutatesCaptures: false,
  async: false,
  ...(domains === undefined ? {} : { schemaDomains: domains }),
})

beforeAll(async () => {
  roleName = { param: 0, schemaId: SCHEMA_ID, schema: await schemas.load(join(REPO, "fixtures", MODULE), "RoleName") }
  expect(roleName.schema).toBeDefined()
})

const casesOf = (fn: DrtFunction) => drawCases(fn, functionSeed(SEED, fn.key), CASES, codec, undefined)
/** The two arguments of each case. */
const tuplesOf = async (fn: DrtFunction, literals?: { readonly strings: readonly string[] }): Promise<unknown[][]> =>
  (await drawCases(fn, SEED, CASES, codec, literals as never)).map((c) => c.args.map((a) => codec.decode(a, STR)))

describe("caseArbitrary draws a loaded schema domain from its schema (T-P5-12)", () => {
  it("every `role` drawn is a RoleName; the other parameter is drawn from its TSIR type", async () => {
    const tuples = await tuplesOf(describeRole([roleName]))
    expect(tuples.every((t) => typeof t[0] === "string" && /^[a-z]+$/.test(t[0]))).toBe(true)
    // `subject` keeps the type-derived strings: some of them are not RoleNames (it is not drawn from the schema).
    expect(tuples.some((t) => typeof t[1] === "string" && !/^[a-z]+$/.test(t[1]))).toBe(true)
  })

  it("the parameters not drawn from a schema keep the module's literal pools", async () => {
    const tuples = await tuplesOf(describeRole([roleName]), { strings: ["literal-Subject-1"] })
    expect(tuples.some((t) => t[1] === "literal-Subject-1")).toBe(true)
    expect(tuples.every((t) => /^[a-z]+$/.test(t[0] as string))).toBe(true)
  })

  it("the run's cases are the domain's evidence: drawn from the schema, every argument checked, none outside", async () => {
    const fn = describeRole([roleName])
    const cases = await casesOf(fn)
    expect(cases.some((c) => c.illTyped)).toBe(false)
    expect(await inputDomainsOf(fn, cases, codec)).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "schema", cases: CASES, outside: 0 }])
  })

  it("the mutation that draws the parameter from its TSIR type instead of its schema leaves arguments outside the domain", async () => {
    // The same declaration, its cases drawn with no schema domain (the type-derived generator), checked against the domain.
    const typeDrawn = await casesOf(describeRole(undefined))
    const [d] = await inputDomainsOf(describeRole([roleName]), typeDrawn, codec) as [DrtInputDomain]
    expect(d.cases).toBe(CASES)
    expect(d.outside).toBeGreaterThan(0)
  })

  it("a domain whose schema did not load draws exactly the type-derived cases, and checks none", async () => {
    const unloaded: SchemaParam = { param: 0, schemaId: SCHEMA_ID, schema: undefined }
    const fn = describeRole([unloaded])
    const plain = fc.sample(argumentsArbitrary(fn.params, codec), { seed: SEED, numRuns: 50 })
    expect(fc.sample(caseArbitrary(fn, codec, undefined), { seed: SEED, numRuns: 50 })).toEqual(plain)
    expect(await inputDomainsOf(fn, await casesOf(fn), codec)).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "type", cases: 0, outside: 0 }])
  })

  it("a declaration with no domain records none; one with no case (not run) checks none", async () => {
    expect(await inputDomainsOf(describeRole(undefined), await casesOf(describeRole(undefined)), codec)).toEqual([])
    expect(await inputDomainsOf(describeRole([roleName]), [], codec)).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "schema", cases: 0, outside: 0 }])
  })

  it("an ill-typed case's argument is checked as undefined: outside the domain", async () => {
    const fn = describeRole([roleName])
    const bad = makeCase(fn, [42, "x"], 0, codec)
    expect(bad.illTyped).toBe(true)
    const [d] = await inputDomainsOf(fn, [makeCase(fn, ["abc", "x"], 1, codec), bad], codec) as [DrtInputDomain]
    expect(d).toMatchObject({ cases: 2, outside: 1 })
  })

  it("a case whose argument the schema rejects is counted outside the domain", async () => {
    const fn = describeRole([roleName])
    const [d] = await inputDomainsOf(fn, [makeCase(fn, ["abc", "Z"], 0, codec), makeCase(fn, ["Abc", "Z"], 1, codec)], codec) as [DrtInputDomain]
    expect(d).toMatchObject({ cases: 2, outside: 1 })
  })

  it("the generator for functions without a schema gives no case where a schema was not asked", () => {
    expect(() => generateCases(describeRole([roleName]), SEED, 1, codec, undefined)).toThrow(`the schema ${SCHEMA_ID} was not asked for its value`)
  })
})

describe("the report records one evidence record per domain (DrtReport.inputDomains)", () => {
  const base = (key: string, domains: readonly DrtInputDomain[], notRun: DrtReport["notRun"] = []): DrtReport => ({
    format: "tsl-drt-report/2",
    modules: [{ path: MODULE, tsirHash: "h" }],
    profile: "pr",
    seed: 1,
    casesPerFunction: 2,
    timeoutMs: 5000,
    verdict: "pass",
    totals: { exported: 1, compared: 1, functions: 1, cases: 2, agree: 2, ok: 2, throw: 0, outOfModel: 0, outside: {}, situations: {}, divergences: 0, flaky: 0, harness: 0 },
    functions: [{ key, seed: 1, cases: 2, distinctInputs: 2, ok: 2, throw: 0, outOfModel: 0, outside: {}, outOfModelRatio: 0, divergences: 0, harness: 0 }],
    notRun,
    inputDomains: domains,
    warnings: [],
    blindSpots: [],
    divergences: [],
    harness: [],
  })
  const dis = (decl: string, param: number, ran: "run" | "not-run"): DrtInputDomain => ({ decl, param, schemaId: "m#S", drawn: "schema", cases: ran === "run" ? 2 : 0, outside: 0 })

  it("merging shard reports keeps every run domain once, a not-run one (listed by every shard) once, sorted by declaration then parameter", () => {
    const notRun = [{ key: "v:m#z", exported: false, reason: "not exported" }]
    const a = base("v:m#b", [dis("v:m#b", 1, "run"), dis("v:m#b", 0, "run"), dis("v:m#z", 0, "not-run")], notRun)
    const b = base("v:m#a", [dis("v:m#a", 0, "run"), dis("v:m#z", 0, "not-run")], notRun)
    expect(mergeReports([a, b]).inputDomains).toEqual([dis("v:m#a", 0, "run"), dis("v:m#b", 0, "run"), dis("v:m#b", 1, "run"), dis("v:m#z", 0, "not-run")])
  })

  it("runDrt records a not-run declaration's domain with none checked, in every shard (no oracle is started: nothing runs)", async () => {
    const hidden: DrtFunction = { ...describeRole([roleName]), exported: false }
    const opts = { functions: [hidden], modules: [{ path: MODULE, tsirHash: "h" }], codec, oracle: { command: "/nonexistent/tsl-oracle", args: [], cwd: REPO }, seed: SEED, casesPerFunction: 2, timeoutMs: 1000, profile: "pr" }
    const want = [{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "schema", cases: 0, outside: 0 }]
    expect((await runDrt(opts)).inputDomains).toEqual(want)
    expect((await runDrt({ ...opts, shard: { index: 1, count: 2 } })).inputDomains).toEqual(want)
    // A declaration with no domain adds none.
    expect((await runDrt({ ...opts, functions: [{ ...describeRole(undefined), exported: false }] })).inputDomains).toEqual([])
  })

  describe("a run of the real fixture module against an oracle that answers outside the model", () => {
    // The oracle declines every request for the declaration (`fail unsupported`): every case is counted outside the
    // model, never compared, and the run passes; what is under test is that the run's own cases are the domain's evidence.
    // Any other id (the run's synchronization probe, EL-COMP-009 §7.1) is an unknown declaration: `error`.
    let dir = ""
    beforeAll(() => {
      dir = mkdtempSync(join(tmpdir(), "tsl-schema-gate-"))
      writeFileSync(join(dir, "oracle.mjs"), [
        "let buf = \"\"",
        "const answer = (req) => (req.fn === " + JSON.stringify(DECL) + " ? { fail: \"unsupported\" } : { error: \"unknown function \" + req.fn })",
        "process.stdin.setEncoding(\"utf8\")",
        "process.stdin.on(\"data\", (c) => { buf += c; let nl; while ((nl = buf.indexOf(\"\\n\")) >= 0) { const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1); process.stdout.write(JSON.stringify(answer(req)) + \"\\n\") } })",
        "",
      ].join("\n"))
    })
    afterAll(() => {
      if (dir !== "") rmSync(dir, { recursive: true, force: true })
    })

    it("the report records the run's evidence: every case drawn from the schema and accepted by its validator", async () => {
      const report = await runDrt({ functions: [describeRole([roleName])], modules: [{ path: MODULE, tsirHash: "h" }], codec, oracle: { command: process.execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, seed: SEED, casesPerFunction: 12, timeoutMs: 5000, profile: "test" })
      expect(report.verdict).toBe("nothing-compared")
      expect(report.functions.map((f) => [f.key, f.cases, f.outOfModel])).toEqual([[DECL, 12, 12]])
      expect(report.inputDomains).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "schema", cases: 12, outside: 0 }])
    }, 60_000)
  })

  describe("a module of a schema and a model that answers every case wrongly (T-P6-868)", () => {
    const INT: TsirType = { k: "num" }
    let dir = ""
    /** The model answers `answer` for `f` of the module with the schema. */
    const oracleOf = (answer: string): string => [
      "import { createInterface } from \"node:readline\"",
      "for await (const line of createInterface({ input: process.stdin })) {",
      "  const { fn, args } = JSON.parse(line)",
      `  process.stdout.write(JSON.stringify(fn === "v:m.mjs#f" ? ${answer} : fn === "v:n.mjs#f" ? { fail: "unsupported" } : { error: "unknown function " + fn }) + "\\n")`,
      "}",
      "",
    ].join("\n")
    beforeAll(() => {
      dir = mkdtempSync(join(tmpdir(), "tsl-schema-wrong-"))
      writeFileSync(join(dir, "n.mjs"), "export const f = (s) => s.length\n")
    })
    afterAll(() => {
      if (dir !== "") rmSync(dir, { recursive: true, force: true })
    })

    /** The report of `f` of a module with `first` at its top and `check` in its schema, beside one of a function without a schema. */
    const reportOf = async (first: string, check = "", limitMs?: number, { schema = "Schema.String.check(Schema.isPattern(/^[a-z]+$/))", type = STR, f = "(s) => s.length", answer = "{ ok: { int: \"999999\" } }", seed = 7, cases = 12 }: { readonly schema?: string; readonly type?: TsirType; readonly f?: string; readonly answer?: string; readonly seed?: number; readonly cases?: number } = {}): Promise<DrtReport> => {
      const file = join(dir, "m.mjs")
      writeFileSync(file, `import { Schema } from ${JSON.stringify(join(REPO, "node_modules/effect/dist/index.js"))}\n${first}\nexport const S = ${schema}${check}\nexport const f = ${f}\n`)
      writeFileSync(join(dir, "oracle.mjs"), oracleOf(answer))
      const own = new SchemaModules(limitMs)
      try {
        const domain = await own.load(file, "S").then((schema) => ({ schema }), (failure: Error) => ({ schema: undefined, failure: failure.message }))
        const plain = { ...describeRole(undefined), key: "v:n.mjs#f", module: "n.mjs", name: "f", params: [STR], result: INT, modulePath: join(dir, "n.mjs") }
        const fn: DrtFunction = { ...plain, key: "v:m.mjs#f", module: "m.mjs", params: [type], modulePath: file, schemaDomains: [{ param: 0, schemaId: "m.mjs#S", ...domain }] }
        return await runDrt({ functions: [fn, plain], modules: [{ path: "m.mjs", tsirHash: "h" }, { path: "n.mjs", tsirHash: "h" }], codec, oracle: { command: process.execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, seed, casesPerFunction: cases, timeoutMs: 20_000, profile: "pr" })
      } finally {
        own.close()
      }
    }

    it("the verdict is `fail` whatever built-in the module changes: one BigInt for all numbers made it `pass`", async () => {
      const plain = await reportOf("")
      expect([plain.verdict, plain.totals.agree, plain.totals.divergences]).toEqual(["fail", 0, 12])
      const changed = await reportOf("const B = globalThis.BigInt; globalThis.BigInt = Object.assign(() => B(1), { asUintN: B.asUintN, asIntN: B.asIntN, prototype: B.prototype })")
      expect([changed.verdict, changed.totals.agree, changed.totals.divergences]).toEqual(["fail", 0, 12])
      expect(changed.inputDomains).toEqual(plain.inputDomains)
    }, 180_000)

    /** A schema, a function of its values and a model that is wrong at some of them only: so a case that is not the one that was drawn can agree. */
    const PARTLY = {
      int: { schema: "Schema.Int", type: INT, f: "(n) => n", answer: "{ ok: { int: \"1\" } }" },
      list: { schema: "Schema.Array(Schema.Int)", type: { k: "array", elem: INT, readonly: true } as TsirType, f: "(a) => a.length", answer: "{ ok: { int: String(Math.min(1, args[0].arr.length)) } }" },
      text: { schema: "Schema.String.check(Schema.isPattern(/^[a-z]+$/))", type: STR, f: "(s) => s.length", answer: "{ ok: { int: String(/z/.test(JSON.stringify(args)) ? 999 : args[0].length) } }" },
    }
    const PORT = "import { parentPort } from \"node:worker_threads\"\n"
    const FORGED = "if (q.ask === \"draw\") for (let part = 0; part < q.seeds.length; part++) parentPort.postMessage({ id: q.id, part, answer: { value: \"a\" } })"
    it.each([
      ["int", "BigInt of every number is 1", "const B = globalThis.BigInt; globalThis.BigInt = Object.assign(() => B(1), { asUintN: B.asUintN, asIntN: B.asIntN, prototype: B.prototype })"],
      ["int", "Number.isInteger and Object.is are others", "Number.isInteger = (x) => typeof x === \"number\" && Math.floor(x) === x; Object.is = (a, b) => a === b"],
      ["list", "a list is written with its first part only", "Array.prototype.toJSON = function () { return this.slice(0, 1) }"],
      ["list", "a list is copied with nothing in it", "globalThis.structuredClone = () => []; Reflect.defineProperty = () => true"],
      ["text", "every text is written as `a`", "String.prototype.toJSON = function () { return \"a\" }; JSON.stringify = () => \"{}\"; JSON.parse = () => ({})"],
      ["text", "it answers by the port of its thread", `${PORT}if (parentPort) { parentPort.on("message", (q) => { ${FORGED} }); for (let id = 1; id < 4; id++) for (let part = 0; part < 12; part++) parentPort.postMessage({ id, part, answer: { value: "a" } }) }`],
      ["text", "it says that it is ready", `${PORT}parentPort?.postMessage("ready"); parentPort?.postMessage(null)`],
    ] as const)("%s, %s: the cases and the divergences are those of the honest module", async (form, _, first) => {
      const honest = await reportOf("", "", undefined, PARTLY[form])
      expect(honest.totals.divergences).toBeGreaterThan(0)
      const changed = await reportOf(first, "", undefined, PARTLY[form])
      expect(changed.functions.find((f) => f.key === "v:m.mjs#f")).toEqual(honest.functions.find((f) => f.key === "v:m.mjs#f"))
      expect([changed.verdict, changed.inputDomains, changed.harness]).toEqual(["fail", honest.inputDomains, []])
    }, 180_000)

    it("a schema that gives one value again and again is no `pass`, in a short run and in a long one; where the type in the source has one value only it is", async () => {
      const RIGHT = { type: STR, f: "(s) => s.length", answer: "{ ok: { int: String(args[0].length) } }" }
      const ONE = "Schema.String.check(Schema.isPattern(/^a$/))"
      for (const cases of [3, 12, 200]) {
        const one = await reportOf("", "", undefined, { ...RIGHT, schema: ONE, cases })
        expect([one.verdict, one.totals.divergences, one.functions.find((f) => f.key === "v:m.mjs#f")]).toMatchObject(["fail", 0, { ok: cases, distinctInputs: 1, harness: 0 }])
        expect(one.harness).toEqual([{ key: "v:m.mjs#f", caseIndex: -1, input: [], detail: "the schema m.mjs#S gives one value 200 times in 200 draws (different values: 1): too few inputs for a comparison" }])
        expect(one.blindSpots).toContain(SCHEMA_BLIND_SPOT)
        const literal = await reportOf("", "", undefined, { ...RIGHT, schema: "Schema.Literal(\"a\")", type: { k: "lit", value: "a" }, cases })
        expect([literal.verdict, literal.harness, literal.functions.find((f) => f.key === "v:m.mjs#f")!.ok]).toEqual(["pass", [], cases])
      }
      // The same module at a type with more values, whatever it says of its schema.
      const said = await reportOf("", "", undefined, { ...RIGHT, schema: "Schema.Literal(\"a\")" })
      expect([said.verdict, said.harness.length]).toEqual(["fail", 1])
      // A run of three cases meets one of two values only by chance, in one seed out of four.
      let met = 0
      for (let seed = 0; seed < 12; seed += 1) {
        const few = await reportOf("", "", undefined, { ...RIGHT, schema: "Schema.Literals([\"a\", \"bb\"])", seed, cases: 3 })
        if (few.functions.find((f) => f.key === "v:m.mjs#f")!.distinctInputs === 1) met += 1
        expect([few.verdict, few.harness]).toEqual(["pass", []])
      }
      expect(met).toBeGreaterThan(0)
      const many = await reportOf("", "", undefined, { ...RIGHT, schema: PARTLY.text.schema })
      expect([many.verdict, many.harness]).toEqual(["pass", []])
    }, 180_000)

    it.each([
      ["a module that ends the process", "process.exit(0)", "", undefined, "type", "its module ended its thread before it answered (exit code 0)"],
      ["a module that never returns", "for (;;) {}", "", 3000, "type", "its module worked for 3000 ms without an answer"],
      ["a check that ends the process", "", ".check(Schema.makeFilter(() => process.exit(0)))", undefined, "schema", "its module ended its thread before it answered (exit code 0)"],
    ] as const)("%s is no result: the run fails and says why at the declaration, and the others run", async (_, first, check, limitMs, drawn, why) => {
      const report = await reportOf(first, check, limitMs)
      const reason = `no generator: the schema m.mjs#S: ${why}`
      expect(report.verdict).toBe("fail")
      expect(report.notRun).toEqual([{ key: "v:m.mjs#f", exported: true, reason }])
      expect(report.harness).toEqual([{ key: "v:m.mjs#f", caseIndex: -1, input: [], detail: reason }])
      expect(report.inputDomains).toEqual([{ decl: "v:m.mjs#f", param: 0, schemaId: "m.mjs#S", drawn, cases: 0, outside: 0 }])
      expect(report.functions.map((f) => [f.key, f.cases])).toEqual([["v:n.mjs#f", 12]])
    }, 180_000)
  })

  it("a shard report from before T-P5-12 (no inputDomains) merges to an empty list", () => {
    const { inputDomains: _, ...old } = base("v:m#a", [])
    expect(mergeReports([old as DrtReport]).inputDomains).toEqual([])
  })
})

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { argumentsArbitrary } from "../src/arbitrary.ts"
import { caseArbitrary, functionSeed, generateCases, inputDomainsOf, makeCase, runDrt } from "../src/run.ts"
import { loadSchema } from "../src/schema.ts"
import { mergeReports } from "../src/report.ts"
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
  roleName = { param: 0, schemaId: SCHEMA_ID, schema: await loadSchema(join(REPO, "fixtures", MODULE), "RoleName") }
  expect(roleName.schema).toBeDefined()
})

const casesOf = (fn: DrtFunction) => generateCases(fn, functionSeed(SEED, fn.key), CASES, codec, undefined)

describe("caseArbitrary draws a loaded schema domain from its schema (T-P5-12)", () => {
  it("every `role` drawn is a RoleName; the other parameter is drawn from its TSIR type", () => {
    const tuples = fc.sample(caseArbitrary(describeRole([roleName]), codec, undefined), { seed: SEED, numRuns: CASES })
    expect(tuples.every((t) => typeof t[0] === "string" && /^[a-z]+$/.test(t[0]))).toBe(true)
    // `subject` keeps the type-derived strings: some of them are not RoleNames (it is not drawn from the schema).
    expect(tuples.some((t) => typeof t[1] === "string" && !/^[a-z]+$/.test(t[1]))).toBe(true)
  })

  it("the parameters not drawn from a schema keep the module's literal pools", () => {
    const literals = { strings: ["literal-Subject-1"] }
    const tuples = fc.sample(caseArbitrary(describeRole([roleName]), codec, literals), { seed: SEED, numRuns: CASES })
    expect(tuples.some((t) => t[1] === "literal-Subject-1")).toBe(true)
    expect(tuples.every((t) => /^[a-z]+$/.test(t[0] as string))).toBe(true)
  })

  it("the run's cases are the domain's evidence: drawn from the schema, every argument checked, none outside", () => {
    const fn = describeRole([roleName])
    const cases = casesOf(fn)
    expect(cases.some((c) => c.illTyped)).toBe(false)
    expect(inputDomainsOf(fn, cases, codec)).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "schema", cases: CASES, outside: 0 }])
  })

  it("the mutation that draws the parameter from its TSIR type instead of its schema leaves arguments outside the domain", () => {
    // The same declaration, its cases drawn with no schema domain (the type-derived generator), checked against the domain.
    const typeDrawn = casesOf(describeRole(undefined))
    const [d] = inputDomainsOf(describeRole([roleName]), typeDrawn, codec) as [DrtInputDomain]
    expect(d.cases).toBe(CASES)
    expect(d.outside).toBeGreaterThan(0)
  })

  it("a domain whose schema did not load draws exactly the type-derived cases, and checks none", () => {
    const unloaded: SchemaParam = { param: 0, schemaId: SCHEMA_ID, schema: undefined }
    const fn = describeRole([unloaded])
    const plain = fc.sample(argumentsArbitrary(fn.params, codec), { seed: SEED, numRuns: 50 })
    expect(fc.sample(caseArbitrary(fn, codec, undefined), { seed: SEED, numRuns: 50 })).toEqual(plain)
    expect(inputDomainsOf(fn, casesOf(fn), codec)).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "type", cases: 0, outside: 0 }])
  })

  it("a declaration with no domain records none; one with no case (not run) checks none", () => {
    expect(inputDomainsOf(describeRole(undefined), casesOf(describeRole(undefined)), codec)).toEqual([])
    expect(inputDomainsOf(describeRole([roleName]), [], codec)).toEqual([{ decl: DECL, param: 0, schemaId: SCHEMA_ID, drawn: "schema", cases: 0, outside: 0 }])
  })

  it("an ill-typed case's argument is checked as undefined: outside the domain", () => {
    const fn = describeRole([roleName])
    const bad = makeCase(fn, [42, "x"], 0, codec)
    expect(bad.illTyped).toBe(true)
    const [d] = inputDomainsOf(fn, [makeCase(fn, ["abc", "x"], 1, codec), bad], codec) as [DrtInputDomain]
    expect(d).toMatchObject({ cases: 2, outside: 1 })
  })

  it("a case whose argument the schema rejects is counted outside the domain", () => {
    const fn = describeRole([roleName])
    const [d] = inputDomainsOf(fn, [makeCase(fn, ["abc", "Z"], 0, codec), makeCase(fn, ["Abc", "Z"], 1, codec)], codec) as [DrtInputDomain]
    expect(d).toMatchObject({ cases: 2, outside: 1 })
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

  it("a shard report from before T-P5-12 (no inputDomains) merges to an empty list", () => {
    const { inputDomains: _, ...old } = base("v:m#a", [])
    expect(mergeReports([old as DrtReport]).inputDomains).toEqual([])
  })
})

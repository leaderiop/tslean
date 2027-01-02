import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { decodeGoldens, moduleHash } from "@ts-lean/tsir"
import type { GoldenManifest, TsirModule } from "@ts-lean/tsir"
import { SchemaModules } from "@ts-lean/drt"
import type { DrtFunction } from "@ts-lean/drt"
import { claimInvariants, judgeInputDomain } from "../src/claims.ts"
import type { InputDomainEvidence } from "../src/claims.ts"
import { DRT_EVIDENCE, assembleReport, inputDomainEvidence, textSummary, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"
import { runDrtCommand } from "../src/commands/drt.ts"
import { readTsirGoldens, tsirGoldenFiles } from "../src/corpus.ts"
import { withSchemaDomains } from "../src/pipeline/drt-corpus.ts"
import { realmReliance, reportDeclarations, tslC3 } from "../src/tsl-c3.ts"

/** T-P5-12 — a schema input domain from extraction to the verify report: the golden manifest records the extracted
 * functions' domains, DRT draws a loaded one from its schema, and `verify` registers each input-domain assumption
 * with its discharge, `validated` only on a passing, fresh DRT run that drew every case from the schema
 * (`judgeInputDomain`, re-judged by `claimInvariants`). The corpus witness is `describeRole(role: RoleName, …)`
 * (`fixtures/apps/schema-alias-widening.ts`, an exported `RoleName` schema), held to the committed PR report. */

const REPO = resolve(import.meta.dirname, "../../..")
const DECL = "v:apps/schema-alias-widening.ts#describeRole"
const ROLE_ID = "s:apps/schema-alias-widening.ts#describeRole.role"

type Assumption = { id: string; kind: string; level: string; decls: string[]; source: unknown; discharge?: { before: string; after: string; reason: string | null; schema: string; evidence: InputDomainEvidence | null } }
type Report = { verdict: string; assumptions: Assumption[]; declarations: { id: string; assumptions: string[] }[] }

const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((s) => ({ step: s, status: "pass", detail: "", failures: [] }))
let manifest: GoldenManifest
let modules: readonly TsirModule[]
let pin: Record<string, unknown>

const report = (drt: { readonly report: string; readonly doc: unknown } | null): Report =>
  assembleReport({ root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs", manifest, modules, maps: [], leanModules: new Map(), intro: null, drt, proofBase: REPO, proofBuild: null } as Parameters<typeof assembleReport>[0], steps) as Report

beforeAll(() => {
  ;({ manifest, modules } = readTsirGoldens(join(REPO, "fixtures/golden/tsir")))
  pin = JSON.parse(readFileSync(join(REPO, DRT_EVIDENCE), "utf8")) as Record<string, unknown>
})

const evidence = (over: Partial<InputDomainEvidence> = {}): InputDomainEvidence => ({
  report: DRT_EVIDENCE, profile: "pr", seed: 7, verdict: "pass", fresh: true, drawn: "schema", cases: 200, outside: 0, divergences: 0, harness: 0, ...over,
})

describe("judgeInputDomain: the one rule of a discharge", () => {
  it.each([
    ["no evidence", null, "no DRT report to rest on"],
    ["stale", evidence({ fresh: false }), `stale: ${DRT_EVIDENCE} tested another TSIR of the declaration's module`],
    ["a failing run", evidence({ verdict: "fail" }), `the DRT run ${DRT_EVIDENCE} did not pass`],
    ["no record", evidence({ drawn: null }), `${DRT_EVIDENCE} records no input domain of this parameter`],
    ["drawn from the TSIR type", evidence({ drawn: "type", cases: 0 }), "the run drew it from its TSIR type: the schema is not exported or not an Effect schema"],
    ["no case", evidence({ cases: 0 }), "no case was drawn from the schema"],
    ["an argument outside", evidence({ outside: 3 }), "3 of 200 arguments are outside the schema's domain"],
    ["a divergence", evidence({ divergences: 1 }), `the declaration diverged or hit the harness in ${DRT_EVIDENCE}`],
    ["a harness error", evidence({ harness: 1 }), `the declaration diverged or hit the harness in ${DRT_EVIDENCE}`],
  ] as const)("%s stays ASSUMED", (_, e, reason) => {
    expect(judgeInputDomain(e)).toEqual({ after: "ASSUMED", reason })
  })

  it("a passing, fresh run that validated every drawn case is validated", () => {
    expect(judgeInputDomain(evidence())).toEqual({ after: "validated", reason: null })
  })
})

describe("the golden manifest records the extracted functions' schema domains", () => {
  const span = { file: "apps/a.ts", start: 0, end: 1, line: 1, column: 1 }
  const dom = (decl: string, param: number) => ({ decl, fn: decl.split("#")[1]!, param, paramName: `p${param}`, schema: { module: "apps/a.ts", name: "S", exported: true }, span })
  const result = {
    program: {
      modules: [
        { path: "apps/a.ts", types: [], functions: [{ id: "v:apps/a.ts#f" }, { id: "v:apps/a.ts#g" }], constants: [], externals: [], assumptions: [] },
        { path: "other/b.ts", types: [], functions: [{ id: "v:other/b.ts#f" }], constants: [], externals: [], assumptions: [] },
      ],
      diagnostics: [],
    },
    outcomes: [],
    realmReliances: [],
    // g's two domains out of order, a refused function's (h), and an extracted one outside the prefix
    schemaDomains: [dom("v:apps/a.ts#g", 1), dom("v:apps/a.ts#h", 0), dom("v:apps/a.ts#g", 0), dom("v:other/b.ts#f", 0), dom("v:apps/a.ts#f", 0)],
  } as unknown as Parameters<typeof tsirGoldenFiles>[0]

  it("keeps only extracted in-scope functions, sorted by declaration then parameter, without the front's `fn`", () => {
    const { manifest: m } = tsirGoldenFiles(result, { prefix: "apps/", source: "s", scope: "apps" })
    expect(m.schemaDomains!.map((d) => `${d.decl}/${d.param}`)).toEqual(["v:apps/a.ts#f/0", "v:apps/a.ts#g/0", "v:apps/a.ts#g/1"])
    expect(Object.keys(m.schemaDomains![0]!)).toEqual(["decl", "param", "paramName", "schema", "span"])
  })

  it("is decoded strictly: an undeclared key or a non-index parameter is refused; a manifest without it decodes", () => {
    const goldenDir = join(REPO, "fixtures/golden/tsir")
    const read = (edit: (m: Record<string, unknown>) => void) => {
      const m = JSON.parse(readFileSync(join(goldenDir, "manifest.json"), "utf8")) as Record<string, unknown>
      edit(m)
      return () => decodeGoldens({ list: () => readdirSync(goldenDir), read: (n) => (n === "manifest.json" ? JSON.stringify(m) : readFileSync(join(goldenDir, n), "utf8")) })
    }
    expect(read(() => {})().manifest.schemaDomains).toEqual(manifest.schemaDomains)
    expect(read((m) => delete m.schemaDomains)().manifest.schemaDomains).toBeUndefined()
    expect(read((m) => delete m.receivers)().manifest.receivers).toBeUndefined()
    expect(read((m) => (m.receivers = [1]))).toThrow(/receivers\[0\]/)
    expect(read((m) => ((m.schemaDomains as Record<string, unknown>[])[0]!.extra = 1))).toThrow(/schemaDomains\[0\]: undeclared key "extra"/)
    expect(read((m) => ((m.schemaDomains as Record<string, unknown>[])[0]!.param = -1))).toThrow(/schemaDomains\[0\]\.param: not a parameter index/)
    expect(read((m) => (((m.schemaDomains as Record<string, unknown>[])[0]!.schema as Record<string, unknown>).exported = "yes"))).toThrow(/schemaDomains\[0\]\.schema\.exported: not a boolean/)
    expect(read((m) => (((m.schemaDomains as Record<string, unknown>[])[0]!.span as Record<string, unknown>).line = "x"))).toThrow(/schemaDomains\[0\]\.span\.line: not an integer/)
    expect(read((m) => delete ((m.schemaDomains as Record<string, unknown>[])[0]!.span as Record<string, unknown>).file)).toThrow(/schemaDomains\[0\]\.span/)
  })

  it("the committed corpus manifest records describeRole's exported RoleName domain", () => {
    expect(manifest.schemaDomains).toContainEqual(expect.objectContaining({ decl: DECL, param: 0, paramName: "role", schema: { module: "apps/schema-alias-widening.ts", name: "RoleName", exported: true } }))
  })
})

describe("DRT draws a loaded domain: withSchemaDomains", () => {
  const schemas = new SchemaModules()
  afterAll(() => schemas.close())
  const fn = (key: string): DrtFunction => ({ key, module: "apps/schema-alias-widening.ts", name: key.split("#")[1]!, kind: "function", exported: true, params: [], result: { k: "str" }, throws: null, refused: null, modulePath: "", mutatesParams: [], mutatesCaptures: false, async: false })

  it("loads an exported schema, leaves an unexported one unloaded, and returns a function without a domain as it was", async () => {
    const plain = fn("v:apps/schema-alias-widening.ts#other")
    const domains = manifest.schemaDomains!.filter((d) => d.decl === DECL || d.decl === "v:apps/schema-struct-widening.ts#describeSignature")
    const [role, sig, other] = await withSchemaDomains(schemas, [fn(DECL), fn("v:apps/schema-struct-widening.ts#describeSignature"), plain], domains, join(REPO, "fixtures"))
    expect(role!.schemaDomains).toHaveLength(1)
    expect(role!.schemaDomains![0]).toMatchObject({ param: 0, schemaId: "apps/schema-alias-widening.ts#RoleName" })
    expect(role!.schemaDomains![0]!.schema).toBeDefined()
    expect(sig!.schemaDomains).toEqual([{ param: 0, schemaId: "apps/schema-struct-widening.ts#Signature", schema: undefined }])
    expect(other).toBe(plain)
  })

  it("a domain the manifest records as not exported is never imported, even when the module exports the name", async () => {
    const role = manifest.schemaDomains!.find((d) => d.decl === DECL)!
    const [fnOut] = await withSchemaDomains(schemas, [fn(DECL)], [{ ...role, schema: { ...role.schema, exported: false } }], join(REPO, "fixtures"))
    expect(fnOut!.schemaDomains).toEqual([{ param: 0, schemaId: "apps/schema-alias-widening.ts#RoleName", schema: undefined }])
  })
})

describe("verify registers each input-domain assumption with its DRT discharge", () => {
  it("on the corpus and its committed PR report: describeRole's role is ASSUMED → validated, with the evidence it rests on", () => {
    const r = report({ report: DRT_EVIDENCE, doc: pin })
    expect(validateReport(r)).toEqual([])
    const role = r.assumptions.find((a) => a.id === ROLE_ID)!
    expect(role).toMatchObject({ kind: "input-domain", level: "ASSUMED", decls: [DECL], source: { file: "fixtures/apps/schema-alias-widening.ts", line: 43, column: 30 } })
    expect(role.discharge).toEqual({
      before: "ASSUMED", after: "validated", reason: null, schema: "apps/schema-alias-widening.ts#RoleName",
      evidence: { report: DRT_EVIDENCE, profile: "pr", seed: pin.seed, verdict: "pass", fresh: true, drawn: "schema", cases: 200, outside: 0, divergences: 0, harness: 0 },
    })
    expect(r.declarations.find((d) => d.id === DECL)!.assumptions).toContain(ROLE_ID)
    // Every recorded domain is registered; the unexported schemas stay ASSUMED with the DRT run's reason.
    const domains = r.assumptions.filter((a) => a.kind === "input-domain")
    expect(domains.map((a) => a.id)).toHaveLength(manifest.schemaDomains!.length)
    for (const a of domains.filter((x) => x.id !== ROLE_ID)) expect(a.discharge).toMatchObject({ after: "ASSUMED", reason: "the run drew it from its TSIR type: the schema is not exported or not an Effect schema" })
  })

  it("with no DRT evidence (a project's run) every domain stays ASSUMED", () => {
    const r = report(null)
    expect(validateReport(r)).toEqual([])
    expect(r.assumptions.find((a) => a.id === ROLE_ID)!.discharge).toMatchObject({ after: "ASSUMED", reason: "no DRT report to rest on", evidence: null })
  })

  it("a domain of a declaration the front end refused, or of one with no row, registers nothing", () => {
    const role = manifest.schemaDomains!.find((d) => d.decl === DECL)!
    const refused = manifest.refused.find((r) => r.decl.startsWith("v:apps/schema-alias-widening.ts#"))!
    const saved = manifest
    manifest = { ...saved, schemaDomains: [{ ...role, decl: refused.decl, paramName: "r" }, { ...role, decl: "v:apps/none.ts#f", paramName: "n" }] }
    try {
      expect(report(null).assumptions.filter((a) => a.kind === "input-domain")).toEqual([])
    } finally {
      manifest = saved
    }
  })

  it("a pin that tested another TSIR of the module is stale: ASSUMED", () => {
    const stale = { ...pin, modules: (pin.modules as { path: string; tsirHash: string }[]).map((m) => (m.path === "apps/schema-alias-widening.ts" ? { ...m, tsirHash: "0".repeat(64) } : m)) }
    expect(report({ report: DRT_EVIDENCE, doc: stale }).assumptions.find((a) => a.id === ROLE_ID)!.discharge).toMatchObject({ after: "ASSUMED", reason: expect.stringMatching(/^stale: /) })
  })

  it("inputDomainEvidence reads the pin: fresh against the verified module hash; not a DRT report → null", () => {
    const mod = modules.find((m) => m.path === "apps/schema-alias-widening.ts")!
    const e = inputDomainEvidence(DRT_EVIDENCE, pin, { decl: DECL, param: 0 }, { path: mod.path, tsirHash: moduleHash(mod) })
    expect(e).toMatchObject({ fresh: true, drawn: "schema", cases: 200, outside: 0 })
    expect(judgeInputDomain(e)).toEqual({ after: "validated", reason: null })
    expect(inputDomainEvidence(DRT_EVIDENCE, pin, { decl: DECL, param: 1 }, { path: mod.path, tsirHash: moduleHash(mod) })).toMatchObject({ drawn: null, cases: 0 })
    expect(inputDomainEvidence(DRT_EVIDENCE, { format: "tsl-drt-report/0", modules: [], functions: [] }, { decl: DECL, param: 0 }, { path: mod.path, tsirHash: "h" })).toBeNull()
  })

  it("claimInvariants re-judges every discharge: a forged validated, a missing discharge, a discharge on another kind", () => {
    const r = report({ report: DRT_EVIDENCE, doc: pin })
    const at = (id: string): number => r.assumptions.findIndex((a) => a.id === id)
    const forged = structuredClone(r)
    const sig = at("s:apps/schema-struct-widening.ts#describeSignature.s")
    forged.assumptions[sig]!.discharge = { ...forged.assumptions[sig]!.discharge!, after: "validated", reason: null }
    expect(claimInvariants(forged)).toContainEqual(expect.stringMatching(new RegExp(`^assumptions\\[${sig}\\]\\.discharge: recorded "validated" \\(null\\), re-judged ASSUMED`)))
    const tampered = structuredClone(r)
    ;(tampered.assumptions[at(ROLE_ID)]!.discharge!.evidence as unknown as Record<string, unknown>).outside = 1
    expect(claimInvariants(tampered)).toContainEqual(expect.stringMatching(/discharge: recorded "validated" \(null\), re-judged ASSUMED \("1 of 200 arguments are outside the schema's domain"\)/))
    const reasoned = structuredClone(r)
    reasoned.assumptions[sig]!.discharge!.reason = "another reason"
    expect(claimInvariants(reasoned)).toContainEqual(expect.stringMatching(new RegExp(`^assumptions\\[${sig}\\]\\.discharge: recorded "ASSUMED" \\("another reason"\\), re-judged ASSUMED`)))
    const dropped = structuredClone(r)
    delete dropped.assumptions[at(ROLE_ID)]!.discharge
    expect(claimInvariants(dropped)).toContain(`assumptions[${at(ROLE_ID)}]: an input-domain entry without a discharge`)
    const other = structuredClone(r)
    const realm = other.assumptions.findIndex((a) => a.kind === "realm")
    other.assumptions[realm]!.discharge = r.assumptions[at(ROLE_ID)]!.discharge!
    expect(claimInvariants(other)).toContain(`assumptions[${realm}]: a realm entry carries a discharge (only input-domain entries are discharged)`)
    const before = structuredClone(r)
    before.assumptions[at(ROLE_ID)]!.discharge!.before = "validated"
    expect(claimInvariants(before)).toContain(`assumptions[${at(ROLE_ID)}].discharge.before: "validated", not ASSUMED`)
    const broken = structuredClone(r)
    ;(broken.assumptions[at(ROLE_ID)]!.discharge!.evidence as unknown as Record<string, unknown>).fresh = "yes"
    expect(claimInvariants(broken)).toContain(`assumptions[${at(ROLE_ID)}].discharge.evidence: fresh is not a boolean`)
    // every field of the evidence record is shape-checked: drawn, a string key (verdict) and a number key (cases)
    const malformed = (k: string, v: unknown): readonly string[] => {
      const m = structuredClone(r)
      ;(m.assumptions[at(ROLE_ID)]!.discharge!.evidence as unknown as Record<string, unknown>)[k] = v
      return claimInvariants(m)
    }
    expect(malformed("drawn", "bogus")).toContain(`assumptions[${at(ROLE_ID)}].discharge.evidence: drawn is not schema, type or null`)
    expect(malformed("verdict", 1)).toContain(`assumptions[${at(ROLE_ID)}].discharge.evidence: verdict is not a string`)
    expect(malformed("cases", "200")).toContain(`assumptions[${at(ROLE_ID)}].discharge.evidence: cases is not a number`)
    expect(malformed("outside", Number.NaN)).toContain(`assumptions[${at(ROLE_ID)}].discharge.evidence: outside is not a number`)
    // the untouched report has no discharge violation
    expect(claimInvariants(r).filter((v) => v.includes("discharge"))).toEqual([])
  })
})

describe("validateReport and the printed summary carry the discharge", () => {
  it("validateReport refuses a discharge with an undeclared key or a missing key", () => {
    const r = report({ report: DRT_EVIDENCE, doc: pin })
    const i = r.assumptions.findIndex((a) => a.id === ROLE_ID)
    const extra = structuredClone(r)
    ;(extra.assumptions[i]!.discharge as unknown as Record<string, unknown>).extra = 1
    expect(validateReport(extra)).toContain(`report.assumptions[${i}].discharge.extra: undeclared key`)
    const missing = structuredClone(r)
    delete (missing.assumptions[i]!.discharge as unknown as Record<string, unknown>).schema
    expect(validateReport(missing)).toContain(`report.assumptions[${i}].discharge.schema: missing`)
  })

  it("verify prints each input domain's discharge: describeRole validated with its evidence, an unexported schema ASSUMED with its reason", () => {
    const r = report({ report: DRT_EVIDENCE, doc: pin })
    const rows = r.declarations as unknown as Parameters<typeof reportDeclarations>[1]
    const counted = reportDeclarations(manifest, rows)
    const text = textSummary(r as unknown as Record<string, unknown>, true, tslC3(counted), realmReliance(counted, manifest.realmReliances)).split("\n")
    expect(text).toContain(`verify: input domain ${ROLE_ID}: ASSUMED → validated (200 cases drawn from apps/schema-alias-widening.ts#RoleName in ${DRT_EVIDENCE} (profile pr, seed ${String(pin.seed)}), every one accepted by Schema.is)`)
    expect(text).toContain("verify: input domain s:apps/schema-struct-widening.ts#describeSignature.s: ASSUMED → ASSUMED (the run drew it from its TSIR type: the schema is not exported or not an Effect schema)")
    expect(text.filter((l) => l.startsWith("verify: input domain "))).toHaveLength(manifest.schemaDomains!.length)
  })
})

describe("ts-lean drt wires the manifest's domains into the run", () => {
  it("--only describeRole draws `role` from RoleName and the written report records it, every argument accepted", async () => {
    // A fake oracle (an executable speaking the protocol): it declines the declaration's requests (outside the model)
    // and answers any other id, the run's synchronization probe, as an unknown declaration.
    const dir = mkdtempSync(join(tmpdir(), "tsl-schema-domain-drt-"))
    try {
      const oracle = join(dir, "oracle.mjs")
      writeFileSync(oracle, [
        "#!/usr/bin/env node",
        "let buf = \"\"",
        `const answer = (req) => (req.fn === ${JSON.stringify(DECL)} ? { fail: "unsupported" } : { error: "unknown function " + req.fn })`,
        "process.stdin.setEncoding(\"utf8\")",
        "process.stdin.on(\"data\", (c) => { buf += c; let nl; while ((nl = buf.indexOf(\"\\n\")) >= 0) { const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1); process.stdout.write(JSON.stringify(answer(req)) + \"\\n\") } })",
        "",
      ].join("\n"))
      chmodSync(oracle, 0o755)
      const out = join(dir, "out")
      expect(await runDrtCommand(["--profile", "pr", "--only", DECL, "--cases", "12", "--oracle", oracle, "--root", REPO, "--out", out])).toBe(3) // the stub answers no case, so nothing was compared (T-P6-411)
      const written = JSON.parse(readFileSync(join(out, "pr.json"), "utf8")) as { inputDomains: unknown[] }
      expect(written.inputDomains).toEqual([{ decl: DECL, param: 0, schemaId: "apps/schema-alias-widening.ts#RoleName", drawn: "schema", cases: 12, outside: 0 }])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 120_000)
})

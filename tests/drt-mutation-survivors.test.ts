import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { DEFAULT_SEED } from "../packages/cli/src/commands/drt.ts"
import { readTsirGoldens } from "../packages/cli/src/corpus.ts"
import { PR_CASES, corpusFunctions, profileCases } from "../packages/cli/src/pipeline/drt-corpus.ts"
import { functionSeed, generateCases } from "../packages/drt/src/run.ts"
import type { DrtReport, FunctionReport } from "../packages/drt/src/index.ts"
import { EQUIVALENT, corpusFiles, declarationReachers, enumerateFile, escalated, judgeCorpusRun, leanCorpus } from "../scripts/drt-mutation.mjs"

/* T-P4-28: the seven survivors of the full DRT mutation run on main (T-P2-139 reviewer, wave 85).
 *
 * - Four are generator-power gaps of the PR profile: the distinguishing input exists in the declaration's input stream
 *   but not within its first 200 cases. `scripts/drt-mutation.mjs` judges a PR survivor again under the nightly profile
 *   (`escalated`), where the stream reaches it; the committed report records each as killed there.
 * - Three are the `groupByHead` sites behind the opaque `Map#get` external: registered in `EQUIVALENT` (the oracle answers
 *   `none` on every input that reaches them); the generic stale-claim test (tests/drt-mutation-post-state.test.ts) and the
 *   wrong-claim rule of the script keep the entries honest when T-P2-138 interprets `Map#get`.
 * - An eighth appeared on main after the finding: `policy-relationship-signature.ts#hasCustom:if-negate:0`, in a
 *   declaration the gate does not run (its `unknown` parameter has no codec) and nothing calls. A translator mutant is now
 *   `uncompared` when no compared case can reach its declaration (`declarationReachers`), as one whose modules have none.
 *
 * - After T-P5-11 the gate runs Effect functions. `model:nat-sub`, registered while `transfer` was not run, is killed at
 *   `transfer` (its claim is removed), and `workflow-effect-rows.ts#genRow:const+1:0` survives: registered, since
 *   `lookup` answers a multiple of 10 on every key the model compares, so `n > 100` and `n > 101` always agree.
 *
 * Pure: nothing is built or spawned (the script is imported for its exports only). */

const UNCOMPARED = ["apps/policy-relationship-signature.ts#hasCustom:if-negate:0"] as const
const KILLED = [
  "apps/json-parse.ts#entryCount:drop-right-and:0",
  "apps/json-parse.ts#scoreOf:const+1:0",
  "apps/json-parse.ts#scoreOf:const-1:0",
  "apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0",
] as const
const REGISTERED = [
  "apps/group-by-head.ts#groupByHead:const+1:1",
  "apps/group-by-head.ts#groupByHead:const-1:1",
  "apps/group-by-head.ts#groupByHead:if-negate:1",
] as const
const GEN_ROW = "apps/workflow-effect-rows.ts#genRow:const+1:0"

const run = { cases: 200, agree: 200, outside: 0, divergences: 0, flaky: 0, harness: 0 }
const prSurvivor = { status: "survived", modules: ["apps/s.ts"], run }

describe("escalated: a PR survivor judged again under the nightly profile (T-P4-28)", () => {
  it("killed by the nightly run: the nightly record, marked profile nightly, with the PR run kept", () => {
    const nightly = { status: "killed", modules: ["apps/s.ts"], run: { ...run, cases: 11765 }, killedBy: { key: "v:apps/s.ts#f", kind: "ok/ok", casesToDetect: 334 } }
    expect(escalated(prSurvivor, nightly)).toEqual({ ...nightly, profile: "nightly", pr: run })
  })

  it("an error of the nightly run is an error of the mutant, not a survivor", () => {
    const nightly = { status: "error", modules: ["apps/s.ts"], run, detail: "flaky" }
    expect(escalated(prSurvivor, nightly)).toMatchObject({ status: "error", profile: "nightly", detail: "flaky", pr: run })
  })

  it("survived, outside-only or uncompared at nightly: still the PR survivor (it counts unless registered), the nightly record attached", () => {
    for (const status of ["survived", "outside-only", "uncompared"]) {
      const r = escalated(prSurvivor, { status, modules: ["apps/s.ts"], run: { ...run, cases: 11765 }, ...(status === "survived" ? {} : { detail: "d" }) })
      expect(r).toEqual({ ...prSurvivor, nightly: { status, run: { ...run, cases: 11765 }, ...(status === "survived" ? {} : { detail: "d" }) } })
      expect(r.status).toBe("survived")
      expect(r).not.toHaveProperty("profile")
    }
  })
})

describe("declarationReachers and the declaration-level uncompared judgement (T-P4-28)", () => {
  const file = (source: string, text: string) => ({ file: `lean/TsLeanCorpus/Apps/${source}.lean`, text: `-- generated from apps/${source}.ts\n${text}` })
  const reach = declarationReachers([
    file("a", "namespace TsLeanCorpus.Apps.A\ndef helper (x : Nat) : Nat :=\n  x\ndef caller (x : Nat) : Nat :=\n  TsLeanCorpus.Apps.A.helper x\ndef lonely (x : Nat) : Nat :=\n  x + 1\ndef helperish (x : Nat) : Nat :=\n  x\ndef user (x : Nat) : Nat :=\n  helperish (prelonely x)\nend TsLeanCorpus.Apps.A\n"),
    file("b", "namespace TsLeanCorpus.Apps.B\nprivate def top (x : Nat) : Nat :=\n  caller x\nend TsLeanCorpus.Apps.B\n-- lonely is named after the namespace ends\n"),
  ])

  it("a declaration is reached by itself and by every declaration naming it, transitively and across modules", () => {
    expect(reach("apps/a.ts", "helper")).toEqual(["v:apps/a.ts#caller", "v:apps/a.ts#helper", "v:apps/b.ts#top"])
  })

  it("a name is matched as a whole word (`helperish` and `prelonely` name neither `helper` nor `lonely`), and text outside a declaration body names nothing", () => {
    expect(reach("apps/a.ts", "lonely")).toEqual(["v:apps/a.ts#lonely"])
    expect(reach("apps/a.ts", "helperish")).toEqual(["v:apps/a.ts#helperish", "v:apps/a.ts#user"])
  })

  const fr = (key: string, ok: number, outside: Record<string, number> = {}): FunctionReport => {
    const out = Object.values(outside).reduce((a, b) => a + b, 0)
    return { key, seed: 1, cases: ok + out, distinctInputs: ok + out, ok, throw: 0, outOfModel: out, outside, outOfModelRatio: 0, divergences: 0, harness: 0 }
  }
  const report = (functions: FunctionReport[], notRun: DrtReport["notRun"] = []): DrtReport => ({
    format: "tsl-drt-report/1", modules: [{ path: "apps/s.ts", tsirHash: "a".repeat(64) }], profile: "pr", seed: 7, casesPerFunction: 10, timeoutMs: 5000, verdict: "pass",
    totals: { functions: functions.length, cases: 10, agree: 10, ok: 10, throw: 0, outOfModel: 0, outside: {}, divergences: 0, flaky: 0, harness: 0 },
    functions, notRun, warnings: [], blindSpots: [], divergences: [], harness: [],
  })
  const M = ["apps/s.ts"]
  const base = report([fr("v:apps/s.ts#run", 10), fr("v:apps/s.ts#outsideOnly", 0, { "none:external": 10 })], [{ key: "v:apps/s.ts#custom", reason: "no oracle: a value typed `unknown` has no codec" }])

  it("no compared case among the reaching declarations (one not run, one all outside): uncompared, naming each with its reason", () => {
    expect(judgeCorpusRun(base, base, M, ["v:apps/s.ts#custom"])).toMatchObject({ status: "uncompared", detail: "no case of the declarations that can reach it is compared in the unmutated run (v:apps/s.ts#custom: no oracle)" })
    expect(judgeCorpusRun(base, base, M, ["v:apps/s.ts#outsideOnly"])).toMatchObject({ status: "uncompared", detail: expect.stringContaining("v:apps/s.ts#outsideOnly: none:external") })
  })

  it("one reaching declaration with a compared case, or no declaration list (a model mutant): judged as before (survived)", () => {
    expect(judgeCorpusRun(base, base, M, ["v:apps/s.ts#custom", "v:apps/s.ts#run"])).toMatchObject({ status: "survived" })
    expect(judgeCorpusRun(base, base, M)).toMatchObject({ status: "survived" })
  })

  it("a kill still comes first: outside drift on an uncompared declaration's caller kills", () => {
    const risen = report([fr("v:apps/s.ts#run", 4, { "fail:unsupported": 6 }), fr("v:apps/s.ts#outsideOnly", 0, { "none:external": 10 })])
    expect(judgeCorpusRun(risen, base, M, ["v:apps/s.ts#custom"])).toMatchObject({ status: "killed", killedBy: { kind: "outside-drift" } })
  })

  it("a reaching declaration whose compared cases all throw (ok 0, throw n) is compared: judged (survived), not uncompared", () => {
    const throwOnly: FunctionReport = { ...fr("v:apps/s.ts#throwOnly", 0), cases: 10, distinctInputs: 10, throw: 10 }
    const withThrow = report([fr("v:apps/s.ts#run", 10), throwOnly])
    expect(judgeCorpusRun(withThrow, withThrow, M, ["v:apps/s.ts#throwOnly"])).toMatchObject({ status: "survived" })
  })
})

describe("the nightly case stream reaches each distinguishing input (T-P4-28)", () => {
  const modules = readTsirGoldens("fixtures/golden/tsir").modules.filter((m) => m.path.startsWith("apps/"))
  const corpus = corpusFunctions(modules, "fixtures")
  const nightlyCases = profileCases("nightly", null, corpus.functions)
  const stream = (key: string): unknown[][] => {
    const fn = corpus.functions.find((f) => f.key === key)
    if (fn === undefined) throw new Error(`no corpus declaration ${key}`)
    return generateCases(fn, functionSeed(DEFAULT_SEED, key), nightlyCases, corpus.codec, corpus.literals.get(fn.module)).map((c) => JSON.parse(c.request).args as unknown[])
  }
  const firstIndex = (key: string, hit: (args: unknown[]) => boolean): number => stream(key).findIndex(hit)

  it("the nightly count is above the PR count (the escalation runs more cases of the same stream)", () => {
    expect(nightlyCases).toBeGreaterThan(PR_CASES)
  })

  it("entryCount:drop-right-and:0 — the text `null` (`typeof null === \"object\"`: the mutant reads the keys of null)", () => {
    expect(firstIndex("v:apps/json-parse.ts#entryCount", (a) => a[0] === "null")).toBeGreaterThanOrEqual(0)
  })

  it("scoreOf:const±1:0 — the text `{\"score\":null}` (the `?? 0` default is read)", () => {
    expect(firstIndex("v:apps/json-parse.ts#scoreOf", (a) => a[0] === "{\"score\":null}")).toBeGreaterThanOrEqual(0)
  })

  it("isBoundedValue:drop-left-and:0 — value +Infinity with a finite bound (the dropped `Number.isFinite(value)` decides)", () => {
    const finite = (v: unknown): boolean => typeof v === "object" && v !== null && ("int" in v || "frac" in v)
    expect(firstIndex("v:apps/number-guard-erasure.ts#isBoundedValue", (a) => a[0] === "+Inf" && finite(a[1]))).toBeGreaterThanOrEqual(0)
  })
})

describe("the seven survivors in the register and the committed report (T-P4-28)", () => {
  it("the three groupByHead claims name current mutants of the corpus", () => {
    const ids = new Set(leanCorpus(corpusFiles(".")).flatMap((f: { text: string; file: string }) => enumerateFile(f.text, f.file).map((m: { id: string }) => m.id)))
    for (const id of REGISTERED) {
      expect(EQUIVALENT[id as keyof typeof EQUIVALENT], id).toEqual(expect.stringContaining("groups.get(head)"))
      expect(ids.has(id), id).toBe(true)
    }
  })

  it("the genRow claim names a current mutant, and the generated Lean it argues from still has that shape", () => {
    const files = leanCorpus(corpusFiles(".")) as { text: string; file: string }[]
    const ids = new Set(files.flatMap((f) => enumerateFile(f.text, f.file).map((m: { id: string }) => m.id)))
    expect(ids.has(GEN_ROW)).toBe(true)
    expect(EQUIVALENT[GEN_ROW as keyof typeof EQUIVALENT]).toEqual(expect.stringContaining("multiple of 10"))
    const lean = files.find((f) => f.file.endsWith("/WorkflowEffectRows.lean"))!.text
    const body = (name: string): string => {
      const at = lean.indexOf(`def ${name} `)
      expect(at, name).toBeGreaterThanOrEqual(0)
      const next = lean.indexOf("\ndef ", at + 1)
      return lean.slice(at, next < 0 ? undefined : next)
    }
    // lookup: `key <= 0` fails first, then the success is `key * 10`.
    const lookup = body("lookup")
    expect(lookup).toContain("TsLean.JsNum.le key (TsLean.JsNum.int 0)")
    expect(lookup).toContain("TsLean.JsNum.mul key (TsLean.JsNum.int 10)")
    expect(lookup.indexOf("JsNum.le key")).toBeLessThan(lookup.indexOf("JsNum.mul key"))
    // genRow: the guard compares lookup's success with 100, and nothing else feeds `n`.
    const genRow = body("genRow")
    expect(genRow).toContain("TsLeanCorpus.Apps.WorkflowEffectRows.lookup key")
    expect(genRow).toContain("let n := yielded_15")
    expect(genRow).toContain("TsLean.JsNum.gt n (TsLean.JsNum.int 100)")
  })

  it("`model:nat-sub` has no claim once `transfer` is compared (T-P5-11): the committed report records it killed at transfer", () => {
    expect(Object.keys(EQUIVALENT)).not.toContain("model:nat-sub")
    const report = JSON.parse(readFileSync(".reports/tsl/drt/mutation.json", "utf8")) as { mutants: { id: string; status: string; equivalence?: string | null; killedBy?: { key: string } }[] }
    const sub = report.mutants.find((m) => m.id === "model:nat-sub")
    expect(sub).toMatchObject({ status: "killed", equivalence: null, killedBy: { key: "v:apps/ledger-service.ts#transfer" } })
    const gen = report.mutants.find((m) => m.id === GEN_ROW)
    expect(gen).toMatchObject({ status: "survived", equivalence: EQUIVALENT[GEN_ROW as keyof typeof EQUIVALENT] })
  })

  it("`.reports/tsl/drt/mutation.json`: each of the four is killed, each of the three survives with its registered argument, and nothing survives unregistered", () => {
    const report = JSON.parse(readFileSync(".reports/tsl/drt/mutation.json", "utf8")) as {
      totals: { survived: number; wrongEquivalenceClaims: number; staleEquivalenceClaims: number; errors: number }
      mutants: { id: string; status: string; equivalence?: string | null }[]
    }
    const byId = new Map(report.mutants.map((m) => [m.id, m]))
    for (const id of KILLED) expect(byId.get(id)?.status, id).toBe("killed")
    for (const id of REGISTERED) expect(byId.get(id), id).toMatchObject({ status: "survived", equivalence: EQUIVALENT[id as keyof typeof EQUIVALENT] })
    for (const id of UNCOMPARED) expect(byId.get(id)?.status, id).toBe("uncompared")
    expect(report.totals).toMatchObject({ survived: 0, wrongEquivalenceClaims: 0, staleEquivalenceClaims: 0, errors: 0 })
  })
})

import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { DEFAULT_SEED } from "../packages/cli/src/commands/drt.ts"
import { readTsirGoldens } from "../packages/cli/src/corpus.ts"
import { PR_CASES, corpusFunctions, profileCases } from "../packages/cli/src/pipeline/drt-corpus.ts"
import { functionSeed, generateCases } from "../packages/drt/src/run.ts"
import { EQUIVALENT, corpusFiles, enumerateFile, escalated, leanCorpus } from "../scripts/drt-mutation.mjs"

/* T-P4-28: the seven survivors of the full DRT mutation run on main (T-P2-139 reviewer, wave 85).
 *
 * - Four are generator-power gaps of the PR profile: the distinguishing input exists in the declaration's input stream
 *   but not within its first 200 cases. `scripts/drt-mutation.mjs` judges a PR survivor again under the nightly profile
 *   (`escalated`), where the stream reaches it; the committed report records each as killed there.
 * - Three are the `groupByHead` sites behind the opaque `Map#get` external: registered in `EQUIVALENT` (the oracle answers
 *   `none` on every input that reaches them); the generic stale-claim test (tests/drt-mutation-post-state.test.ts) and the
 *   wrong-claim rule of the script keep the entries honest when T-P2-138 interprets `Map#get`.
 *
 * Pure: nothing is built or spawned (the script is imported for its exports only). */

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

  it("`.reports/tsl/drt/mutation.json`: each of the four is killed, each of the three survives with its registered argument, and nothing survives unregistered", () => {
    const report = JSON.parse(readFileSync(".reports/tsl/drt/mutation.json", "utf8")) as {
      totals: { survived: number; wrongEquivalenceClaims: number; staleEquivalenceClaims: number; errors: number }
      mutants: { id: string; status: string; equivalence?: string | null }[]
    }
    const byId = new Map(report.mutants.map((m) => [m.id, m]))
    for (const id of KILLED) expect(byId.get(id)?.status, id).toBe("killed")
    for (const id of REGISTERED) expect(byId.get(id), id).toMatchObject({ status: "survived", equivalence: EQUIVALENT[id as keyof typeof EQUIVALENT] })
    expect(report.totals).toMatchObject({ survived: 0, wrongEquivalenceClaims: 0, staleEquivalenceClaims: 0, errors: 0 })
  })
})

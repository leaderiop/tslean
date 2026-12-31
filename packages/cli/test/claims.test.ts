import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { decodeNumber, fromJson } from "@ts-lean/tsir"
import { describe, expect, it } from "vitest"
import { pendingWarning } from "@ts-lean/drt/without-runner"

import { HASH_A, STOP, build, combine, plain, resum, world } from "./support/claims-world.ts"
import type { TheoremEvidence } from "../src/claims.ts"
import type { World } from "./support/claims-world.ts"

import {
  BENCH_CATALOGUE,
  BENCH_MODULE,
  CLAIM_LEVEL_DEFINITIONS,
  CLAIMS_INTERNAL,
  FIDELITY_REFUTED_BOUNDARY,
  NO_QUERY_REASON,
  claimInvariants,
  recorded,
  staleModules,
  unsupportedDocument,
  freshness,
  headline,
  judgeAssumption,
  judgeFidelity,
  judgeSpec,
  judgeTheorem,
  VERIFY_STEPS,
  notPassed,
  theoremBoundaries,
  type FidelityEvidence,
  type Judgement,
  type QueryEvidence,
  type ReplayOutcome,
} from "../src/claims.ts"
import { fractions } from "../../../tests/support/random.ts"

const gateModule: any = await import(pathToFileURL(join(process.cwd(), "scripts/check-report-claims.mjs")).href)

const replay = (over: Partial<ReplayOutcome> = {}): ReplayOutcome => ({ confirmed: true, input: [{ int: "1" }], ts: { actual: 0 }, ...over })
const bounded = (query: "spec" | "no-fail", depth: number): QueryEvidence => ({ query, tier: "bounded", depth })
const unknown = (query: "spec" | "no-fail", reason: string): QueryEvidence => ({ query, tier: "unknown", reason })
const cex = (query: "spec" | "no-fail", r: Partial<ReplayOutcome> = {}): QueryEvidence => ({ query, tier: "counterexample", replay: replay(r) })

/** The steps of a run, each passed but for `over`. */
const stepsOf = (over: Readonly<Record<string, string>> = {}): { step: string; status: string; only?: unknown }[] => VERIFY_STEPS.map((step) => ({ step, status: over[step] ?? "pass" }))
const failedOnly = (step: string, only: unknown): ReturnType<typeof stepsOf> => stepsOf({ [step]: "fail" }).map((s) => (s.step === step ? { ...s, only } : s))

describe("judgeTheorem", () => {
  const t = (axioms: string[], kernelChecked = true) => judgeTheorem({ name: "T", kernelChecked, axioms }, [])
  it("is PROVEN for a kernel-checked theorem on allowed axioms only", () => {
    expect(t([])).toEqual({ level: "PROVEN" })
    expect(t(["propext", "Classical.choice", "Quot.sound"])).toEqual({ level: "PROVEN" })
  })
  it("is UNPROVEN on sorryAx, a local axiom, native_decide's auxiliary axiom and trustCompiler", () => {
    expect(t(["propext", "sorryAx"])).toEqual({ level: "UNPROVEN", reason: "depends on sorryAx" })
    expect(t(["MyLib.localAxiom"])).toEqual({ level: "UNPROVEN", reason: "depends on MyLib.localAxiom" })
    expect(t(["Lean.ofReduceBool"])).toEqual({ level: "UNPROVEN", reason: "depends on Lean.ofReduceBool" })
    expect(t(["Lean.trustCompiler", "sorryAx"])).toEqual({ level: "UNPROVEN", reason: "depends on Lean.trustCompiler, sorryAx" })
  })
  it("is UNPROVEN without the kernel replay even on allowed axioms", () => {
    expect(t(["propext"], false)).toEqual({ level: "UNPROVEN", reason: "the kernel replay did not check it" })
  })
  it("is CONDITIONAL, never PROVEN, when the code of the proof library was trusted; UNPROVEN stays UNPROVEN (T-P6-472)", () => {
    const trusted = (axioms: string[], kernelChecked = true) => judgeTheorem({ name: "T", kernelChecked, axioms, buildTrusted: true }, [])
    expect(trusted(["propext"])).toEqual({ level: "CONDITIONAL", reason: "it holds if the build code of the proof library is honest (a:proof-build)" })
    expect(trusted(["sorryAx"]).level).toBe("UNPROVEN")
    expect(trusted(["propext"], false).level).toBe("UNPROVEN")
  })
  const NOTHING = "nothing is established: "
  const WHOLE = "the run as a whole failed: "
  const judged = (steps: readonly unknown[], over: Partial<TheoremEvidence> = {}) => judgeTheorem({ name: "T", kernelChecked: true, axioms: [], ...over }, notPassed(steps))
  it.each(VERIFY_STEPS)("is UNPROVEN when the step %s failed, did not run or is not recorded, also with a trusted build (T-P6-635)", (step) => {
    for (const over of [{}, { buildTrusted: true as const }, { unread: [] }]) {
      expect(judged(stepsOf({ [step]: "fail" }), over)).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step ${step} failed` })
      expect(judged(stepsOf({ [step]: "skipped" }), over)).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step ${step} did not run` })
      expect(judged(stepsOf().filter((s) => s.step !== step), over)).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step ${step} did not run` })
    }
    // A record that says both, and one that is no record.
    expect(judged([...stepsOf({ [step]: "fail" }), { step, status: "pass" }]).level).toBe("UNPROVEN")
    expect(judged([null, 7, ...stepsOf({ [step]: "PASS" })]).level).toBe("UNPROVEN")
  })
  it("names three of many names, and how many more there are (T-P6-635)", () => {
    expect(judged(failedOnly("audit", { proofs: ["a", "b", "c", "d", "e"] })).reason).toBe(`${WHOLE}the step audit failed for a, b, c and 2 more`)
    expect(judged(failedOnly("audit", { proofs: ["a", "b", "c", "d", "T"] })).level).toBe("UNPROVEN")
  })
  it("names every step that did not pass, and says first what is wrong with the theorem itself (T-P6-635)", () => {
    const steps = stepsOf({ build: "fail", audit: "skipped", theorems: "skipped" })
    expect(judged(steps)).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step build failed; the step audit did not run; the step theorems did not run` })
    expect(judged(steps, { axioms: ["sorryAx"] })).toEqual({ level: "UNPROVEN", reason: "depends on sorryAx" })
  })
  it("keeps its level beside a failure that is about other names only, and says that the run failed (T-P6-635)", () => {
    for (const step of ["audit", "theorems"]) {
      const steps = failedOnly(step, { proofs: ["P.bad", "P.worse"] })
      expect(judged(steps)).toEqual({ level: "PROVEN", reason: `${WHOLE}the step ${step} failed for P.bad, P.worse` })
      expect(judged(steps, { buildTrusted: true })).toEqual({ level: "CONDITIONAL", reason: `it holds if the build code of the proof library is honest (a:proof-build); ${WHOLE}the step ${step} failed for P.bad, P.worse` })
      expect(judged(steps, { name: "P.bad" })).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step ${step} failed for P.bad, P.worse` })
    }
    const unread = failedOnly("extract", { declarations: ["v:a.ts#f", "v:a.ts#g"] })
    expect(judged(unread, { unread: [] })).toEqual({ level: "PROVEN", reason: `${WHOLE}the step extract failed for v:a.ts#f, v:a.ts#g` })
    expect(judged(unread, { unread: ["v:a.ts#g"] })).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step extract failed for v:a.ts#g, which this reaches` })
    // Nobody followed what the theorem reaches.
    expect(judged(unread)).toEqual({ level: "UNPROVEN", reason: `${NOTHING}the step extract failed for v:a.ts#f, v:a.ts#g, and whether this reaches it is not known` })
    // A name of the program that belongs to no declaration, also where every step passed.
    expect(judged(stepsOf({}), { unknown: ["Root.M.f"] })).toEqual({ level: "UNPROVEN", reason: `${NOTHING}it rests on Root.M.f, and no declaration of the program has that name in Lean` })
    expect(judged(stepsOf({}), { unknown: [] })).toEqual({ level: "PROVEN" })
    // An answer with a name that nobody asked for is no answer.
    expect(judged(unread, { unread: ["Lean.Name.f"] })).toEqual(judged(unread))
    expect(judged(unread, { unread: ["Lean.Name.f", "v:a.ts#g"] })).toEqual(judged(unread))
  })
  it.each<readonly [string, readonly unknown[]]>([
    ["the names of another step", failedOnly("audit", { declarations: ["v:a.ts#f"] })],
    ["the names of another step, of the extraction", failedOnly("extract", { proofs: ["P.bad"] })],
    ["names beside a step that has none", failedOnly("build", { proofs: ["P.bad"] })],
    ["names of a kind that nobody listed", failedOnly("audit", { proofs: ["P.bad"], files: ["x"] })],
    ["no name", failedOnly("audit", { proofs: [] })],
    ["a name that is no text", failedOnly("audit", { proofs: [7] })],
    ["names of a step that did not run", failedOnly("audit", { proofs: ["P.bad"] }).map((s) => (s.step === "audit" ? { ...s, status: "skipped" } : s))],
    ["the step twice", [...failedOnly("audit", { proofs: ["P.bad"] }), { step: "audit", status: "fail" }]],
    ["another step that failed for all", failedOnly("audit", { proofs: ["P.bad"] }).map((s) => (s.step === "theorems" ? { ...s, status: "fail" } : s))],
  ])("is UNPROVEN beside a record with %s (T-P6-635)", (_, steps) => {
    expect(judged(steps, { unread: [] })).toMatchObject({ level: "UNPROVEN", reason: expect.stringContaining(NOTHING) })
  })
})

// Each case mirrors a case of analyze.test.ts "bench entry verdict" / "aggregateVerdict" (T-PS-21).
describe("judgeSpec", () => {
  it("[bench] is not BOUNDED when the spec query is unknown and the no-fail query is bounded", () => {
    expect(judgeSpec([unknown("spec", "timeout after 2000ms"), bounded("no-fail", 3)])).toEqual({ level: "unknown", reason: "timeout after 2000ms" })
  })
  it("[bench] is not BOUNDED when the no-fail query is unknown and the spec query is bounded", () => {
    expect(judgeSpec([bounded("spec", 3), unknown("no-fail", "solver error: boom")])).toEqual({ level: "unknown", reason: "solver error: boom" })
  })
  it("[bench] keeps a no-fail counterexample beside a bounded spec: unconfirmed, or REFUTED when the replay confirmed", () => {
    expect(judgeSpec([bounded("spec", 3), cex("no-fail", { confirmed: false, reason: "havoc artifact" })])).toEqual({ level: "unconfirmed", reason: "havoc artifact" })
    const refuted = judgeSpec([bounded("spec", 3), cex("no-fail")])
    expect(refuted).toMatchObject({ level: "REFUTED", witness: { source: "smt-replay", query: "no-fail", input: [{ int: "1" }], outcome: { actual: 0 }, rounds: 1 } })
  })
  it("[bench] is BOUNDED when every query is bounded", () => {
    expect(judgeSpec([bounded("spec", 3), bounded("no-fail", 3)])).toEqual({ level: "BOUNDED", depth: 3 })
  })
  it("[bench] decides spec first and stops at the first confirmed replay", () => {
    expect(judgeSpec([cex("no-fail", { input: [{ int: "9" }] }), cex("spec", { input: [{ int: "2" }], rounds: 4 })])).toMatchObject({
      level: "REFUTED",
      witness: { query: "spec", input: [{ int: "2" }], rounds: 4 },
    })
  })
  it("[bench] keeps an unconfirmed spec counterexample over a bounded no-fail", () => {
    expect(judgeSpec([cex("spec", { confirmed: false, reason: "encoder bug" }), bounded("no-fail", 3)])).toEqual({ level: "unconfirmed", reason: "encoder bug" })
  })
  it("[bench] is unknown when no query was answered", () => {
    expect(judgeSpec([])).toEqual({ level: "unknown", reason: NO_QUERY_REASON })
  })
  it("[aggregate] needs every query bounded for BOUNDED, at the smallest depth", () => {
    expect(judgeSpec([bounded("spec", 3), bounded("no-fail", 2)])).toEqual({ level: "BOUNDED", depth: 2 })
    expect(judgeSpec([bounded("spec", 3), unknown("no-fail", "r")])).toEqual({ level: "unknown", reason: "r" })
  })
  it("[aggregate] lets one replay-confirmed query refute, and prefers unconfirmed to unknown", () => {
    expect(judgeSpec([unknown("spec", "t"), bounded("no-fail", 1), cex("no-fail")]).level).toBe("REFUTED")
    expect(judgeSpec([unknown("spec", "t"), cex("no-fail", { confirmed: false, reason: "u" })])).toEqual({ level: "unconfirmed", reason: "u" })
  })
  it("[aggregate] is unknown over no query", () => {
    expect(judgeSpec([])).toEqual({ level: "unknown", reason: NO_QUERY_REASON })
  })
  it("gives an unconfirmed counterexample without a reason a default one", () => {
    expect(judgeSpec([cex("spec", { confirmed: false })])).toMatchObject({ level: "unconfirmed" })
  })
})

/**
 * C08.12 (T-CLAIM-07): the evidence view has no `exactness`. The level of a counterexample rests on its replay alone
 * (spec 010 section 7: a havoc model that real TypeScript confirms IS refuted; an exact one that it does not confirm is an
 * encoder bug, unconfirmed). A stray `exact` flag, from a producer that still sets one or from a document an older
 * build wrote, therefore moves no level, in either direction.
 */
describe("judgeSpec: exactness is not evidence (C08.12)", () => {
  const withExact = (e: QueryEvidence, exact: boolean): QueryEvidence => ({ ...e, exact }) as unknown as QueryEvidence
  it("keeps REFUTED for a replay-confirmed counterexample whatever its exact flag (a confirmed havoc model is a real counterexample)", () => {
    for (const exact of [true, false]) {
      expect(judgeSpec([withExact(cex("spec"), exact)]), String(exact)).toMatchObject({ level: "REFUTED", witness: { source: "smt-replay", query: "spec", rounds: 1 } })
    }
  })
  it("keeps an unconfirmed counterexample unconfirmed (never BOUNDED, never a claim) whatever its exact flag", () => {
    for (const exact of [true, false]) {
      const unconfirmed = withExact(cex("spec", { confirmed: false, reason: "not confirmed (havoc over-approximation): x" }), exact)
      expect(judgeSpec([unconfirmed]), String(exact)).toEqual({ level: "unconfirmed", reason: "not confirmed (havoc over-approximation): x" })
      expect(judgeSpec([bounded("no-fail", 3), unconfirmed]).level, `beside a bounded query, exact ${String(exact)}`).toBe("unconfirmed")
    }
  })
})

describe("judgeFidelity", () => {
  const run = (over: Partial<Extract<FidelityEvidence, { run: true }>> = {}): FidelityEvidence => ({
    run: true,
    profile: "pr",
    seed: 42,
    agree: 100,
    outOfModel: 7,
    divergences: [],
    harness: 0,
    ...over,
  })
  const oracle = (lean: NonNullable<ReplayOutcome["lean"]>): ReplayOutcome => replay({ lean })
  it("is TESTED(K = agree, seed) and prints outOfModel as a parameter, not in K", () => {
    expect(judgeFidelity(run(), [])).toEqual({ level: "TESTED", cases: 100, seed: 42, profile: "pr", outOfModel: 7 })
    expect(judgeFidelity(run(), [oracle({ k: "agree" }), oracle({ k: "outside", reason: "x" }), oracle({ k: "skipped", reason: "y" })]).level).toBe("TESTED")
  })
  it("is untested at K = 0, with outOfModel cases never inflating K", () => {
    expect(judgeFidelity(run({ agree: 0, outOfModel: 5 }), [])).toEqual({ level: "untested", reason: "every one of 5 cases was outside the model" })
    expect(judgeFidelity(run({ agree: 0, outOfModel: 0 }), [])).toEqual({ level: "untested", reason: "no case ran" })
  })
  it("is untested on a flaky divergence", () => {
    const flaky = { kind: "value", status: "flaky" as const, input: [], replay: "cmd" }
    expect(judgeFidelity(run({ divergences: [flaky] }), []).level).toBe("untested")
  })
  it("is untested on a harness failure", () => {
    expect(judgeFidelity(run({ harness: 1 }), [])).toMatchObject({ level: "untested" })
  })
  it("is REFUTED, with the drt witness, on a confirmed divergence (even beside flaky ones and a harness failure)", () => {
    const flaky = { kind: "value", status: "flaky" as const, input: [], replay: "c0" }
    const confirmed = { kind: "throw", status: "confirmed" as const, input: [{ int: "3" }], replay: "node replay.mjs" }
    expect(judgeFidelity(run({ divergences: [flaky, confirmed], harness: 2 }), [])).toEqual({
      level: "REFUTED",
      witness: { source: "drt", kind: "throw", input: [{ int: "3" }], replay: "node replay.mjs" },
    })
  })
  it("is REFUTED, with the smt-replay-oracle witness, on an oracle replay where Lean diverged", () => {
    const j = judgeFidelity(run(), [oracle({ k: "agree" }), oracle({ k: "diverge", kind: "value", ts: "1", lean: "2" })])
    expect(j).toEqual({ level: "REFUTED", witness: { source: "smt-replay-oracle", input: [{ int: "1" }], ts: "1", lean: "2" } })
  })
  it("is untested on an oracle harness replay", () => {
    expect(judgeFidelity(run(), [oracle({ k: "harness", detail: "probe crashed" })])).toEqual({ level: "untested", reason: "oracle replay harness failure: probe crashed" })
  })
  it("is untested(reason) when the run did not happen, and an oracle divergence still refutes", () => {
    expect(judgeFidelity({ run: false, reason: "not exported" }, [])).toEqual({ level: "untested", reason: "not exported" })
    expect(judgeFidelity({ run: false, reason: "not exported" }, [oracle({ k: "diverge", kind: "k", ts: "a", lean: "b" })]).level).toBe("REFUTED")
  })
})

describe("judgeAssumption", () => {
  it("is always ASSUMED with the register id and kind", () => {
    expect(judgeAssumption({ id: "A-1", kind: "realm-reliance" })).toEqual({ level: "ASSUMED", register: "A-1", kind: "realm-reliance" })
  })
})

describe("headline", () => {
  const PROVEN: Judgement = { level: "PROVEN" }
  const BOUNDED: Judgement = { level: "BOUNDED", depth: 2 }
  const TESTED: Judgement = { level: "TESTED", cases: 1, seed: 1, profile: "pr", outOfModel: 0 }
  const REFUTED: Judgement = { level: "REFUTED", witness: { source: "drt", kind: "k", input: [], replay: "r" } }
  const ASSUMED: Judgement = { level: "ASSUMED", register: "A", kind: "k" }
  it("orders REFUTED > PROVEN > BOUNDED > TESTED and lists the rest as supporting", () => {
    expect(headline([TESTED, BOUNDED, PROVEN])).toEqual({ headline: PROVEN, supporting: [TESTED, BOUNDED], contradiction: false })
    expect(headline([TESTED, BOUNDED])).toMatchObject({ headline: BOUNDED, supporting: [TESTED] })
    expect(headline([TESTED])).toMatchObject({ headline: TESTED, supporting: [] })
  })
  it("flags REFUTED beside PROVEN or BOUNDED as a contradiction, and REFUTED still headlines", () => {
    expect(headline([PROVEN, REFUTED])).toMatchObject({ headline: REFUTED, contradiction: true })
    expect(headline([BOUNDED, REFUTED])).toMatchObject({ headline: REFUTED, contradiction: true })
  })
  it("does not flag REFUTED beside TESTED", () => {
    expect(headline([TESTED, REFUTED])).toEqual({ headline: REFUTED, supporting: [TESTED], contradiction: false })
  })
  it("never headlines ASSUMED", () => {
    expect(headline([ASSUMED, PROVEN])).toMatchObject({ headline: PROVEN, supporting: [ASSUMED] })
    expect(headline([ASSUMED])).toEqual({ headline: { level: "unknown", reason: "no evidence" }, supporting: [ASSUMED], contradiction: false })
    expect(headline([]).headline.level).toBe("unknown")
  })
  it("headlines a non-claim only when no claim exists", () => {
    const untested: Judgement = { level: "untested", reason: "r" }
    expect(headline([untested, ASSUMED]).headline).toBe(untested)
    expect(headline([untested, TESTED]).headline).toBe(TESTED)
  })
})

describe("theoremBoundaries", () => {
  const REFUTED: Judgement = { level: "REFUTED", witness: { source: "drt", kind: "k", input: [], replay: "r" } }
  const TESTED: Judgement = { level: "TESTED", cases: 1, seed: 1, profile: "pr", outOfModel: 0 }
  const deps = new Map([["f", ["g"]], ["g", ["h", "f"]]])
  it("gains fidelity-refuted when a declaration the theorem reaches is REFUTED", () => {
    expect(theoremBoundaries(["f"], deps, new Map([["g", REFUTED]]))).toEqual([FIDELITY_REFUTED_BOUNDARY])
    expect(theoremBoundaries(["f"], deps, new Map([["h", REFUTED]]))).toEqual([FIDELITY_REFUTED_BOUNDARY])
    expect(theoremBoundaries(["g"], deps, new Map([["g", REFUTED]]))).toEqual([FIDELITY_REFUTED_BOUNDARY])
  })
  it("has no boundary otherwise (and terminates on a dependency cycle)", () => {
    expect(theoremBoundaries(["f"], deps, new Map([["g", TESTED]]))).toEqual([])
    expect(theoremBoundaries(["f"], deps, new Map([["z", REFUTED]]))).toEqual([])
    expect(theoremBoundaries([], deps, new Map([["g", REFUTED]]))).toEqual([])
  })
})

const H = (c: string) => c.repeat(64)
describe("freshness", () => {
  const expected = { modules: [{ path: "a.ts", tsirHash: H("a") }, { path: "b.ts", tsirHash: H("b") }] }
  it("is null for equal module hashes", () => {
    expect(freshness(expected, { modules: [...expected.modules] }, "smt")).toBeNull()
  })
  it("is stale, naming the module, on a differing hash", () => {
    const j = freshness(expected, { modules: [expected.modules[0]!, { path: "b.ts", tsirHash: H("c") }] }, "smt")
    expect(j).toMatchObject({ level: "stale" })
    expect(j?.level === "stale" && j.reason).toContain("b.ts")
    expect(j?.level === "stale" && j.reason).toContain("smt")
  })
  it("is stale on a missing module and on an extra module", () => {
    const missing = freshness(expected, { modules: [expected.modules[0]!] }, "drt")
    expect(missing?.level === "stale" && missing.reason).toContain("b.ts")
    const extra = freshness(expected, { modules: [...expected.modules, { path: "c.ts", tsirHash: H("d") }] }, "drt")
    expect(extra?.level === "stale" && extra.reason).toContain("c.ts")
  })
})

describe("CLAIM_LEVEL_DEFINITIONS", () => {
  it("defines every level and non-claim, PROVEN and UNPROVEN as verify prints them", () => {
    expect(Object.keys(CLAIM_LEVEL_DEFINITIONS).sort()).toEqual(
      ["ASSUMED", "BOUNDED", "CONDITIONAL", "PROVEN", "REFUTED", "TESTED", "UNPROVEN", "stale", "unconfirmed", "unknown", "untested"].sort(),
    )
    expect(CLAIM_LEVEL_DEFINITIONS.PROVEN).toContain("axioms within {propext, Classical.choice, Quot.sound}")
    expect(CLAIM_LEVEL_DEFINITIONS.UNPROVEN).toContain("never a claim")
    expect(CLAIM_LEVEL_DEFINITIONS.CONDITIONAL).toContain("never PROVEN")
  })
})

/* ---------------- claimInvariants ---------------- */

const theorem = (over: Record<string, unknown> = {}) => ({ name: "T", status: "PROVEN", kernelChecked: true, axioms: ["propext"], boundaries: [], about: ["d1"], hypotheses: [], ...over })
const declRow = (id: string, theorems: unknown[] = []) => ({ id, extraction: { status: "extracted" }, translation: { status: "translated" }, build: "built", theorems })
const SUMMARY = {
  declarations: 2, extracted: 2, extractionRefused: 0, translated: 2, translationRefused: 0, built: 2,
  declarationsWithProvenTheorems: 1, theorems: 1, proven: 1, unproven: 0, theoremsAboutNoDeclaration: 0, theoremsWithExternalHypotheses: 0,
}
const verifyDoc = (over: Record<string, unknown> = {}, project: Record<string, unknown> = {}) => ({
  format: "tsl-report/1",
  verdict: "pass",
  project: { modules: [{ path: "a.ts", tsirHash: H("a") }], claimLevels: { ...CLAIM_LEVEL_DEFINITIONS }, ...project },
  steps: stepsOf(),
  theorems: [theorem()],
  declarations: [declRow("d1", [{ name: "T", status: "PROVEN" }]), declRow("d2")],
  summary: { ...SUMMARY },
  assumptions: [{ id: "A", kind: "k", level: "ASSUMED" }],
  ...over,
})

/** A document whose declaration rows and summary follow the RECORDED theorem statuses (so a test varies only the top-level evidence). */
const docOf = (theorems: ReturnType<typeof theorem>[], over: Record<string, unknown> = {}) => {
  const proven = theorems.filter((t) => t.status === "PROVEN").length
  return verifyDoc({
    theorems,
    declarations: [declRow("d1", theorems.map((t) => ({ name: t.name, status: t.status }))), declRow("d2")],
    summary: { ...SUMMARY, theorems: theorems.length, proven, unproven: theorems.length - proven, declarationsWithProvenTheorems: proven > 0 ? 1 : 0 },
    ...over,
  })
}

describe("claimInvariants: tsl-report/1", () => {
  it("accepts a consistent document", () => {
    expect(claimInvariants(verifyDoc())).toEqual([])
  })
  it("rejects PROVEN with sorryAx, a local axiom, or without the kernel replay, located", () => {
    expect(claimInvariants(docOf([theorem(), theorem({ name: "U", axioms: ["propext", "sorryAx"] })])).filter((v) => v.startsWith("theorems["))).toEqual([
      'theorems[1]: "PROVEN" but depends on sorryAx (re-judged UNPROVEN)',
    ])
    expect(claimInvariants(docOf([theorem({ axioms: ["Local.ax"] })]))[0]).toContain("theorems[0]")
    expect(claimInvariants(docOf([theorem({ kernelChecked: false })]))[0]).toContain("the kernel replay did not check it")
  })
  it("rejects an UNPROVEN status the evidence would prove, and an unknown status word", () => {
    expect(claimInvariants(docOf([theorem({ status: "UNPROVEN" })]))[0]).toContain("the evidence is PROVEN")
    expect(claimInvariants(docOf([theorem({ status: "TESTED" })])).filter((v) => v.startsWith("theorems["))).toHaveLength(1)
  })
  it("accepts UNPROVEN where the evidence is rejected", () => {
    expect(claimInvariants(docOf([theorem({ status: "UNPROVEN", axioms: ["sorryAx"], reason: "depends on sorryAx" })]))).toEqual([])
  })
  it("rejects PROVEN and CONDITIONAL beside a step that did not pass, and a reason that is not the one of the evidence (T-P6-635)", () => {
    const reason = "nothing is established: the step audit failed"
    const over = { steps: stepsOf({ audit: "fail" }), verdict: "fail" }
    expect(claimInvariants(docOf([theorem()], over))).toEqual([
      `theorems[0]: "PROVEN" but ${reason} (re-judged UNPROVEN)`,
      'declarations[0].theorems[0]: "PROVEN" but theorems[0] (T) is re-judged UNPROVEN',
      "summary.declarationsWithProvenTheorems: recorded 1, re-judged 0",
      "summary.proven: recorded 1, re-judged 0",
      "summary.unproven: recorded 0, re-judged 1",
    ])
    expect(claimInvariants(docOf([theorem({ status: "CONDITIONAL", assumptions: ["a:proof-build"] })], over))[0]).toBe(`theorems[0]: "CONDITIONAL" but ${reason} (re-judged UNPROVEN)`)
    expect(claimInvariants(docOf([theorem({ status: "UNPROVEN", reason })], over))).toEqual([])
    expect(claimInvariants(docOf([theorem({ status: "UNPROVEN" })], over))).toEqual([expect.stringMatching(/^theorems\[0\]\.reason: .* but the evidence says: nothing is established: the step audit failed$/)])
    expect(claimInvariants(docOf([theorem({ reason })]))).toEqual([expect.stringMatching(/^theorems\[0\]\.reason: .* but the evidence says: none$/)])
    // A kept PROVEN without the word that the run failed, and one of an unread annotation that its proof reaches.
    const others = { steps: failedOnly("audit", { proofs: ["P.bad"] }), verdict: "fail" }
    expect(claimInvariants(docOf([theorem({ reason: "the run as a whole failed: the step audit failed for P.bad" })], others))).toEqual([])
    expect(claimInvariants(docOf([theorem()], others))).toEqual([expect.stringMatching(/^theorems\[0\]\.reason: .* the step audit failed for P\.bad$/)])
    const unread = { steps: failedOnly("extract", { declarations: ["d1"] }), verdict: "fail" }
    expect(claimInvariants(docOf([theorem({ unread: ["d1"] })], unread))[0]).toBe('theorems[0]: "PROVEN" but nothing is established: the step extract failed for d1, which this reaches (re-judged UNPROVEN)')
  })
  it("a theorem that rests on a:proof-build is CONDITIONAL, counted apart, and in no document PROVEN (T-P6-472)", () => {
    const trusted = (status: string) => theorem({ status, assumptions: ["a:proof-build"], ...(status === "CONDITIONAL" ? { reason: "it holds if the build code of the proof library is honest (a:proof-build)" } : {}) })
    const counts = { ...SUMMARY, proven: 0, unproven: 0, declarationsWithProvenTheorems: 0 }
    expect(claimInvariants(docOf([trusted("CONDITIONAL")], { summary: { ...counts, conditional: 1 } }))).toEqual([])
    expect(claimInvariants(docOf([trusted("PROVEN")]))[0]).toBe('theorems[0]: "PROVEN" but it holds if the build code of the proof library is honest (a:proof-build) (re-judged CONDITIONAL)')
    // Counted as unproven, or not at all: the numbers do not say what the rows say.
    expect(claimInvariants(docOf([trusted("CONDITIONAL")], { summary: { ...counts, unproven: 1 } }))).not.toEqual([])
    expect(claimInvariants(docOf([trusted("CONDITIONAL")], { summary: counts }))).not.toEqual([])
    // The register says that the run trusted that code: no theorem of it is without the assumption.
    expect(claimInvariants(verifyDoc({ assumptions: [{ id: "a:proof-build", kind: "proof-build", level: "ASSUMED" }] }))).toEqual(["theorems[0].assumptions: missing a:proof-build, on which every theorem of this run rests"])
    // Without the assumption the word has no evidence.
    expect(claimInvariants(docOf([theorem({ status: "CONDITIONAL" })]))[0]).toContain("the evidence is PROVEN")
  })
  it("requires every register entry to be ASSUMED", () => {
    expect(claimInvariants(verifyDoc({ assumptions: [{ id: "A", kind: "k", level: "PROVEN" }] }))).toEqual(["assumptions[0]: level is not ASSUMED"])
  })
  it("requires claimLevels to equal CLAIM_LEVEL_DEFINITIONS", () => {
    expect(claimInvariants(verifyDoc({}, { claimLevels: { PROVEN: CLAIM_LEVEL_DEFINITIONS.PROVEN } }))).toEqual(["project.claimLevels: not CLAIM_LEVEL_DEFINITIONS"])
  })
  it("requires boundaries (the fidelity-refuted boundary among them) to be strings", () => {
    expect(claimInvariants(docOf([theorem({ boundaries: [FIDELITY_REFUTED_BOUNDARY] })]))).toEqual([])
    expect(claimInvariants(docOf([theorem({ boundaries: [{ boundary: FIDELITY_REFUTED_BOUNDARY }] as never })]))).toEqual(["theorems[0].boundaries: not a string array"])
  })
  it("requires project.modules: non-empty on pass, sorted, unique, 64-hex", () => {
    expect(claimInvariants(verifyDoc({}, { modules: [] }))).toEqual(["project.modules: empty"])
    expect(claimInvariants(verifyDoc({ verdict: "fail" }, { modules: [] }))).toEqual([])
    expect(claimInvariants(verifyDoc({}, { modules: [{ path: "b.ts", tsirHash: H("b") }, { path: "a.ts", tsirHash: H("a") }] }))[0]).toContain("out of order")
    expect(claimInvariants(verifyDoc({}, { modules: [{ path: "a.ts", tsirHash: H("a") }, { path: "a.ts", tsirHash: H("a") }] }))[0]).toContain("duplicate")
    expect(claimInvariants(verifyDoc({}, { modules: [{ path: "a.ts", tsirHash: "XYZ" }] }))[0]).toContain("64 lowercase hex")
    expect(claimInvariants(verifyDoc({}, { modules: undefined }))[0]).toContain("project.modules")
  })
})

describe("claimInvariants: tsl-report/1 per-declaration statuses and summary (T-CLAIM-06)", () => {
  const rich = () => {
    const T = theorem({ name: "T", about: ["d1"] })
    const U = theorem({ name: "U", status: "UNPROVEN", reason: "depends on sorryAx", axioms: ["sorryAx"], about: ["d1", "d2"], hypotheses: [{ kind: "premise" }, { kind: "external" }] })
    const W = theorem({ name: "W", about: [] })
    return verifyDoc({
      theorems: [T, U, W],
      declarations: [
        declRow("d1", [{ name: "T", status: "PROVEN" }, { name: "U", status: "UNPROVEN" }]),
        declRow("d2", [{ name: "U", status: "UNPROVEN" }]),
      ],
      summary: { ...SUMMARY, theorems: 3, proven: 2, unproven: 1, declarationsWithProvenTheorems: 1, theoremsAboutNoDeclaration: 1, theoremsWithExternalHypotheses: 1 },
    })
  }
  const edit = (f: (d: any) => void): readonly string[] => {
    const d = JSON.parse(JSON.stringify(rich()))
    f(d)
    return claimInvariants(d)
  }
  it("accepts the untouched document (regression guard)", () => {
    expect(claimInvariants(rich())).toEqual([])
  })
  it("rejects a declaration's PROVEN flipped to UNPROVEN, located", () => {
    expect(edit((d) => void (d.declarations[0].theorems[0].status = "UNPROVEN"))).toEqual([
      'declarations[0].theorems[0]: "UNPROVEN" but theorems[0] (T) is re-judged PROVEN',
    ])
  })
  it("rejects a declaration's UNPROVEN flipped to PROVEN (the soundness direction), in every row that lists it", () => {
    expect(edit((d) => void (d.declarations[0].theorems[1].status = "PROVEN"))).toEqual([
      'declarations[0].theorems[1]: "PROVEN" but theorems[1] (U) is re-judged UNPROVEN',
    ])
    expect(edit((d) => void (d.declarations[1].theorems[0].status = "PROVEN"))).toEqual([
      'declarations[1].theorems[0]: "PROVEN" but theorems[1] (U) is re-judged UNPROVEN',
    ])
  })
  it("re-judges the declaration from the recorded evidence, not from the recorded top-level status", () => {
    // sorryAx joins T's axioms; the top-level and the declaration row still say PROVEN: both are violations.
    expect(edit((d) => void d.theorems[0].axioms.push("sorryAx"))).toEqual([
      'theorems[0]: "PROVEN" but depends on sorryAx (re-judged UNPROVEN)',
      'declarations[0].theorems[0]: "PROVEN" but theorems[0] (T) is re-judged UNPROVEN',
      "summary.declarationsWithProvenTheorems: recorded 1, re-judged 0",
      "summary.proven: recorded 2, re-judged 1",
      "summary.unproven: recorded 1, re-judged 2",
    ])
  })
  it("rejects the T-CLAIM-02 reviewer's tampering: one row flipped and summary.proven = 99999", () => {
    const v = edit((d) => {
      d.declarations[0].theorems[0].status = "UNPROVEN"
      d.summary.proven = 99999
    })
    expect(v).toContain('declarations[0].theorems[0]: "UNPROVEN" but theorems[0] (T) is re-judged PROVEN')
    expect(v).toContain("summary.proven: recorded 99999, re-judged 2")
  })
  it("rejects a row naming a theorem that is not in theorems", () => {
    expect(edit((d) => void d.declarations[1].theorems.push({ name: "Ghost", status: "PROVEN" }))).toEqual(['declarations[1].theorems[1]: theorem "Ghost" is not in theorems'])
  })
  it("rejects a theorem listed under a declaration it is not about, and an about entry its row does not list", () => {
    expect(edit((d) => void d.declarations[1].theorems.push({ name: "T", status: "PROVEN" }))).toEqual([
      'declarations[1].theorems[1]: theorems[0] is not about declaration "d2"',
      "summary.declarationsWithProvenTheorems: recorded 1, re-judged 2",
    ])
    expect(edit((d) => void d.declarations[1].theorems.pop())).toEqual(['theorems[1]: about "d2" but declarations[1].theorems does not list it'])
    // An about entry naming no declaration of the document (an external) is not a violation.
    expect(edit((d) => void d.theorems[2].about.push("ext:Math.max"))).toEqual(['summary.theoremsAboutNoDeclaration: recorded 1, re-judged 0'])
  })
  it("rejects a duplicate theorem name, a theorem listed twice in a row and a duplicate declaration id", () => {
    expect(edit((d) => void d.theorems.push(JSON.parse(JSON.stringify(d.theorems[0]))))[0]).toBe('theorems[3]: duplicate theorem name "T" (first at theorems[0])')
    expect(edit((d) => void d.declarations[0].theorems.push({ name: "T", status: "PROVEN" }))[0]).toBe('declarations[0].theorems[2]: theorem "T" is listed twice in the declaration')
    expect(edit((d) => void (d.declarations[1].id = "d1")).join("\n")).toContain('declarations[1]: duplicate declaration id "d1" (first at declarations[0])')
  })
  // One located violation per summary key, each recomputed from the evidence the document records.
  for (const key of Object.keys(SUMMARY)) {
    it(`re-judges summary.${key}`, () => {
      const recorded = rich().summary[key as keyof typeof SUMMARY]
      expect(edit((d) => void (d.summary[key] = recorded + 1))).toEqual([`summary.${key}: recorded ${recorded + 1}, re-judged ${recorded}`])
      expect(edit((d) => void (d.summary[key] = recorded - 1))).toEqual([`summary.${key}: recorded ${recorded - 1}, re-judged ${recorded}`])
      expect(edit((d) => void delete d.summary[key])).toEqual([`summary.${key}: recorded undefined, re-judged ${recorded}`])
    })
  }
  it("recomputes the row-derived counts from the rows' extraction, translation and build", () => {
    expect(
      edit((d) => {
        d.declarations[0].extraction.status = "refused"
        d.declarations[0].translation.status = "refused"
        d.declarations[0].build = "missing"
      }),
    ).toEqual([
      "summary.extracted: recorded 2, re-judged 1",
      "summary.extractionRefused: recorded 0, re-judged 1",
      "summary.translated: recorded 2, re-judged 1",
      "summary.translationRefused: recorded 0, re-judged 1",
      "summary.built: recorded 2, re-judged 1",
    ])
  })
  it("counts declarationsWithProvenTheorems by the re-judged theorems, once per declaration", () => {
    // d1 would list two PROVEN theorems: still one declaration.
    expect(
      edit((d) => {
        d.theorems[1].axioms = ["propext"]
        delete d.theorems[1].reason
        d.theorems[1].status = "PROVEN"
        d.declarations[0].theorems[1].status = "PROVEN"
        d.declarations[1].theorems[0].status = "PROVEN"
        d.summary.proven = 3
        d.summary.unproven = 0
        d.summary.declarationsWithProvenTheorems = 2
      }),
    ).toEqual([])
  })
  it("never throws on a malformed document, locating each problem", () => {
    const messy = (over: Record<string, unknown>) => claimInvariants({ ...(rich() as object), ...over })
    expect(messy({ declarations: [null, 3, { id: "d1" }, declRow("d2")] }).join("\n")).toContain("declarations[0]: not an object")
    expect(messy({ declarations: "x" })).toContain("declarations: missing or not an array")
    expect(messy({ declarations: [{ id: "d1", theorems: [null, { name: 3 }] }] }).join("\n")).toContain("declarations[0].theorems[0]: not a {name, status} record")
    expect(messy({ summary: null })).toContain("summary: missing")
    expect(messy({ theorems: [null, { name: "T" }] }).length).toBeGreaterThan(0)
  })
})

/** A well-formed Lean side (`--lean-replay off`), which every REFUTED and unconfirmed row carries (spec 010 section 7). */
const LEAN = { k: "skipped", reason: "disabled" }
const row = (over: Record<string, unknown>) => ({ module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3, ...over })
const analyzeDoc = (functions: unknown[], summary: Record<string, number>, modules: unknown = [{ path: "a.ts", tsirHash: H("a") }]) => ({
  reportVersion: "smt-analyze/4",
  modules,
  summary: { functions: 0, refuted: 0, unconfirmed: 0, bounded: 0, unknown: 0, ...summary },
  functions,
})

describe("claimInvariants: smt-analyze/4", () => {
  const refutedRow = row({ verdict: "REFUTED", depth: undefined, input: { x: { int: "1" } }, result: { actual: 0 }, lean: LEAN })
  it("accepts a consistent document", () => {
    const rows = [row({}), row({ query: "no-fail", depth: 2 }), { ...refutedRow, fn: "g" }, row({ fn: "h", verdict: "unconfirmed", reason: "havoc", lean: LEAN }), row({ fn: "k", verdict: "unknown", query: undefined, reason: "timeout" })]
    expect(claimInvariants(analyzeDoc(rows, { functions: 4, bounded: 1, refuted: 1, unconfirmed: 1, unknown: 1 }))).toEqual([])
  })
  it("judges a function by all its rows: a BOUNDED row beside an unknown one is unknown", () => {
    const rows = [row({}), row({ query: "no-fail", verdict: "unknown", depth: undefined, reason: "t" })]
    expect(claimInvariants(analyzeDoc(rows, { functions: 1, unknown: 1 }))).toEqual([])
    expect(claimInvariants(analyzeDoc(rows, { functions: 1, bounded: 1 }))).toEqual(["summary.bounded: recorded 1, re-judged 0", "summary.unknown: recorded 0, re-judged 1"])
  })
  it("rejects a REFUTED row without the replay record", () => {
    expect(claimInvariants(analyzeDoc([{ ...refutedRow, result: undefined }], { functions: 1, refuted: 1 }))).toEqual(["functions[0]: REFUTED without the replay record (input and result)"])
    expect(claimInvariants(analyzeDoc([{ ...refutedRow, input: undefined }], { functions: 1, refuted: 1 }))).toHaveLength(1)
  })
  it("rejects an unconfirmed row without a reason", () => {
    expect(claimInvariants(analyzeDoc([row({ verdict: "unconfirmed", lean: LEAN })], { functions: 1, unconfirmed: 1 }))).toEqual(["functions[0]: unconfirmed without a reason"])
  })
  it("rejects a BOUNDED row without a depth or with a replay record", () => {
    expect(claimInvariants(analyzeDoc([row({ depth: undefined })], { functions: 1, bounded: 1 }))).toEqual(["functions[0]: BOUNDED without a depth"])
    expect(claimInvariants(analyzeDoc([row({ input: {} })], { functions: 1, bounded: 1 }))).toEqual(["functions[0]: BOUNDED carries a replay record"])
  })
  it("rejects a summary that disagrees with the rows, and an unknown verdict word", () => {
    expect(claimInvariants(analyzeDoc([row({})], { functions: 1, refuted: 1 }))).toEqual(["summary.refuted: recorded 1, re-judged 0", "summary.bounded: recorded 0, re-judged 1"])
    expect(claimInvariants(analyzeDoc([row({ verdict: "PROVEN" })], { functions: 1 }))[0]).toContain("is not REFUTED")
  })
  it("requires well-formed modules", () => {
    expect(claimInvariants(analyzeDoc([], {}, [{ path: "a.ts", tsirHash: "short" }]))[0]).toContain("modules[0]")
    expect(claimInvariants(analyzeDoc([], {}, null))[0]).toContain("modules")
  })

  // T-CLAIM-03: the TS side of the replay (T-RUN-03's `replayStatus`) is validated against the level of its row.
  describe("replayStatus", () => {
    const refuted = (status: unknown) => ({ module: "a.ts", fn: "f", verdict: "REFUTED", query: "spec", input: { x: 1 }, result: { actual: 0 }, lean: LEAN, replayStatus: status })
    const unconfirmed = (status: unknown) => ({ module: "a.ts", fn: "f", verdict: "unconfirmed", query: "spec", reason: "r", lean: LEAN, replayStatus: status })
    it("accepts a REFUTED row whose replay ran (ok or thrown) and an unconfirmed row of any status but thrown", () => {
      for (const status of ["ok", "thrown"]) expect(claimInvariants(analyzeDoc([refuted(status)], { functions: 1, refuted: 1 })), status).toEqual([])
      for (const status of ["ok", "outside", "failed", "timeout"]) expect(claimInvariants(analyzeDoc([unconfirmed(status)], { functions: 1, unconfirmed: 1 })), status).toEqual([])
    })
    it("rejects an unconfirmed row whose replay threw: a throw on admitted inputs confirms (T-PS-25)", () => {
      expect(claimInvariants(analyzeDoc([unconfirmed("thrown")], { functions: 1, unconfirmed: 1 }))).toEqual([
        "functions[0]: unconfirmed but its replay facts re-derive a confirmation (the replay threw, replayStatus thrown)",
        "summary.refuted: recorded 0, re-judged 1",
        "summary.unconfirmed: recorded 1, re-judged 0",
      ])
    })
    it("accepts a row with no replayStatus (a document from before T-RUN-03)", () => {
      expect(claimInvariants(analyzeDoc([refuted(undefined)], { functions: 1, refuted: 1 }))).toEqual([])
    })
    it("rejects an unknown replayStatus", () => {
      expect(claimInvariants(analyzeDoc([unconfirmed("crashed")], { functions: 1, unconfirmed: 1 }))).toEqual(['functions[0]: replayStatus "crashed" is not ok, thrown, outside, failed or timeout'])
      expect(claimInvariants(analyzeDoc([unconfirmed(3)], { functions: 1, unconfirmed: 1 }))).toEqual(["functions[0]: replayStatus 3 is not ok, thrown, outside, failed or timeout"])
    })
    it("rejects a REFUTED row whose replay did not run to an outcome", () => {
      for (const status of ["outside", "failed", "timeout"]) {
        expect(claimInvariants(analyzeDoc([refuted(status)], { functions: 1, refuted: 1 })), status).toEqual([`functions[0]: REFUTED but its replayStatus is ${status} (only ok or thrown confirm)`])
      }
    })
    it("rejects an outside, failed or timeout row whose level is not unconfirmed", () => {
      for (const status of ["outside", "failed", "timeout"]) {
        for (const verdict of ["BOUNDED", "unknown"]) {
          const r = row({ verdict, replayStatus: status, reason: "r" })
          const problems = claimInvariants(analyzeDoc([r], { functions: 1, [verdict === "BOUNDED" ? "bounded" : "unknown"]: 1 }))
          expect(problems, `${verdict} ${status}`).toContain(`functions[0]: replayStatus ${status} but the level is "${verdict}", not unconfirmed`)
        }
      }
    })
  })

  // T-PS-26: spec 010 section 7 puts the Lean side (`lean`, the LeanReplay of the reported attempt) on every REFUTED
  // and unconfirmed row and bench entry. A replay that silently stopped asking the oracle is a violation, not a pass.
  describe("the Lean side of a counterexample row (T-PS-26)", () => {
    const WELL_FORMED = [
      { k: "agree" },
      { k: "diverge", kind: "ok/ok", ts: "ok 1", lean: "ok 2" },
      { k: "outside", reason: "crash" },
      { k: "harness", detail: "an answer line with no request pending" },
      { k: "skipped", reason: "disabled" },
    ]
    const MALFORMED: readonly (readonly [unknown, string])[] = [
      [undefined, "without its Lean side (lean)"],
      [null, "lean is not a {k} record"],
      ["agree", "lean is not a {k} record"],
      [[], "lean is not a {k} record"],
      [{}, "lean is not a {k} record"],
      [{ k: 1 }, "lean is not a {k} record"],
      [{ k: "nonsense" }, 'lean.k "nonsense" is not agree, diverge, outside, harness or skipped'],
      [{ k: "diverge", ts: "1", lean: "2" }, "lean is diverge without kind, ts and lean"],
      [{ k: "diverge", kind: "ok/ok", lean: "2" }, "lean is diverge without kind, ts and lean"],
      [{ k: "diverge", kind: "ok/ok", ts: "1" }, "lean is diverge without kind, ts and lean"],
      [{ k: "outside" }, "lean is outside without a reason"],
      [{ k: "harness" }, "lean is harness without a detail"],
      [{ k: "skipped" }, "lean is skipped without a reason"],
      [{ k: "skipped", reason: "" }, "lean is skipped without a reason"],
    ]
    const functionRow = (verdict: string, lean: unknown) =>
      analyzeDoc([row({ verdict, depth: 1, reason: "r", input: { x: { int: "1" } }, result: { actual: true }, replayStatus: "ok", lean })], { functions: 1, [verdict === "REFUTED" ? "refuted" : "unconfirmed"]: 1 })
    const benchEntry = (verdict: string, lean: unknown) => ({
      ...analyzeDoc([], {}),
      bench: {
        entries: BENCH_CATALOGUE.map((c, i) => ({ bug: c.bug, module: BENCH_MODULE, fn: c.fn, verdict: i === 0 ? verdict : "REFUTED", query: "spec", reason: "r", input: { x: 1 }, result: { actual: 0 }, replayStatus: "ok", lean: i === 0 ? lean : LEAN })),
        confirmedCount: verdict === "REFUTED" ? 4 : 3,
      },
    })
    const PLACES = [
      ["functions[0]", functionRow],
      [`bench.entries[0] ("v:${BENCH_MODULE}#${BENCH_CATALOGUE[0]!.fn}")`, benchEntry],
    ] as const
    for (const [where, doc] of PLACES) {
      for (const verdict of ["REFUTED", "unconfirmed"]) {
        it(`${where}, ${verdict}: every well-formed LeanReplay passes`, () => {
          for (const lean of WELL_FORMED) expect(claimInvariants(doc(verdict, lean)), lean.k).toEqual([])
        })
        it(`${where}, ${verdict}: a missing or malformed one is exactly one violation, located at the row`, () => {
          for (const [lean, problem] of MALFORMED) {
            expect(claimInvariants(doc(verdict, lean)), JSON.stringify(lean)).toEqual([`${where}: ${lean === undefined ? `${verdict} ` : ""}${problem}`])
          }
        })
      }
    }
    it("asks nothing of a row that replayed nothing (BOUNDED, unknown)", () => {
      expect(claimInvariants(analyzeDoc([row({}), row({ fn: "g", verdict: "unknown", reason: "t" })], { functions: 2, bounded: 1, unknown: 1 }))).toEqual([])
    })
    it("fails the combined report as an smt input violation, and changes no level", () => {
      const withLean = (lean: unknown) =>
        build((w) => {
          w.smt.functions = [{ module: "a.ts", fn: "f", verdict: "unconfirmed", query: "spec", reason: "r", input: { x: { int: "1" } }, result: { actual: true }, lean, replayStatus: "ok" }, w.smt.functions[1]]
          resum(w)
        })
      expect(withLean(LEAN).verdict).toBe("pass")
      for (const [lean, problem] of [[undefined, "unconfirmed without its Lean side (lean)"], [{ k: "nonsense" }, 'lean.k "nonsense" is not agree, diverge, outside, harness or skipped']] as const) {
        const d = withLean(lean)
        expect(d.verdictReasons).toEqual([`smt input: functions[0]: ${problem}`])
        expect(d.summary).toEqual(withLean(LEAN).summary)
        expect(claimInvariants(plain(d))).toEqual([])
      }
    })
  })

  // T-PS-25 (INV-EL-011's stated limit, CCR-EL-286): the judge re-derives a row's replay confirmation from its recorded
  // facts the way reify decided it (a replay that threw confirms; a returned no-fail replay confirms iff its result is
  // not a safe integer). Only a `spec` query whose replay returned is confirmed against the ensures, which the
  // document does not carry, so for that row alone the judge reads `replay.confirmed` from the verdict word and
  // cannot authenticate it. What it does bind is everything around the word: the summary, the replay record a
  // REFUTED row needs, and a replayStatus that ran. The defence against such a relabelled row is re-running the
  // analysis (check-step 90's fresh pipeline), not this check. The rows are the task's probe on
  // `fixtures/analyze-claims/` (squareIsNonNegative, which its replay did not confirm).
  describe("a row relabelled unconfirmed -> REFUTED (T-PS-25)", () => {
    const honest = {
      module: "claims.ts",
      fn: "squareIsNonNegative",
      verdict: "unconfirmed",
      depth: 1,
      query: "spec",
      reason: "not confirmed (havoc over-approximation): the real result satisfies every ensures (the encoding disagrees with real TypeScript)",
      input: { x: { frac: "-0.5" } },
      result: { actual: true },
      lean: { k: "skipped", reason: "disabled" },
      findings: [],
      replayStatus: "ok",
    }
    const forged = { ...honest, verdict: "REFUTED" }
    const doc = (r: unknown, summary: Record<string, number>) => analyzeDoc([r], summary, [{ path: "claims.ts", tsirHash: H("a") }])
    it("passes claimInvariants once the summary is re-summed: the verdict word is the recorded confirmation (the stated limit)", () => {
      expect(claimInvariants(doc(honest, { functions: 1, unconfirmed: 1 }))).toEqual([])
      expect(claimInvariants(doc(forged, { functions: 1, refuted: 1 }))).toEqual([])
    })
    it("is caught when the summary is left as recorded (BDD-S51), when its replay did not run to an outcome, or without its replay record", () => {
      expect(claimInvariants(doc(forged, { functions: 1, unconfirmed: 1 }))).toEqual(["summary.refuted: recorded 0, re-judged 1", "summary.unconfirmed: recorded 1, re-judged 0"])
      expect(claimInvariants(doc({ ...forged, replayStatus: "failed" }, { functions: 1, refuted: 1 }))).toEqual(["functions[0]: REFUTED but its replayStatus is failed (only ok or thrown confirm)"])
      expect(claimInvariants(doc({ ...forged, result: undefined }, { functions: 1, refuted: 1 }))).toEqual(["functions[0]: REFUTED without the replay record (input and result)"])
    })
    it("is headlined REFUTED by the combined report, whose verdict then fails", () => {
      const d = build((w) => {
        w.smt.functions = [{ ...forged, module: "a.ts", fn: "f" }, w.smt.functions[1]]
        resum(w)
      })
      expect(decl(d, "v:a.ts#f").spec.headline).toMatchObject({ level: "REFUTED", witness: { source: "smt-replay", query: "spec", input: [{ x: { frac: "-0.5" } }], outcome: { actual: true } } })
      expect(d.verdict).toBe("fail")
      expect(claimInvariants(plain(d))).toEqual([])
    })
  })

  // T-PS-25 (review finding F1): where the row's recorded facts decide the confirmation, the verdict word is checked
  // against them. The rows are `ts-lean analyze --lean-replay off` on `fixtures/analyze-claims/` as recorded.
  describe("a row whose replay facts decide its confirmation (T-PS-25)", () => {
    const fixtureRows = [
      { module: "claims.ts", fn: "countIsNonNegative", verdict: "BOUNDED", depth: 3, query: "spec" },
      { module: "claims.ts", fn: "firstIsBoolean", verdict: "unknown", query: "spec", reason: "a model escape is reachable (the bounded model cannot represent what follows): array read out of bounds (undefined)" },
      { module: "claims.ts", fn: "flagAsBit", verdict: "BOUNDED", depth: 3, query: "spec" },
      { module: "claims.ts", fn: "flagAsBit", verdict: "BOUNDED", depth: 3, query: "no-fail" },
      { module: "claims.ts", fn: "grantIgnoringRevocation", verdict: "REFUTED", depth: 1, query: "spec", reason: "an ensures clause is violated by the real result", input: { allowed: true, revoked: true }, result: { actual: false, expected: true }, lean: { k: "skipped", reason: "disabled" }, findings: [], replayStatus: "ok" },
      {
        module: "claims.ts",
        fn: "squareIsNonNegative",
        verdict: "unconfirmed",
        depth: 1,
        query: "spec",
        reason: "not confirmed (havoc over-approximation): the real result satisfies every ensures (the encoding disagrees with real TypeScript) (3 further model(s) re-solved with the replayed inputs blocked, none confirmed)",
        input: { x: { frac: "-0.5" } },
        result: { actual: true },
        lean: { k: "skipped", reason: "disabled" },
        findings: [],
        replayStatus: "ok",
      },
    ] as const
    const fixtureSummary = { functions: 5, refuted: 1, unconfirmed: 1, bounded: 2, unknown: 1 }
    const fixtureDoc = (rows: readonly unknown[], summary: Record<string, number>) => analyzeDoc([...rows], summary, [{ path: "claims.ts", tsirHash: H("a") }])
    /** The fixture with row `i` replaced by `over` applied to it. */
    const withRow = (i: number, over: Record<string, unknown>) => fixtureRows.map((r, j) => (j === i ? { ...r, ...over } : r))
    it("the real fixture rows give no violation", () => {
      expect(claimInvariants(fixtureDoc(fixtureRows, fixtureSummary))).toEqual([])
    })
    it("probe A: a no-fail row relabelled REFUTED whose recorded result is a safe integer is named, summary re-summed", () => {
      const rows = withRow(3, { verdict: "REFUTED", depth: 1, input: { b: true }, result: { actual: { int: "1" } }, reason: "forged", lean: LEAN, replayStatus: "ok" })
      expect(claimInvariants(fixtureDoc(rows, { ...fixtureSummary, refuted: 2, bounded: 1 }))).toContain(
        'functions[3]: REFUTED but its replay facts re-derive no confirmation (a no-fail replay returned {"int":"1"}, a safe integer)',
      )
    })
    it("probe B: a spec row whose replay threw, left unconfirmed, is named", () => {
      const rows = withRow(5, { replayStatus: "thrown", result: { threw: "Error: boom" } })
      expect(claimInvariants(fixtureDoc(rows, fixtureSummary))).toContain("functions[5]: unconfirmed but its replay facts re-derive a confirmation (the replay threw, replayStatus thrown)")
    })
    describe("a returned no-fail replay confirms iff its result is not a safe integer (the int bound is ±(2^53 − 1))", () => {
      const noFail = (verdict: string, actual: unknown) => ({ module: "a.ts", fn: "f", verdict, depth: 1, query: "no-fail", reason: "r", input: { x: { int: "1" } }, result: { actual }, lean: LEAN, replayStatus: "ok" })
      const problems = (verdict: string, actual: unknown) => claimInvariants(analyzeDoc([noFail(verdict, actual)], { functions: 1, [verdict === "REFUTED" ? "refuted" : "unconfirmed"]: 1 }))
      // -0 is a safe integer (`Number.isSafeInteger(-0)`, the replay's own test, packages/smt/src/reify.ts): `{negZero: true}` is SAFE
      const SAFE = [{ int: "0" }, { int: "1" }, { int: "9007199254740991" }, { int: "-9007199254740991" }, { negZero: true }]
      const UNSAFE = [{ int: "9007199254740992" }, { int: "-9007199254740992" }, { int: "123456789012345678901" }, { frac: "0.5" }, "NaN", "+Inf", "-Inf", true, { utf16: [97] }, { unencodable: "5n" }, { int: "01" }, { int: "1", negZero: true }, { negZero: false }, { negZero: "true" }]
      it("the predicate agrees with Number.isSafeInteger on every canonical number it decodes", () => {
        const NUMBERS = [...SAFE, { int: "9007199254740992" }, { int: "-9007199254740992" }, { int: "123456789012345678901" }, { frac: "0.5" }, "NaN", "+Inf", "-Inf"]
        for (const actual of NUMBERS) {
          const safe = Number.isSafeInteger(decodeNumber(fromJson(actual)))
          expect(problems(safe ? "unconfirmed" : "REFUTED", actual), JSON.stringify(actual)).toEqual([])
          const word = safe ? "REFUTED" : "unconfirmed"
          expect(problems(word, actual), JSON.stringify(actual)).toContain(
            `functions[0]: ${word} but its replay facts re-derive ${safe ? "no confirmation" : "a confirmation"} (a no-fail replay returned ${JSON.stringify(actual)}, ${safe ? "a safe integer" : "not a safe integer"})`,
          )
        }
      })
      it("the honest -0 row (a no-fail replay that returned -0, unconfirmed with the replay's reason) passes", () => {
        const row = { ...noFail("unconfirmed", { negZero: true }), reason: "the real result 0 is a safe integer" }
        expect(claimInvariants(analyzeDoc([row], { functions: 1, unconfirmed: 1 }))).toEqual([])
      })
      it("a safe integer: unconfirmed passes, REFUTED is named", () => {
        for (const actual of SAFE) {
          expect(problems("unconfirmed", actual), JSON.stringify(actual)).toEqual([])
          expect(problems("REFUTED", actual)[0], JSON.stringify(actual)).toBe(`functions[0]: REFUTED but its replay facts re-derive no confirmation (a no-fail replay returned ${JSON.stringify(actual)}, a safe integer)`)
        }
      })
      it("anything else: REFUTED passes, unconfirmed is named", () => {
        for (const actual of UNSAFE) {
          expect(problems("REFUTED", actual), JSON.stringify(actual)).toEqual([])
          expect(problems("unconfirmed", actual)[0], JSON.stringify(actual)).toBe(`functions[0]: unconfirmed but its replay facts re-derive a confirmation (a no-fail replay returned ${JSON.stringify(actual)}, not a safe integer)`)
        }
      })
      it("a returned no-fail replay with no recorded result confirms nothing", () => {
        const r = { ...noFail("REFUTED", 0), result: { threw: "x" } }
        expect(claimInvariants(analyzeDoc([r], { functions: 1, refuted: 1 }))[0]).toBe("functions[0]: REFUTED but its replay facts re-derive no confirmation (a returned no-fail replay without a recorded result (result.actual))")
      })
      it("a spec row's returned result is not read (the stated limit): either word passes with a safe-integer result", () => {
        for (const verdict of ["REFUTED", "unconfirmed"]) {
          const r = { ...noFail(verdict, { int: "1" }), query: "spec" }
          expect(claimInvariants(analyzeDoc([r], { functions: 1, [verdict === "REFUTED" ? "refuted" : "unconfirmed"]: 1 })), verdict).toEqual([])
        }
      })
    })
    it("the combined report headlines the re-derived level, not the word", () => {
      const d = build((w) => {
        w.smt.functions = [{ module: "a.ts", fn: "f", verdict: "unconfirmed", depth: 1, query: "spec", reason: "r", input: { x: { int: "1" } }, result: { threw: "boom" }, lean: LEAN, replayStatus: "thrown" }, w.smt.functions[1]]
        resum(w)
      })
      expect(decl(d, "v:a.ts#f").spec.headline.level).toBe("REFUTED")
      expect(d.verdictReasons).toContain("smt input: functions[0]: unconfirmed but its replay facts re-derive a confirmation (the replay threw, replayStatus thrown)")
    })
  })

  // T-CLAIM-03: the seeded-bug bench is judged like the rows: a REFUTED entry has its replay record.
  // T-CLAIM-09 (C08.11): each entry names its seeded bug, its module and its function, and the entries are exactly the
  // bench catalogue's functions, each once: a violation is located by index and by the declaration id the entry names.
  describe("bench", () => {
    const BUG = BENCH_CATALOGUE[0]!
    const entry = (over: Record<string, unknown>) => ({ bug: BUG.bug, module: BENCH_MODULE, fn: BUG.fn, verdict: "REFUTED", query: "spec", input: { x: 1 }, result: { actual: 0 }, lean: LEAN, replayStatus: "ok", ...over })
    /** The other three catalogue functions, REFUTED by spec, so a document under test has a complete bench. */
    const rest = BENCH_CATALOGUE.slice(1).map((c) => entry({ bug: c.bug, fn: c.fn }))
    const withBench = (entries: unknown[], confirmedCount: number) => ({ ...analyzeDoc([], {}), bench: { entries, confirmedCount } })
    /** A complete bench whose first entry is `first` (the entry under test). */
    const full = (first: unknown, confirmedCount = 4) => withBench([first, ...rest], confirmedCount)
    const WHERE = `bench.entries[0] ("v:${BENCH_MODULE}#${BUG.fn}")`
    it("accepts the four catalogue functions, each once", () => {
      expect(claimInvariants(full(entry({})))).toEqual([])
      expect(claimInvariants(full(entry({ verdict: "BOUNDED", query: undefined, input: undefined, result: undefined, replayStatus: undefined }), 3))).toEqual([])
      expect(claimInvariants(full(entry({ verdict: "unconfirmed", reason: "r", input: undefined, result: undefined, replayStatus: "outside" }), 3))).toEqual([])
    })
    it("rejects a REFUTED entry without its replay record, and a count that disagrees with the entries", () => {
      expect(claimInvariants(full(entry({ input: undefined })))).toEqual([`${WHERE}: REFUTED without the replay record (input and result)`])
      expect(claimInvariants(full(entry({}), 3))).toEqual(["bench.confirmedCount: recorded 3, re-judged 4"])
      expect(claimInvariants(full(entry({ query: "no-fail" }), 4))).toEqual(["bench.confirmedCount: recorded 4, re-judged 3"])
    })
    it("applies the replayStatus rules, an unconfirmed reason and the level words to entries, located by module and function", () => {
      expect(claimInvariants(full(entry({ replayStatus: "timeout" })))).toEqual([`${WHERE}: REFUTED but its replayStatus is timeout (only ok or thrown confirm)`])
      expect(claimInvariants(full(entry({ verdict: "unconfirmed", reason: undefined, input: undefined, result: undefined }), 3))).toEqual([`${WHERE}: unconfirmed without a reason`])
      expect(claimInvariants(full(entry({ verdict: "PROVEN" }), 3))[0]).toContain(`${WHERE}: verdict "PROVEN" is not REFUTED`)
      expect(claimInvariants(full(entry({ verdict: "BOUNDED" }), 3))).toEqual([`${WHERE}: BOUNDED carries a replay record`])
    })
    it("a bench that is not an entry list is a violation", () => {
      expect(claimInvariants({ ...analyzeDoc([], {}), bench: {} })).toEqual(["bench.entries: missing or not an array"])
      expect(claimInvariants(withBench([null], 0))[0]).toBe("bench.entries[0]: not a {bug, module, fn, verdict} entry")
    })
    it("an entry without a module or a function is not an entry (the old {bug, verdict} entry of smt-analyze/3)", () => {
      for (const missing of ["module", "fn", "bug", "verdict"]) {
        expect(claimInvariants(full(entry({ [missing]: undefined }))), missing).toContain("bench.entries[0]: not a {bug, module, fn, verdict} entry")
      }
      expect(claimInvariants(full(entry({ fn: 7 })))).toContain("bench.entries[0]: not a {bug, module, fn, verdict} entry")
    })
    it("a ghost function (not a function of the bench) is a violation naming it", () => {
      const problems = claimInvariants(full(entry({ fn: "ghost" })))
      expect(problems).toContain(`bench.entries[0] ("v:${BENCH_MODULE}#ghost"): "ghost" is not a bench function`)
      // and the function it replaced has no entry
      expect(problems).toContain(`bench.entries: no entry for ${BENCH_MODULE}#${BUG.fn} (the bench runs every seeded function)`)
    })
    it("a swapped module is a violation naming it, and so does the function missing from the bench module", () => {
      const problems = claimInvariants(full(entry({ module: "apps/other.ts" })))
      expect(problems).toContain(`bench.entries[0] ("v:apps/other.ts#${BUG.fn}"): module "apps/other.ts" is not the bench module ${BENCH_MODULE}`)
      expect(problems).toContain(`bench.entries: no entry for ${BENCH_MODULE}#${BUG.fn} (the bench runs every seeded function)`)
    })
    it("a bug swapped onto another function, or an unknown bug, is a violation", () => {
      const other = BENCH_CATALOGUE[1]!
      expect(claimInvariants(full(entry({ bug: other.bug })))).toContain(`${WHERE}: the seeded bug "${other.bug}" is carried by "${other.fn}", not "${BUG.fn}"`)
      expect(claimInvariants(full(entry({ bug: "made-up" })))).toContain(`${WHERE}: "made-up" is not a seeded bug of the bench`)
    })
    it("a duplicated entry is a violation naming the first one, and the function it displaced has none", () => {
      const dup = withBench([entry({}), entry({}), ...BENCH_CATALOGUE.slice(2).map((c) => entry({ bug: c.bug, fn: c.fn }))], 4)
      const problems = claimInvariants(dup)
      expect(problems).toContain(`bench.entries[1] ("v:${BENCH_MODULE}#${BUG.fn}"): repeats bench.entries[0]`)
      expect(problems).toContain(`bench.entries: no entry for ${BENCH_MODULE}#${BENCH_CATALOGUE[1]!.fn} (the bench runs every seeded function)`)
    })
    it("an entry repeated three times names the FIRST occurrence each time (not the previous one)", () => {
      const triple = withBench([entry({}), entry({}), entry({}), ...BENCH_CATALOGUE.slice(3).map((c) => entry({ bug: c.bug, fn: c.fn }))], 4)
      const problems = claimInvariants(triple)
      expect(problems).toContain(`bench.entries[1] ("v:${BENCH_MODULE}#${BUG.fn}"): repeats bench.entries[0]`)
      expect(problems).toContain(`bench.entries[2] ("v:${BENCH_MODULE}#${BUG.fn}"): repeats bench.entries[0]`)
    })
    it("a bench that dropped an entry is a violation naming the missing function", () => {
      expect(claimInvariants(withBench([entry({}), ...rest.slice(0, 1)], 2))).toEqual(
        BENCH_CATALOGUE.slice(2).map((c) => `bench.entries: no entry for ${BENCH_MODULE}#${c.fn} (the bench runs every seeded function)`),
      )
      expect(claimInvariants(withBench([], 0))).toHaveLength(4)
    })
    it("a name a forged document chose is printed bounded", () => {
      const long = "g".repeat(5000)
      const problems = claimInvariants(full(entry({ fn: long })))
      expect(problems.every((p) => p.length < 800), problems.map((p) => p.length).join(",")).toBe(true)
      expect(problems.join("\n")).toContain("...[truncated]")
    })
    it("the catalogue is the four seeded bugs, one function each, in the bench module", () => {
      expect(BENCH_MODULE).toBe("bench.ts")
      expect(BENCH_CATALOGUE.map((c) => c.bug)).toEqual(["wrong-arithmetic-op", "emod-vs-tmod", "off-by-one-bound", "dropped-negation"])
      expect(new Set(BENCH_CATALOGUE.map((c) => c.fn)).size).toBe(4)
    })
  })
})

describe("claimInvariants: tsl-drt-report/2", () => {
  const drt = (over: Record<string, unknown> = {}) => ({
    format: "tsl-drt-report/2",
    profile: "pr",
    seed: 1,
    modules: [{ path: "a.ts", tsirHash: H("a") }],
    functions: [{ id: "f", agree: 3, status: "ok" }],
    ...over,
  })
  it("accepts raw evidence", () => {
    expect(claimInvariants(drt())).toEqual([])
  })
  it("rejects malformed modules", () => {
    expect(claimInvariants(drt({ modules: [{ path: "a.ts", tsirHash: "x" }] }))[0]).toContain("modules[0]")
  })
  it("rejects a field named level and a string that is a level word", () => {
    expect(claimInvariants(drt({ functions: [{ id: "f", level: "x" }] }))).toEqual(["$.functions[0].level: a field named level (the DRT report is raw evidence)"])
    expect(claimInvariants(drt({ functions: [{ id: "f", verdict: "TESTED" }] }))[0]).toContain('"TESTED" is a claim-level word')
    expect(claimInvariants(drt({ functions: [{ note: "untested" }] }))).toHaveLength(1)
  })
})

describe("claimInvariants: unsupported documents", () => {
  it("names the unsupported format", () => {
    expect(claimInvariants({ format: "tsl-report/0" })).toEqual(["unsupported document: tsl-report/0"])
    expect(claimInvariants({ reportVersion: "smt-analyze/2" })).toEqual(["unsupported document: smt-analyze/2"])
    // T-CLAIM-09: the bench entries gained their names (smt-analyze/4); the anonymous-entry format is no longer read
    expect(claimInvariants({ reportVersion: "smt-analyze/3" })).toEqual(["unsupported document: smt-analyze/3"])
    expect(claimInvariants(null)).toEqual(["unsupported document: no format or reportVersion"])
    expect(claimInvariants([])).toEqual(["unsupported document: no format or reportVersion"])
  })
})

/* ---------------- tsl-claims/1 (T-CLAIM-05) ---------------- */

const has = (violations: readonly string[], text: string): boolean => violations.some((v) => v.includes(text))
const refutedRow = (over: Record<string, unknown> = {}) => ({ module: "a.ts", fn: "f", verdict: "REFUTED", query: "spec", input: { x: { int: "1" } }, result: { k: "ok" }, lean: LEAN, replayStatus: "ok", ...over })
const decl = (doc: any, id: string): any => doc.declarations.find((d: any) => d.id === id)
const withRows = (rows: any[], more?: (w: World) => void) => (w: World): void => {
  w.smt.functions = rows
  more?.(w)
  resum(w)
}

describe("combineClaims: every level of every property", () => {
  const clean = combine(world())
  it("is pass on the clean world and its own invariants hold", () => {
    expect(clean.verdict).toBe("pass")
    expect(clean.verdictReasons).toEqual([])
    expect(claimInvariants(plain(clean))).toEqual([])
  })
  it("prints BOUNDED(N) for a spec, TESTED(K, seed) with outOfModel for a fidelity, PROVEN with its ASSUMED entries", () => {
    const f = decl(clean, "v:a.ts#f")
    expect(f.spec.headline).toEqual({ level: "BOUNDED", depth: 3 })
    expect(f.fidelity.headline).toEqual({ level: "TESTED", cases: 10, seed: 7, profile: "pr", outOfModel: 1 })
    expect(f.theorems[0]).toMatchObject({ name: "thm_f", headline: { level: "PROVEN" }, assumed: ["a:1"], boundaries: ["model-fault"], about: ["v:a.ts#f"] })
    expect(f.assumed).toEqual([{ level: "ASSUMED", register: "a:1", kind: "realm" }])
    expect(f.spec.ref).toBe("smt:functions[0]")
    expect(f.fidelity.ref).toBe("drt:functions[0]")
    expect(f.theorems[0].ref).toBe("verify:theorems[0]")
  })
  it("prints the non-claims: unknown (no query), untested (not run), and no property where there is no evidence", () => {
    expect(decl(clean, "v:a.ts#g").spec.headline.level).toBe("unknown")
    expect(decl(clean, "v:b.ts#h").fidelity.headline).toEqual({ level: "untested", reason: "not exported: Node cannot call it" })
    expect(decl(clean, "v:b.ts#h").spec).toBeNull()
    expect(decl(clean, "t:a.ts#T").fidelity).toBeNull()
    expect(decl(clean, "v:b.ts#r").fidelity).toBeNull()
  })
  it("counts headlines per level (ASSUMED counts entries) and names the modules", () => {
    expect(clean.summary).toMatchObject({ PROVEN: 1, BOUNDED: 1, TESTED: 2, unknown: 1, untested: 1, ASSUMED: 1, REFUTED: 0 })
    expect(clean.modules.map((m) => m.path)).toEqual(["a.ts", "b.ts"])
  })
  it("prints an unconfirmed spec as unconfirmed and a REFUTED one with its witness, failing the verdict", () => {
    const u = build(withRows([refutedRow({ verdict: "unconfirmed", reason: "did not reproduce", replayStatus: "ok" })]))
    expect(decl(u, "v:a.ts#f").spec.headline).toEqual({ level: "unconfirmed", reason: "did not reproduce" })
    expect(u.verdict).toBe("pass")
    const r = build(withRows([refutedRow()]))
    expect(decl(r, "v:a.ts#f").spec.headline).toMatchObject({ level: "REFUTED", witness: { source: "smt-replay", query: "spec", input: [{ x: { int: "1" } }], outcome: { k: "ok" } } })
    expect(r.verdict).toBe("fail")
    expect(r.verdictReasons).toContain("v:a.ts#f: spec is REFUTED")
    expect(claimInvariants(plain(r))).toEqual([])
  })
  it("does not pass with proofs whose build code was trusted, whatever their theorems are about (T-P6-472)", () => {
    const reason = "the proof library was built without a wall and its code trusted (a:proof-build)"
    const trusted = (about: string[]) =>
      build((w) => {
        const row = w.verify.declarations.find((d: any) => d.id === "v:a.ts#f")
        Object.assign(w.verify.theorems[0], { status: "CONDITIONAL", reason: "it holds if the build code of the proof library is honest (a:proof-build)", about, assumptions: ["a:1", "a:proof-build"] })
        row.theorems = about.length === 0 ? [] : [{ name: "thm_f", status: "CONDITIONAL" }]
        w.verify.assumptions.push({ id: "a:proof-build", kind: "proof-build", level: "ASSUMED", modules: ["a.ts", "b.ts"], decls: [] })
        Object.assign(w.verify.summary, { proven: 0, conditional: 1, declarationsWithProvenTheorems: 0, theoremsAboutNoDeclaration: about.length === 0 ? 1 : 0 })
      })
    const about = trusted(["v:a.ts#f"])
    expect(decl(about, "v:a.ts#f").theorems[0].headline.level).toBe("CONDITIONAL")
    expect(about.verdictReasons).toEqual([reason, "v:a.ts#f: theorem thm_f is CONDITIONAL: it holds if the build code of the proof library is honest (a:proof-build)"])
    expect(claimInvariants(plain(about))).toEqual([])
    // A theorem that leaves the assumption out would be read as PROVEN: the register says that it rests on it.
    const left = plain(about)
    const claim = decl(left, "v:a.ts#f").theorems[0]
    claim.assumed = ["a:1"]
    claim.headline = { level: "PROVEN" }
    expect(claimInvariants(left)).toContain("declarations[1].theorems[0].assumed: missing a:proof-build (an assumption of a declaration it reaches)")
    const none = trusted([])
    expect(none.verdictReasons).toEqual([reason])
    expect(claimInvariants({ ...plain(none), verdict: "pass", verdictReasons: [] })).toEqual([`verdict: pass but ${reason}`])
  })
  it("embeds a counterexample's evidence as {query, tier, replay} only: no exactness (C08.12), a stray one in a document is ignored", () => {
    for (const row of [refutedRow(), refutedRow({ verdict: "unconfirmed", reason: "did not reproduce" })]) {
      const doc = plain(build(withRows([row])))
      const evidence = decl(doc, "v:a.ts#f").spec.evidence[0][0]
      expect(Object.keys(evidence).sort(), String(row.verdict)).toEqual(["query", "replay", "tier"])
      expect(claimInvariants(doc)).toEqual([])
      // A document an older build wrote still carries `exact`: it is accepted and re-judged to the same levels.
      for (const exact of [true, false]) {
        const old = plain(build(withRows([row])))
        decl(old, "v:a.ts#f").spec.evidence[0][0].exact = exact
        expect(claimInvariants(old), `${String(row.verdict)} exact ${String(exact)}`).toEqual([])
      }
    }
  })
  it("a REFUTED row carrying `exact: false` (a havoc model) is refuted all the same, and its replay record is still required", () => {
    const r = build(withRows([refutedRow({ exact: false })]))
    expect(decl(r, "v:a.ts#f").spec.headline.level).toBe("REFUTED")
    expect(claimInvariants(analyzeDoc([refutedRow({ exact: false })], { functions: 1, refuted: 1 }))).toEqual([])
    expect(claimInvariants(analyzeDoc([refutedRow({ exact: false, result: undefined })], { functions: 1, refuted: 1 }))).toEqual(["functions[0]: REFUTED without the replay record (input and result)"])
  })
  it("a confirmed DRT divergence makes the fidelity REFUTED (witness: kind, input, replay) and the document fails", () => {
    const d = build((w) => {
      w.drt.divergences = [{ key: "v:a.ts#g", kind: "value", status: "confirmed", input: [{ int: "3" }], replay: "ts-lean drt --only v:a.ts#g" }]
      w.drt.functions[1].divergences = 1
      w.drt.verdict = "fail"
      w.divergences.divergences = w.drt.divergences
      resum(w)
    })
    expect(decl(d, "v:a.ts#g").fidelity.headline).toMatchObject({ level: "REFUTED", witness: { source: "drt", kind: "value", replay: "ts-lean drt --only v:a.ts#g" } })
    expect(d.verdict).toBe("fail")
    expect(claimInvariants(plain(d))).toEqual([])
  })
  it("is deterministic: two combinations of the same inputs are the same value", () => {
    expect(JSON.stringify(combine(world()))).toBe(JSON.stringify(combine(world())))
  })
})

describe("combineClaims: contradictions, freshness, the cross-property boundary, findings", () => {
  it("a REFUTED spec beside a BOUNDED from another source is a contradiction, listed and failing", () => {
    const d = build(withRows([{ module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3 }, refutedRow()]))
    const spec = decl(d, "v:a.ts#f").spec
    expect(spec.headline.level).toBe("REFUTED")
    expect(spec.supporting).toEqual([{ level: "BOUNDED", depth: 3 }])
    expect(spec.contradiction).toBe(true)
    expect(d.contradictions).toEqual([{ id: "v:a.ts#f", property: "spec", levels: ["BOUNDED", "REFUTED"] }])
    expect(d.verdict).toBe("fail")
    expect(claimInvariants(plain(d))).toEqual([])
  })
  it("a stale smt module (hash differs): stale lists it, the spec is stale (never a claim), the verdict fails", () => {
    const d = build((w) => {
      w.smt.modules = [{ path: "a.ts", tsirHash: "c".repeat(64) }, w.smt.modules[1]]
      resum(w)
    })
    expect(d.stale).toEqual([{ source: "smt", module: "a.ts", reason: expect.stringContaining("module a.ts changed since the evidence was produced") }])
    expect(decl(d, "v:a.ts#f").spec.headline.level).toBe("stale")
    expect(decl(d, "v:a.ts#f").fidelity.headline.level).toBe("TESTED")
    expect(d.verdict).toBe("fail")
    expect(claimInvariants(plain(d))).toEqual([])
  })
  it("a DRT report missing a module, or naming one not in the verified program, is stale per module", () => {
    expect(staleModules({ modules: [{ path: "a.ts", tsirHash: HASH_A }] }, { modules: [] })).toEqual([{ module: "a.ts", reason: "no evidence for module a.ts" }])
    const d = build((w) => {
      w.drt.modules = [w.drt.modules[0], { path: "z.ts", tsirHash: "d".repeat(64) }]
      resum(w)
    })
    expect(d.stale.map((s) => `${s.source}:${s.module}`)).toEqual(["drt:b.ts", "drt:z.ts"])
    expect(decl(d, "v:b.ts#h").fidelity.headline.level).toBe("stale")
  })
  it("a theorem about f whose dependency g has REFUTED fidelity keeps PROVEN, gains fidelity-refuted, and the verdict fails", () => {
    const d = build((w) => {
      w.drt.divergences = [{ key: "v:a.ts#g", kind: "value", status: "confirmed", input: [], replay: "r" }]
      w.drt.functions[1].divergences = 1
      w.divergences.divergences = w.drt.divergences
      resum(w)
    })
    const t = decl(d, "v:a.ts#f").theorems[0]
    expect(t.headline).toEqual({ level: "PROVEN" })
    expect(t.boundaries).toEqual([FIDELITY_REFUTED_BOUNDARY, "model-fault"])
    expect(d.verdictReasons.some((r) => r.includes(`carries the boundary ${FIDELITY_REFUTED_BOUNDARY}`))).toBe(true)
    expect(claimInvariants(plain(d))).toEqual([])
  })
  it("a boundary that verify took from another DRT report is judged again; a pending timer and a harness record count here too (T-P6-607)", () => {
    const old = build((w) => { w.verify.theorems[0].boundaries = ["fidelity-refuted", "model-fault"] })
    expect(decl(old, "v:a.ts#f").theorems[0].boundaries).toEqual(["model-fault"])
    expect(claimInvariants(plain(old))).toEqual([])
    const own = build((w) => {
      w.drt.divergences = [{ key: "v:a.ts#f", kind: "fault", status: "confirmed", input: [], replay: "r" }]
      w.divergences.divergences = w.drt.divergences
      resum(w)
    })
    expect(decl(own, "v:a.ts#f").theorems[0].boundaries, "refuted, which is not uncompared").toEqual(["fidelity-refuted", "model-fault"])
    const pending = build((w) => { w.drt.warnings = [pendingWarning("a.ts", 1)] })
    expect(decl(pending, "v:a.ts#f").fidelity.headline).toEqual({ level: "untested", reason: pendingWarning("a.ts", 1) })
    expect(decl(pending, "v:a.ts#f").theorems[0].boundaries).toEqual(["model-fault", "not-compared"])
    expect(claimInvariants(plain(pending))).toEqual([])
    const lost = build((w) => { w.drt.harness = [{ key: "v:a.ts#f", caseIndex: -1, input: [], detail: "not judged: why" }] })
    expect(decl(lost, "v:a.ts#f").fidelity.headline).toEqual({ level: "untested", reason: "1 harness failure: not judged: why" })
    for (const k of ["unseen", "harnessDetail"]) {
      const forged = plain(pending)
      decl(forged, "v:a.ts#f").fidelity.evidence.drt[k] = 1
      expect(claimInvariants(forged).some((m) => m.includes(`${k}: not a string`)), k).toBe(true)
    }
  })
  it("copies D-06 replay findings, and an oracle replay that diverged makes the fidelity REFUTED (smt-replay-oracle)", () => {
    const d = build(
      withRows([
        refutedRow({
          lean: { k: "diverge", kind: "value", ts: "1", lean: "2" },
          findings: [{ k: "translation-divergence", kind: "value", ts: "1", lean: "2", replay: "cmd" }],
        }),
      ]),
    )
    expect(d.findings).toEqual([{ id: "v:a.ts#f", kind: "translation-divergence", detail: "value: TypeScript 1, Lean 2" }])
    expect(decl(d, "v:a.ts#f").fidelity.headline).toMatchObject({ level: "REFUTED", witness: { source: "smt-replay-oracle", ts: "1", lean: "2" } })
    expect(d.verdict).toBe("fail")
    expect(claimInvariants(plain(d))).toEqual([])
  })
  it("fails when an input's own verdict is fail, and names every input invariant violation", () => {
    const f = build((w) => {
      w.verify.verdict = "fail"
      resum(w)
    })
    expect(f.verdictReasons).toContain("the verify report's own verdict is not pass")
    const forged = build((w) => {
      w.verify.theorems[0].axioms = ["propext", "sorryAx"]
      resum(w)
    })
    expect(forged.verdict).toBe("fail")
    expect(forged.verdictReasons.some((r) => r.startsWith("verify input: theorems[0]"))).toBe(true)
    expect(decl(forged, "v:a.ts#f").theorems[0].headline).toEqual({ level: "UNPROVEN", reason: "depends on sorryAx" })
    expect(claimInvariants(plain(forged))).toEqual([])
  })
  it("a verify row whose statuses disagree with verify's own steps fails the verdict with a located reason (C08.8)", () => {
    const flipped = build((w) => {
      w.verify.steps.find((s: any) => s.step === "build").status = "fail"
      w.verify.verdict = "fail"
      resum(w)
    })
    expect(flipped.verdict).toBe("fail")
    // A failed build still names the modules it built (T-P6-317), but no theorem is read after one.
    expect(flipped.verdictReasons).toContain("verify input: declarations[1].theorems: theorems of a built environment but the recorded verify step build is fail")
    expect(flipped.verdictReasons.some((r) => r.includes("built but the recorded verify step build"))).toBe(false)
    const notRun = build((w) => {
      w.verify.steps.find((s: any) => s.step === "build").status = "skipped"
      w.verify.verdict = "fail"
      resum(w)
    })
    expect(notRun.verdictReasons.some((r) => r.includes("built but the recorded verify step build is skipped"))).toBe(true)
    const translatedWithoutStep = build((w) => {
      w.verify.steps.find((s: any) => s.step === "translate").status = "skipped"
      resum(w)
    })
    expect(translatedWithoutStep.verdictReasons.some((r) => r.includes("translated but the recorded verify step translate is skipped"))).toBe(true)
    const noHash = build((w) => {
      w.verify.project.modules = w.verify.project.modules.filter((m: any) => m.path !== "b.ts")
      resum(w)
    })
    expect(noHash.verdictReasons.some((r) => r.includes("has no modules[] hash entry"))).toBe(true)
  })
  it("a declaration of a module absent from modules, and an entry nothing refers to, are reasons of combineClaims (C08.7)", () => {
    const d = build((w) => {
      w.verify.project.modules = [...w.verify.project.modules, { path: "zz.ts", tsirHash: "e".repeat(64) }]
      w.smt.modules = w.verify.project.modules
      w.drt.modules = w.verify.project.modules
      resum(w)
    })
    expect(d.verdictReasons).toContain("modules: zz.ts is referred to by no declaration, smt row, DRT function or register entry")
    const e = build((w) => {
      w.verify.declarations.push({ ...w.verify.declarations[0], id: "t:q.ts#Q", module: "q.ts" })
      resum(w)
    })
    expect(e.verdictReasons).toContain("modules: a declaration refers to module q.ts, which has no modules[] entry")
  })
  it("a divergences file of another run (profile, seed or content) is a reason", () => {
    const d = build((w) => {
      w.divergences.seed = 8
      w.divergences.divergences = [{ key: "x" }]
    })
    expect(d.verdictReasons.some((r) => r.startsWith("divergences: profile/seed"))).toBe(true)
    expect(d.verdictReasons.some((r) => r.includes("the file's divergences differ"))).toBe(true)
  })
  it("evidence about a declaration the verify report does not list is a reason", () => {
    const d = build(withRows([{ module: "a.ts", fn: "ghost", verdict: "unknown", reason: "x" }]))
    expect(d.verdictReasons).toContain("v:a.ts#ghost: evidence about a declaration the verify report does not list")
  })
})

describe("tsl-claims/1 invariants refuse forged documents", () => {
  const forge = (mutate: (d: any) => void, base: World | undefined = undefined): readonly string[] => {
    const d = plain(base === undefined ? combine(world()) : combine(base))
    mutate(d)
    return claimInvariants(d)
  }
  const refutedWorld = (): World => {
    const w = world()
    withRows([refutedRow()])(w)
    return w
  }
  it("PROVEN with sorryAx in its axioms (T-PS-07 tampering) is refused", () => {
    const v = forge((d) => (decl(d, "v:a.ts#f").theorems[0].evidence.axioms = ["propext", "sorryAx"]))
    expect(has(v, "declarations[1].theorems[0].headline: recorded PROVEN")).toBe(true)
    expect(has(v, "re-judged UNPROVEN")).toBe(true)
  })
  it("PROVEN without the kernel replay is refused", () => {
    expect(has(forge((d) => (decl(d, "v:a.ts#f").theorems[0].evidence.kernelChecked = false)), "re-judged UNPROVEN")).toBe(true)
  })
  it("a REFUTED spec whose replay record lacks input or result, or is not confirmed, is refused (TSL-S8)", () => {
    const noInput = forge((d) => delete decl(d, "v:a.ts#f").spec.evidence[0][0].replay.input, refutedWorld())
    expect(has(noInput, "without the replay record (input and result)")).toBe(true)
    const noResult = forge((d) => delete decl(d, "v:a.ts#f").spec.evidence[0][0].replay.ts, refutedWorld())
    expect(has(noResult, "without the replay record (input and result)")).toBe(true)
    const unconfirmed = forge((d) => (decl(d, "v:a.ts#f").spec.evidence[0][0].replay.confirmed = false), refutedWorld())
    expect(has(unconfirmed, "spec.headline: recorded REFUTED")).toBe(true)
    const timeout = forge((d) => (decl(d, "v:a.ts#f").spec.evidence[0][0].replay.status = "timeout"), refutedWorld())
    expect(has(timeout, "only ok or thrown confirm")).toBe(true)
  })
  it("a BOUNDED headline over an unknown query, or a deeper bound than the evidence, is refused", () => {
    expect(has(forge((d) => (decl(d, "v:a.ts#f").spec.evidence[0][0] = { query: "spec", tier: "unknown", reason: "timeout" })), "spec.headline: recorded BOUNDED")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").spec.headline.depth = 99)), "spec.headline")).toBe(true)
  })
  it("a TESTED headline with a divergence in its evidence, or with K = 0, is refused", () => {
    const div = forge((d) => decl(d, "v:a.ts#f").fidelity.evidence.drt.divergences.push({ kind: "value", status: "confirmed", input: [], replay: "r" }))
    expect(has(div, "fidelity.headline: recorded TESTED")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").fidelity.evidence.drt.agree = 0)), "fidelity.headline: recorded TESTED")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").fidelity.evidence.drt.harness = 2)), "fidelity.headline: recorded TESTED")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").fidelity.evidence.drt.divergences.push({ kind: "value", status: "confirmed", input: [] }))), "needs its input and replay command")).toBe(true)
  })
  it("a theorem without the fidelity-refuted boundary it must carry (or carrying it without cause) is refused", () => {
    const w = world()
    w.drt.divergences = [{ key: "v:a.ts#g", kind: "value", status: "confirmed", input: [], replay: "r" }]
    w.drt.functions[1].divergences = 1
    w.divergences.divergences = w.drt.divergences
    resum(w)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").theorems[0].boundaries = ["model-fault"]), w), "missing fidelity-refuted")).toBe(true)
    expect(has(forge((d) => decl(d, "v:a.ts#f").theorems[0].boundaries.push(FIDELITY_REFUTED_BOUNDARY)), "carries fidelity-refuted")).toBe(true)
  })
  it("a contradiction removed from the list, or a contradiction flag cleared, is refused", () => {
    const w = world()
    withRows([{ module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3 }, refutedRow()])(w)
    expect(has(forge((d) => (d.contradictions = []), w), "contradictions: recorded [], re-derived")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").spec.contradiction = false), w), "spec.contradiction: recorded false, re-judged true")).toBe(true)
  })
  it("a pass verdict beside stale evidence, a REFUTED headline, a finding or a failed input verdict is refused", () => {
    const stale = world()
    stale.smt.modules = [{ path: "a.ts", tsirHash: "c".repeat(64) }, stale.smt.modules[1]]
    resum(stale)
    const doc = (w: World, mutate: (d: any) => void) => forge(mutate, w)
    expect(has(doc(stale, (d) => ((d.verdict = "pass"), (d.verdictReasons = []))), "verdict: pass but stale evidence is recorded")).toBe(true)
    expect(has(doc(refutedWorld(), (d) => ((d.verdict = "pass"), (d.verdictReasons = []))), "spec is REFUTED")).toBe(true)
    expect(has(forge((d) => ((d.verdict = "fail"), (d.verdictReasons = []))), "pass iff there are none")).toBe(true)
    expect(has(forge((d) => (d.inputs.verify.verdict = "fail")), "the verify report's own verdict is not pass")).toBe(true)
    expect(has(forge((d) => d.findings.push({ id: "v:a.ts#f", kind: "harness", detail: "x" })), "a replay finding is recorded")).toBe(true)
  })
  it("stale entries that disagree with the recorded hashes are refused (a forged freshness)", () => {
    const stale = world()
    stale.smt.modules = [{ path: "a.ts", tsirHash: "c".repeat(64) }, stale.smt.modules[1]]
    resum(stale)
    expect(has(forge((d) => (d.stale = []), stale), "stale: recorded [], re-derived")).toBe(true)
    expect(has(forge((d) => (d.inputs.smt.modules[0].tsirHash = "c".repeat(64))), "stale: recorded [], re-derived")).toBe(true)
  })
  it("summary counts that are wrong are refused, naming NaN, Infinity and null distinctly (C08.8)", () => {
    expect(has(forge((d) => (d.summary.PROVEN = 99)), "summary.PROVEN: recorded 99, re-judged 1")).toBe(true)
    const nan = claimInvariants({ ...plain(combine(world())), summary: { ...combine(world()).summary, PROVEN: Number.NaN } })
    expect(has(nan, "summary.PROVEN: recorded NaN, re-judged 1")).toBe(true)
    const inf = claimInvariants({ ...plain(combine(world())), summary: { ...combine(world()).summary, PROVEN: Number.POSITIVE_INFINITY } })
    expect(has(inf, "summary.PROVEN: recorded Infinity, re-judged 1")).toBe(true)
    expect(has(forge((d) => (d.summary.PROVEN = null)), "summary.PROVEN: recorded null, re-judged 1")).toBe(true)
    expect(has(forge((d) => (d.summary.bogus = 1)), "summary.bogus: not a claim level")).toBe(true)
  })
  it("recorded() prints non-finite numbers by name and everything else as JSON; the verify and smt summaries use it", () => {
    expect([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, null, 3, "x"].map(recorded)).toEqual(["NaN", "Infinity", "-Infinity", "null", "3", '"x"'])
    const v = plain(world().verify)
    v.summary.proven = Number.NaN
    expect(has(claimInvariants(v), "summary.proven: recorded NaN, re-judged 1")).toBe(true)
    const s = plain(world().smt)
    s.summary.bounded = Number.POSITIVE_INFINITY
    expect(has(claimInvariants(s), "summary.bounded: recorded Infinity")).toBe(true)
  })
  it("a row status flipped from refused to translated, and a build status under a failed build step, are refused by name (C08.8)", () => {
    const flip = forge((d) => (decl(d, "v:b.ts#r").translation.status = "translated"))
    expect(has(flip, "(must be not-reached)") || has(flip, "translated without a Lean name")).toBe(true)
    expect(has(flip, "translation.status")).toBe(true)
    const extractedFlip = forge((d) => (decl(d, "v:b.ts#r").extraction = { status: "extracted", codes: [] }))
    expect(has(extractedFlip, "translation.status: not-reached for an extracted declaration")).toBe(true)
    const failedBuild = forge((d) => (d.steps.find((s: any) => s.step === "build").status = "fail"))
    expect(has(failedBuild, "theorems of a built environment but the recorded verify step build is fail")).toBe(true)
    const buildNotRun = forge((d) => (d.steps.find((s: any) => s.step === "build").status = "skipped"))
    expect(has(buildNotRun, "built but the recorded verify step build is skipped")).toBe(true)
    const notBuilt = forge((d) => (decl(d, "v:b.ts#h").build = "not-built"))
    expect(has(notBuilt, "not-built but the recorded verify step build is pass")).toBe(true)
    // One module is built whole or not at all (T-P6-317).
    const halfBuilt = forge((d) => {
      d.steps.find((s: any) => s.step === "build").status = "fail"
      decl(d, "v:a.ts#g").build = "not-built"
    })
    expect(has(halfBuilt, "of the same module is not-built")).toBe(true)
    const skipped = forge((d) => (d.steps.find((s: any) => s.step === "translate").status = "skipped"))
    expect(has(skipped, "translated but the recorded verify step translate is skipped")).toBe(true)
    const undetermined = forge((d) => (decl(d, "v:a.ts#g").build = "not-determined"))
    expect(has(undetermined, "not-determined but the recorded verify step build is pass")).toBe(true)
    const noHash = forge((d) => {
      d.modules = d.modules.filter((m: any) => m.path !== "b.ts")
    })
    expect(has(noHash, "extracted but module b.ts has no modules[] hash entry")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#g").translation.lean = null)), "translated without a Lean name")).toBe(true)
  })
  it("the modules must cover exactly the declarations' modules (C08.7)", () => {
    const missing = forge((d) => (decl(d, "v:a.ts#f").module = "c.ts"))
    expect(has(missing, "a declaration refers to module c.ts, which has no modules[] entry")).toBe(true)
    const extra = forge((d) => d.modules.push({ path: "zz.ts", tsirHash: "e".repeat(64) }))
    expect(has(extra, "zz.ts is referred to by no declaration, smt row, DRT function or register entry")).toBe(true)
  })
  it("a supporting module with no declaration is covered by the register's realm entries; without them it is refused", () => {
    const w = world()
    w.verify.project.modules = [...w.verify.project.modules, { path: "s.ts", tsirHash: "e".repeat(64) }]
    w.smt.modules = w.verify.project.modules
    w.drt.modules = w.verify.project.modules
    w.verify.assumptions[0].modules = ["a.ts", "b.ts", "s.ts"]
    resum(w)
    expect(claimInvariants(plain(combine(w)))).toEqual([])
    w.verify.assumptions[0].modules = ["a.ts", "b.ts"]
    expect(has(claimInvariants(plain(combine(w))), "s.ts is referred to by no declaration")).toBe(true)
  })
  it("other malformations: duplicate or unsorted declarations, a bad format, claimLevels, an ASSUMED outside the register", () => {
    expect(has(forge((d) => d.declarations.push(d.declarations[0])), "duplicate declaration id")).toBe(true)
    expect(has(forge((d) => d.declarations.reverse()), "out of order")).toBe(true)
    expect(has(forge((d) => (d.claimLevels.PROVEN = "x")), "claimLevels: not CLAIM_LEVEL_DEFINITIONS")).toBe(true)
    expect(has(forge((d) => (decl(d, "v:a.ts#f").assumed[0].kind = "other")), "is a realm, not a other")).toBe(true)
    expect(has(forge((d) => delete d.register), "register: missing")).toBe(true)
    expect(has(forge((d) => (d.declarations = null)), "declarations: missing or not an array")).toBe(true)
  })
})

describe("unsupported documents name their regeneration (C08.9)", () => {
  it("a tsl-drt-report/0 and any other DRT format are refused with the command that regenerates the report", () => {
    expect(claimInvariants({ format: "tsl-drt-report/0" })).toEqual(["unsupported document: tsl-drt-report/0 (regenerate the report: ts-lean drt --profile pr --out <dir>)"])
    expect(claimInvariants({ format: "tsl-drt-report/9" })[0]).toContain("regenerate the report: ts-lean drt --profile pr --out <dir>")
    expect(unsupportedDocument("tsl-drt-report/0")).toContain("regenerate the report")
  })
  it("another unknown format has no hint", () => {
    expect(claimInvariants({ format: "tsl-report/0" })).toEqual(["unsupported document: tsl-report/0"])
    expect(claimInvariants({})).toEqual(["unsupported document: no format or reportVersion"])
    expect(claimInvariants(null)).toEqual(["unsupported document: no format or reportVersion"])
  })
})

/* ---------------- F1-F4 (review of T-CLAIM-05): structure first, prototype keys, bound trust lists ---------------- */

/** thm_f is about f AND g (two rows), f reaches g; a model-fault on f. */
const twoRowWorld = (): World => {
  const w = world()
  w.verify.theorems[0].about = ["v:a.ts#f", "v:a.ts#g"]
  w.verify.declarations.find((d: any) => d.id === "v:a.ts#g").theorems = [{ name: "thm_f", status: "PROVEN" }]
  resum(w)
  return w
}
const forge2 = (mutate: (d: any) => void, w: World = world()): readonly string[] => {
  const d = plain(combine(w))
  mutate(d)
  return claimInvariants(d)
}
const theoremOf = (d: any, id = "v:a.ts#f"): any => decl(d, id).theorems[0]

describe("F2: no prototype key is a claim level, a key or a lookup hit", () => {
  it("extra summary keys named like Object.prototype members are refused (not accepted by `in`)", () => {
    for (const k of ["constructor", "toString", "hasOwnProperty", "valueOf", "isPrototypeOf", "toLocaleString"]) {
      expect(has(forge2((d) => (d.summary[k] = 0)), `summary.${k}: not a claim level`)).toBe(true)
    }
    const hostile = JSON.parse(JSON.stringify(plain(combine(world()))).replace('"summary":{', '"summary":{"__proto__":0,'))
    expect(Object.hasOwn(hostile.summary, "__proto__")).toBe(true)
    expect(has(claimInvariants(hostile), "summary.__proto__: not a claim level")).toBe(true)
  })
  it("a headline level naming a prototype member is a structural violation, never a summary increment", () => {
    for (const level of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      const v = forge2((d) => (decl(d, "v:a.ts#f").spec.headline.level = level))
      expect(has(v, "declarations[1].spec.headline: not a judgement with a claim level")).toBe(true)
    }
  })
  it("claimLevels with an extra prototype key, and a missing level, are refused", () => {
    expect(has(forge2((d) => (d.claimLevels.constructor = "x")), "claimLevels: not CLAIM_LEVEL_DEFINITIONS")).toBe(true)
    expect(has(forge2((d) => delete d.claimLevels.PROVEN), "claimLevels: not CLAIM_LEVEL_DEFINITIONS")).toBe(true)
  })
  it("a declaration, theorem or register id named like a prototype member behaves as any other id", () => {
    const w = world()
    w.verify.assumptions.push({ id: "constructor", kind: "k", level: "ASSUMED", modules: ["a.ts"], decls: [] })
    const d = plain(combine(w))
    expect(has(claimInvariants(d), "constructor")).toBe(false)
    theoremOf(d).assumed.push("toString")
    expect(has(claimInvariants(d), "toString is not an assumption")).toBe(true)
  })
})

describe("F3: a theorem's trust lists are bound to the document and the register", () => {
  it("the clean documents (one row, two rows) pass", () => {
    expect(forge2(() => undefined)).toEqual([])
    expect(forge2(() => undefined, twoRowWorld())).toEqual([])
  })
  it("a ghost id in `about`, an unsorted or duplicated `about` and a missing row listing are refused", () => {
    expect(has(forge2((d) => theoremOf(d).about.push("v:ghost.ts#x")), "about: v:ghost.ts#x is not a declaration of this document")).toBe(true)
    expect(has(forge2((d) => (theoremOf(d, "v:a.ts#f").about = ["v:a.ts#g", "v:a.ts#f"]), twoRowWorld()), "about: not sorted and unique")).toBe(true)
    expect(has(forge2((d) => theoremOf(d).about.push("v:a.ts#f")), "about: not sorted and unique")).toBe(true)
    // about g, whose row does not list it
    expect(has(forge2((d) => (theoremOf(d).about = ["v:a.ts#f", "v:a.ts#g"])), "about v:a.ts#g, whose row does not list theorem thm_f")).toBe(true)
    // listed under g but not about g (the pre-existing check, killed separately below)
    expect(has(forge2((d) => decl(d, "v:a.ts#g").theorems.push(JSON.parse(JSON.stringify(theoremOf(d))))), "not about declaration \"v:a.ts#g\"")).toBe(true)
  })
  it("the same theorem must be identical in every row (an edited copy in one row is refused)", () => {
    const edits: ((t: any) => void)[] = [
      (t) => (t.boundaries = []),
      (t) => (t.assumed = []),
      (t) => (t.about = ["v:a.ts#f", "v:a.ts#g", "v:zzz"]),
      (t) => (t.ref = "verify:theorems[9]"),
      (t) => (t.evidence.axioms = ["propext", "Classical.choice"]),
    ]
    for (const edit of edits) {
      const v = forge2((d) => edit(theoremOf(d, "v:a.ts#g")), twoRowWorld())
      expect(has(v, "differs from the same theorem at declarations[1].theorems[0]")).toBe(true)
    }
  })
  it("model-fault is re-derived from the modelFault of what the theorem reaches", () => {
    expect(has(forge2((d) => (theoremOf(d).boundaries = [])), "boundaries: missing model-fault")).toBe(true)
    expect(has(forge2((d) => Object.assign(decl(d, "v:a.ts#f"), { modelFault: "none", stops: [] })), "boundaries: carries model-fault")).toBe(true)
    expect(has(forge2((d) => (theoremOf(d).boundaries = ["model-fault", "zzz"])), "boundaries: zzz is not model-fault or fidelity-refuted")).toBe(true)
    // a fault in a dependency counts (verify's reach is the theorem's declarations and their direct deps)
    const w = world()
    Object.assign(w.verify.declarations.find((d: any) => d.id === "v:a.ts#f"), { modelFault: "none", stops: [] })
    Object.assign(w.verify.declarations.find((d: any) => d.id === "v:a.ts#g"), { modelFault: "possible", stops: [STOP] })
    expect(forge2(() => undefined, w)).toEqual([])
    expect(has(forge2((d) => (theoremOf(d).boundaries = [])), "missing model-fault")).toBe(true)
    // the register must hold the boundary a theorem carries
    expect(has(forge2((d) => (d.register = d.register.filter((r: any) => r.id !== "b:model-fault"))), "no model-boundary entry b:model-fault")).toBe(true)
    // and the one of a function that may stop, without any theorem (T-P6-429)
    const alone = world()
    alone.verify.theorems = []
    for (const d of alone.verify.declarations) d.theorems = []
    resum(alone)
    expect(forge2(() => undefined, alone)).toEqual([])
    expect(has(forge2((d) => (d.register = d.register.filter((r: any) => r.id !== "b:model-fault")), alone), "a function may stop but the register has no model-boundary entry b:model-fault")).toBe(true)
    // no function may stop: the entry is not asked for
    Object.assign(alone.verify.declarations.find((d: any) => d.id === "v:a.ts#f"), { modelFault: "none", stops: [] })
    alone.verify.assumptions = alone.verify.assumptions.filter((r: any) => r.id !== "b:model-fault")
    expect(forge2(() => undefined, alone)).toEqual([])
  })
  it("stops says what modelFault says, and each place has the shape of one (T-P6-429)", () => {
    const f = (over: Record<string, unknown>) => forge2((d) => Object.assign(decl(d, "v:a.ts#f"), over))
    expect(has(f({ stops: [] }), 'declarations[1]: modelFault is "possible" with 0 place(s) in stops')).toBe(true)
    expect(has(f({ modelFault: "none" }), 'declarations[1]: modelFault is "none" with 1 place(s) in stops')).toBe(true)
    expect(has(f({ modelFault: "not-determined" }), 'declarations[1]: modelFault is "not-determined" with stops judged')).toBe(true)
    // Read alone, an empty list says that the function cannot stop: one that was not judged has none.
    expect(has(f({ modelFault: "not-determined", stops: [] }), 'declarations[1]: modelFault is "not-determined" with stops judged')).toBe(true)
    for (const modelFault of ["none", "possible"]) expect(has(f({ modelFault, stops: null }), `declarations[1]: modelFault is "${modelFault}" with stops null`)).toBe(true)
    expect(has(f({ stops: undefined }), "declarations[1].stops: not an array")).toBe(true)
    const place = (over: Record<string, unknown>) => f({ stops: [{ ...STOP, ...over }] })
    expect(place({})).toEqual([])
    expect(place({ line: null, through: "v:a.ts#g", reasons: ["given", "nonIntegral", "outside", "unsafeNumber", "unsupported"] })).toEqual([])
    expect(has(place({ more: 1 }), "stops[0]: not an {operation, through, line, reasons} record")).toBe(true)
    expect(has(place({ operation: "" }), "stops[0].operation: not a name")).toBe(true)
    expect(has(place({ through: 3 }), "stops[0].through: not a declaration id or null")).toBe(true)
    for (const line of [0, 1.5, "4"]) expect(has(place({ line }), "stops[0].line: not a line or null")).toBe(true)
    for (const reasons of [[], ["bogus"], ["toString"], ["unsafeNumber", "nonIntegral"], ["given", "given"], "given"]) expect(has(place({ reasons }), "stops[0].reasons: not a sorted list of reasons")).toBe(true)
  })
  it("assumed is the union of the assumptions of what the theorem reaches (plus theorem-scoped hypotheses)", () => {
    expect(has(forge2((d) => (theoremOf(d).assumed = [])), "assumed: missing a:1")).toBe(true)
    expect(has(forge2((d) => (theoremOf(d).assumed = ["b:model-fault"])), "assumed: b:model-fault is not an assumption of any declaration it reaches")).toBe(true)
    expect(has(forge2((d) => (theoremOf(d).assumed = ["a:1", "a:1"])), "assumed: not sorted and unique")).toBe(true)
    // an external-hypothesis register entry is theorem-scoped: allowed (it cannot be bound, EL-COMP-013 §7)
    expect(forge2((d) => {
      d.register.push({ id: "h:x", kind: "external-hypothesis", modules: [] })
      theoremOf(d).assumed.push("h:x")
    })).toEqual([])
  })
  it("a theorem that reaches a constant which a wrong value could change rests on c:callers, and no other one does (T-P6-560)", () => {
    // `f` takes nothing of a caller and reads `g`, which holds the state.
    const stateful = (constants: readonly string[], assumptions: readonly string[]): World => {
      const w = world()
      w.verify.assumptions.push({ id: "c:callers", kind: "caller-input", level: "ASSUMED", modules: [], decls: [], inputs: [], state: { constants, through: ["v:b.ts#h"] } })
      w.verify.theorems[0].assumptions = assumptions
      resum(w)
      return w
    }
    const callers = (d: any) => d.register.find((r: any) => r.id === "c:callers")
    const good = stateful(["v:a.ts#g"], ["a:1", "c:callers"])
    expect(combine(good).verdictReasons).toEqual([])
    expect(callers(combine(good))).toEqual({ id: "c:callers", kind: "caller-input", modules: [], constants: ["v:a.ts#g"] })
    expect(forge2(() => undefined, good)).toEqual([])
    expect(combine(stateful(["v:a.ts#g"], ["a:1"])).verdictReasons.some((r) => r.includes("assumed: missing c:callers"))).toBe(true)
    expect(combine(stateful(["v:b.ts#h"], ["a:1", "c:callers"])).verdictReasons.some((r) => r.includes("assumed: c:callers is not an assumption of any declaration it reaches"))).toBe(true)
    expect(callers(combine(stateful([], ["a:1"])))).toEqual({ id: "c:callers", kind: "caller-input", modules: [] })
    good.verify.assumptions[0].state = { constants: ["v:a.ts#g"], through: [] }
    expect(combine(good).register[0]).toEqual({ id: "a:1", kind: "realm", modules: ["a.ts", "b.ts"] })
    expect(has(forge2((d) => (theoremOf(d).assumed = ["a:1"]), good), "assumed: missing c:callers")).toBe(true)
    expect(has(forge2((d) => delete callers(d).constants, good), "assumed: c:callers is not an assumption of any declaration it reaches")).toBe(true)
    expect(has(forge2((d) => (callers(d).constants = ["v:a.ts#g", "v:ghost.ts#x"]), good), "register: v:ghost.ts#x of c:callers is not a declaration of this document")).toBe(true)
    for (const constants of [[], ["v:b.ts#h", "v:a.ts#g"], ["v:a.ts#g", "v:a.ts#g"], "v:a.ts#g", [1], ["v:a.ts#g", 1]]) expect(has(forge2((d) => (callers(d).constants = constants), good), ".constants: not a sorted list of declarations")).toBe(true)
    expect(has(forge2((d) => (d.register.find((r: any) => r.id === "a:1").constants = ["v:a.ts#g"]), good), "register[0].constants: not for a:1")).toBe(true)
  })
  it("combineClaims itself fails the verdict on a verify report whose theorem trust lists are inconsistent", () => {
    const ghost = combine((() => { const w = world(); w.verify.theorems[0].about.push("v:ghost.ts#x"); w.verify.theorems[0].about.sort(); resum(w); return w })())
    expect(ghost.verdict).toBe("fail")
    expect(ghost.verdictReasons.some((r) => r.includes("about: v:ghost.ts#x is not a declaration of this document"))).toBe(true)
    const noFault = combine((() => { const w = world(); w.verify.theorems[0].boundaries = []; resum(w); return w })())
    expect(noFault.verdictReasons.some((r) => r.includes("boundaries: missing model-fault"))).toBe(true)
    const missing = combine((() => { const w = world(); w.verify.theorems[0].assumptions = []; resum(w); return w })())
    expect(missing.verdictReasons.some((r) => r.includes("assumed: missing a:1"))).toBe(true)
  })
})

describe("F1: the shape of the row fields the derivations read", () => {
  it("modelFault must be none, possible or not-determined, and a property's contradiction must be a boolean", () => {
    for (const bad of ["bogus", 3, null]) expect(has(forge2((d) => (decl(d, "v:a.ts#f").modelFault = bad)), "declarations[1].modelFault:")).toBe(true)
    expect(has(forge2((d) => delete decl(d, "v:a.ts#f").modelFault), "declarations[1].modelFault:")).toBe(true)
    expect(forge2((d) => (decl(d, "v:a.ts#f").modelFault = "not-determined"))).not.toContain(expect.stringContaining("modelFault:"))
    expect(has(forge2((d) => (decl(d, "v:a.ts#f").spec.contradiction = "yes")), "declarations[1].spec.contradiction: not a boolean")).toBe(true)
    expect(has(forge2((d) => delete decl(d, "v:a.ts#f").fidelity.contradiction), "declarations[1].fidelity.contradiction: not a boolean")).toBe(true)
  })
  it("combineClaims sorts and de-duplicates the `about` of a theorem it copies from verify", () => {
    const w = twoRowWorld()
    w.verify.theorems[0].about = ["v:a.ts#g", "v:a.ts#f", "v:a.ts#g"]
    const d = plain(combine(w))
    expect(theoremOf(d).about).toEqual(["v:a.ts#f", "v:a.ts#g"])
    expect(claimInvariants(d)).toEqual([])
  })
})

describe("F4: the boundaries check detects duplicates, and `not about declaration` is a check of its own", () => {
  it("a sorted but duplicated boundaries list is refused by the uniqueness half", () => {
    expect(has(forge2((d) => (theoremOf(d).boundaries = ["model-fault", "model-fault"])), "boundaries: not sorted and unique")).toBe(true)
  })
  it("an unsorted boundaries list is refused by the ordering half", () => {
    expect(has(forge2((d) => (theoremOf(d).boundaries = ["model-fault", "fidelity-refuted"])), "boundaries: not sorted and unique")).toBe(true)
  })
  it("a theorem listed in a row it is not about is refused as such", () => {
    const v = forge2((d) => (theoremOf(d).about = ["v:a.ts#g"]))
    expect(has(v, "declarations[1].theorems[0]: not about declaration \"v:a.ts#f\"")).toBe(true)
  })
})

describe("F1: a malformed tsl-claims/1 document is a located violation, never an exception", () => {
  const cleanDoc = (): any => plain(combine(world()))
  it("the reviewer's reproductions are located violations", () => {
    const cases: [string, (d: any) => void, string][] = [
      ["theorems deleted", (d) => delete d.declarations[1].theorems, "declarations[1].theorems: not an array"],
      ["supporting deleted", (d) => delete d.declarations[1].spec.supporting, "declarations[1].spec.supporting: not an array"],
      ["spec.headline deleted", (d) => delete d.declarations[1].spec.headline, "declarations[1].spec.headline: not a judgement"],
      ["fidelity.headline deleted", (d) => delete d.declarations[1].fidelity.headline, "declarations[1].fidelity.headline: not a judgement"],
      ["theorem headline deleted", (d) => delete d.declarations[1].theorems[0].headline, "declarations[1].theorems[0].headline: not a judgement"],
      ["assumed deleted", (d) => delete d.declarations[1].assumed, "declarations[1].assumed: not an array"],
      ["spec replaced by an object", (d) => (d.declarations[1].spec = { x: 1 }), "declarations[1].spec.headline: not a judgement"],
      ["fidelity replaced by the spec", (d) => (d.declarations[1].fidelity = d.declarations[1].spec), "declarations[1].fidelity.evidence"],
      ["theorem replaced by a spec", (d) => (d.declarations[1].theorems[0] = d.declarations[1].spec), "declarations[1].theorems[0]: not a theorem record"],
    ]
    for (const [name, mutate, text] of cases) {
      const d = cleanDoc()
      mutate(d)
      const v = claimInvariants(d)
      expect(has(v, text), `${name}: ${JSON.stringify(v)}`).toBe(true)
      expect(has(v, CLAIMS_INTERNAL)).toBe(false)
    }
  })
  it("F5: a value nested past 256 levels is ONE located violation (quickly), at every depth, and recorded() names it", () => {
    for (const depth of [3000, 6000, 15000, 40000]) {
      let deep: unknown = []
      for (let i = 0; i < depth; i++) deep = [deep]
      const d = cleanDoc()
      d.declarations[1].spec.headline.depth = deep
      const t = Date.now()
      const v = claimInvariants(d)
      expect(v).toHaveLength(1)
      // the path is cut to its first 12 keys (the rest is the nesting itself)
      expect(v[0]).toBe("declarations.1.spec.headline.depth.0.0.0.0.0.0.0: nested deeper than 256 levels (no evidence document nests that deep; it is not walked or printed)")
      expect(Date.now() - t).toBeLessThan(2000)
      expect(recorded(deep)).toBe("<a value nested too deeply to print>")
    }
    expect(recorded(10n)).toBe("<a value that is not serializable>")
    expect(recorded({ a: [1, 2] })).toBe('{"a":[1,2]}')
  })
  it("a value that is not serializable (a BigInt, a top-level undefined) is located", () => {
    const d = cleanDoc()
    d.declarations[1].spec.headline.depth = 10n
    expect(has(claimInvariants(d), "declarations[1].spec.headline: not a judgement")).toBe(true)
    const e = cleanDoc()
    e.declarations[1].fidelity.evidence = undefined
    expect(has(claimInvariants(e), "declarations[1].fidelity.evidence: missing or not serializable")).toBe(true)
  })

  /* the seeded fuzz: every path of real combined documents, four operations, never a throw, never a changed claim accepted */
  // What a document CLAIMS: the verdict, the summary, and for every declaration that carries a property, its
  // headlines and trust lists. (A row with no property, and the evidence behind an unchanged headline, are bound
  // only by the gate's fresh-extraction mode: a document alone cannot know the verify report's row list, EL-COMP-013 §7.)
  const projection = (d: any): string =>
    JSON.stringify({
      verdict: d.verdict,
      summary: d.summary,
      contradictions: d.contradictions,
      declarations: (Array.isArray(d.declarations) ? d.declarations : [])
        .filter((x: any) => x?.spec !== null || x?.fidelity !== null || (Array.isArray(x?.theorems) && x.theorems.length > 0) || (Array.isArray(x?.assumed) && x.assumed.length > 0))
        .map((x: any) => [
          x?.id,
          x?.spec?.headline,
          x?.spec?.supporting,
          x?.fidelity?.headline,
          x?.fidelity?.supporting,
          x?.assumed,
          (Array.isArray(x?.theorems) ? x.theorems : []).map((t: any) => [t?.name, t?.headline, t?.about, t?.boundaries, t?.assumed]),
        ]),
    })
  /** `[[[...[]...]]]`, valid JSON that overflows any recursive print or walk (built iteratively). */
  const nested = (depth: number): unknown => {
    let v: unknown = []
    for (let i = 0; i < depth; i++) v = [v]
    return v
  }
  const DEEP = [6000, 15000, 40000].map(nested)
  const bases = (): [string, any][] => {
    const refuted = world()
    withRows([refutedRow(), { module: "a.ts", fn: "f", verdict: "BOUNDED", query: "no-fail", depth: 2 }])(refuted)
    return [["clean", plain(combine(twoRowWorld()))], ["refuted+contradiction", plain(combine(refuted))]]
  }
  const pathsOf = (v: unknown, at: (string | number)[] = [], out: (string | number)[][] = []): (string | number)[][] => {
    out.push(at)
    if (Array.isArray(v)) v.forEach((x, i) => pathsOf(x, [...at, i], out))
    else if (typeof v === "object" && v !== null) for (const [k, x] of Object.entries(v)) pathsOf(x, [...at, k], out)
    return out
  }
  const at = (d: any, p: (string | number)[]): any => p.reduce((a, k) => a[k], d)
  const rnd = fractions(0x9e3779b1)
  const junk = [null, 0, -1, 1e308, "PROVEN", "TESTED", "BOUNDED", "REFUTED", "stale", "", "constructor", "__proto__", "pass", "fail", true, false, [], {}, [null], { level: "PROVEN" }, "a".repeat(64)]

  it("at least 1500 seeded mutations (delete, replace, duplicate, type-swap at every path): none throws, none accepts a changed claim", () => {
    let total = 0
    let accepted = 0
    const bad: string[] = []
    for (const [name, base] of bases()) {
      expect(claimInvariants(base), name).toEqual([])
      if (name === "refuted+contradiction") {
        // the failing-verdict base: the gate prints a reason per verdictReasons entry
        expect(base.verdict).toBe("fail")
        expect(base.verdictReasons.length).toBeGreaterThan(0)
      }
      const want = projection(base)
      for (const p of pathsOf(base).filter((x) => x.length > 0)) {
        for (const op of ["delete", "replace", "duplicate", "swap", "deep0", "deep1", "deep2"] as const) {
          const d = JSON.parse(JSON.stringify(base))
          const parent = at(d, p.slice(0, -1))
          const k = p[p.length - 1]!
          if (op === "delete") {
            if (Array.isArray(parent)) parent.splice(k as number, 1)
            else delete parent[k]
          } else if (op === "replace") parent[k] = junk[Math.floor(rnd() * junk.length)]
          else if (op === "duplicate") {
            if (Array.isArray(parent)) parent.splice(k as number, 0, JSON.parse(JSON.stringify(parent[k as number])))
            else {
              const sib = Object.keys(parent)
              parent[k] = JSON.parse(JSON.stringify(parent[sib[Math.floor(rnd() * sib.length)]!] ?? null))
            }
          } else if (op.startsWith("deep")) parent[k] = DEEP[Number(op.slice(4))]
          else {
            const cur = parent[k]
            parent[k] = typeof cur === "string" ? 7 : typeof cur === "number" ? String(cur) : typeof cur === "boolean" ? "true" : Array.isArray(cur) ? {} : cur === null ? [] : []
          }
          if (!op.startsWith("deep") && JSON.stringify(d) === JSON.stringify(base)) continue
          total++
          let v: readonly string[] = []
          try {
            v = claimInvariants(d)
          } catch (e) {
            bad.push(`${name} ${op} ${p.join(".")}: THROWS ${String(e)}`)
            continue
          }
          // the merge gate itself (verdict, reasons, every printed value) is under the fuzz too, not only claimInvariants
          try {
            const g: unknown = gateModule.checkClaims(d)
            if (!Array.isArray(g) || g.some((x) => typeof x !== "string")) bad.push(`${name} ${op} ${p.join(".")}: checkClaims is not a list of strings`)
            else if (v.length === 0 && (d as any).verdict !== "pass" && g.length === 0) bad.push(`${name} ${op} ${p.join(".")}: the gate passed a verdict that is not pass`)
          } catch (e) {
            bad.push(`${name} ${op} ${p.join(".")}: checkClaims THROWS ${String(e)}`)
            continue
          }
          if (v.some((x) => x.startsWith(CLAIMS_INTERNAL))) bad.push(`${name} ${op} ${p.join(".")}: internal error ${v[0]}`)
          if (v.length === 0) {
            accepted++
            let changed = true
            try {
              changed = projection(d) !== want
            } catch {
              // a deep value inside a claimed field cannot be printed: it is a changed claim
            }
            if (changed) bad.push(`${name} ${op} ${p.join(".")}: ACCEPTED a changed claim`)
          }
        }
      }
    }
    if (process.env.FUZZ_STATS !== undefined) console.log(`fuzz: ${total} mutations, ${accepted} accepted with the claims unchanged`)
    expect(bad).toEqual([])
    expect(total).toBeGreaterThanOrEqual(1500)
    // the failing base's verdictReasons are among the fuzzed paths, each replaced by a 6000/15000/40000-deep array
    // most mutations are refused (the rest are reorderings or edits of text no claim is read from)
    expect(accepted).toBeLessThan(total / 3)
  })
  it("extra prototype-named keys at every object of the document never change what is accepted", () => {
    for (const [, base] of bases()) {
      const want = projection(base)
      for (const p of pathsOf(base)) {
        if (typeof at(base, p) !== "object" || at(base, p) === null || Array.isArray(at(base, p))) continue
        const d = JSON.parse(JSON.stringify(base))
        for (const k of ["constructor", "toString", "hasOwnProperty", "valueOf"]) at(d, p)[k] = 0
        const v = claimInvariants(d)
        if (v.length === 0) expect(projection(d)).toBe(want)
      }
    }
  })
})

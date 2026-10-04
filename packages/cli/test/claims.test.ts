import { describe, expect, it } from "vitest"

import {
  CLAIM_LEVEL_DEFINITIONS,
  FIDELITY_REFUTED_BOUNDARY,
  NO_QUERY_REASON,
  claimInvariants,
  freshness,
  headline,
  judgeAssumption,
  judgeFidelity,
  judgeSpec,
  judgeTheorem,
  theoremBoundaries,
  type FidelityEvidence,
  type Judgement,
  type QueryEvidence,
  type ReplayOutcome,
} from "../src/claims.ts"

const replay = (over: Partial<ReplayOutcome> = {}): ReplayOutcome => ({ confirmed: true, input: [{ int: "1" }], ts: { actual: 0 }, ...over })
const bounded = (query: "spec" | "no-fail", depth: number): QueryEvidence => ({ query, tier: "bounded", depth })
const unknown = (query: "spec" | "no-fail", reason: string): QueryEvidence => ({ query, tier: "unknown", reason })
const cex = (query: "spec" | "no-fail", r: Partial<ReplayOutcome> = {}): QueryEvidence => ({ query, tier: "counterexample", exact: true, replay: replay(r) })

describe("judgeTheorem", () => {
  const t = (axioms: string[], kernelChecked = true) => judgeTheorem({ name: "T", kernelChecked, axioms })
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
      ["ASSUMED", "BOUNDED", "PROVEN", "REFUTED", "TESTED", "UNPROVEN", "stale", "unconfirmed", "unknown", "untested"].sort(),
    )
    expect(CLAIM_LEVEL_DEFINITIONS.PROVEN).toContain("axioms within {propext, Classical.choice, Quot.sound}")
    expect(CLAIM_LEVEL_DEFINITIONS.UNPROVEN).toContain("never a claim")
  })
})

/* ---------------- claimInvariants ---------------- */

const theorem = (over: Record<string, unknown> = {}) => ({ name: "T", status: "PROVEN", kernelChecked: true, axioms: ["propext"], boundaries: [], ...over })
const verifyDoc = (over: Record<string, unknown> = {}, project: Record<string, unknown> = {}) => ({
  format: "tsl-report/1",
  verdict: "pass",
  project: { modules: [{ path: "a.ts", tsirHash: H("a") }], claimLevels: { ...CLAIM_LEVEL_DEFINITIONS }, ...project },
  steps: [],
  theorems: [theorem()],
  assumptions: [{ id: "A", kind: "k", level: "ASSUMED" }],
  ...over,
})

describe("claimInvariants: tsl-report/1", () => {
  it("accepts a consistent document", () => {
    expect(claimInvariants(verifyDoc())).toEqual([])
  })
  it("rejects PROVEN with sorryAx, a local axiom, or without the kernel replay, located", () => {
    expect(claimInvariants(verifyDoc({ theorems: [theorem(), theorem({ axioms: ["propext", "sorryAx"] })] }))).toEqual([
      'theorems[1]: "PROVEN" but depends on sorryAx (re-judged UNPROVEN)',
    ])
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ axioms: ["Local.ax"] })] }))[0]).toContain("theorems[0]")
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ kernelChecked: false })] }))[0]).toContain("the kernel replay did not check it")
  })
  it("rejects an UNPROVEN status the evidence would prove, and an unknown status word", () => {
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ status: "UNPROVEN" })] }))[0]).toContain("the evidence is PROVEN")
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ status: "TESTED" })] }))).toHaveLength(1)
  })
  it("accepts UNPROVEN where the evidence is rejected", () => {
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ status: "UNPROVEN", axioms: ["sorryAx"] })] }))).toEqual([])
  })
  it("requires every register entry to be ASSUMED", () => {
    expect(claimInvariants(verifyDoc({ assumptions: [{ id: "A", kind: "k", level: "PROVEN" }] }))).toEqual(["assumptions[0]: level is not ASSUMED"])
  })
  it("requires claimLevels to equal CLAIM_LEVEL_DEFINITIONS", () => {
    expect(claimInvariants(verifyDoc({}, { claimLevels: { PROVEN: CLAIM_LEVEL_DEFINITIONS.PROVEN } }))).toEqual(["project.claimLevels: not CLAIM_LEVEL_DEFINITIONS"])
  })
  it("requires boundaries (the fidelity-refuted boundary among them) to be strings", () => {
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ boundaries: [FIDELITY_REFUTED_BOUNDARY] })] }))).toEqual([])
    expect(claimInvariants(verifyDoc({ theorems: [theorem({ boundaries: [{ boundary: FIDELITY_REFUTED_BOUNDARY }] })] }))).toEqual(["theorems[0].boundaries: not a string array"])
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

const row = (over: Record<string, unknown>) => ({ module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3, ...over })
const analyzeDoc = (functions: unknown[], summary: Record<string, number>, modules: unknown = [{ path: "a.ts", tsirHash: H("a") }]) => ({
  reportVersion: "smt-analyze/3",
  modules,
  summary: { functions: 0, refuted: 0, unconfirmed: 0, bounded: 0, unknown: 0, ...summary },
  functions,
})

describe("claimInvariants: smt-analyze/3", () => {
  const refutedRow = row({ verdict: "REFUTED", depth: undefined, input: { x: { int: "1" } }, result: { actual: 0 } })
  it("accepts a consistent document", () => {
    const rows = [row({}), row({ query: "no-fail", depth: 2 }), { ...refutedRow, fn: "g" }, row({ fn: "h", verdict: "unconfirmed", reason: "havoc" }), row({ fn: "k", verdict: "unknown", query: undefined, reason: "timeout" })]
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
    expect(claimInvariants(analyzeDoc([row({ verdict: "unconfirmed" })], { functions: 1, unconfirmed: 1 }))).toEqual(["functions[0]: unconfirmed without a reason"])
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
})

describe("claimInvariants: tsl-drt-report/1", () => {
  const drt = (over: Record<string, unknown> = {}) => ({
    format: "tsl-drt-report/1",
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
    expect(claimInvariants(null)).toEqual(["unsupported document: no format or reportVersion"])
    expect(claimInvariants([])).toEqual(["unsupported document: no format or reportVersion"])
  })
})

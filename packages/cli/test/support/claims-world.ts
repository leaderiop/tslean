/** A small hand-built world of the three evidence documents (T-CLAIM-05): no process, no Lean, no solver. Every
 * document is valid on its own (`claimInvariants`), so a test mutates exactly one thing. */
import { CLAIM_LEVEL_DEFINITIONS, combineClaims } from "../../src/claims.ts"
import type { ClaimsDocument, ClaimsInputs } from "../../src/claims.ts"

export const H = (c: string): string => c.repeat(64)
export const HASH_A = H("a")
export const HASH_B = H("b")

export interface World {
  verify: any
  smt: any
  drt: any
  divergences: any
  inputs: ClaimsInputs
}

/** A place where the model may stop (EL-COMP-013 §2.2). */
export const STOP = { operation: "/", through: null, line: 4, reasons: ["nonIntegral"] }

const row = (id: string, module: string, kind: string, over: Record<string, unknown> = {}): any => ({
  id,
  module,
  kind,
  span: null,
  extraction: { status: "extracted", codes: [] },
  translation: { status: "translated", codes: [], lean: `Lean.${id.replace(/[^a-z]/gi, "_")}` },
  build: "built",
  modelFault: "none",
  stops: [],
  opaques: [],
  deps: [],
  assumptions: [],
  theorems: [],
  ...over,
})

const smtSummary = (rows: readonly any[]): any => {
  const level = new Map<string, string>()
  for (const r of rows) {
    const key = `${r.module}\u0000${r.fn}`
    const rank = (v: string): number => (v === "REFUTED" ? 4 : v === "unconfirmed" ? 3 : v === "unknown" ? 2 : 1)
    if (!level.has(key) || rank(r.verdict) > rank(level.get(key)!)) level.set(key, r.verdict)
  }
  const count = (v: string): number => [...level.values()].filter((x) => x === v).length
  return { functions: level.size, refuted: count("REFUTED"), unconfirmed: count("unconfirmed"), bounded: count("BOUNDED"), unknown: count("unknown") }
}

/** Recompute the counts a document records from its rows (call after a mutation that changes rows). */
export function resum(w: World): void {
  const v = w.verify
  const rows: any[] = v.declarations
  const proven = v.theorems.filter((t: any) => t.status === "PROVEN").length
  v.summary = {
    declarations: rows.length,
    extracted: rows.filter((r) => r.extraction.status === "extracted").length,
    extractionRefused: rows.filter((r) => r.extraction.status === "refused").length,
    translated: rows.filter((r) => r.translation.status === "translated").length,
    translationRefused: rows.filter((r) => r.translation.status === "refused").length,
    built: rows.filter((r) => r.build === "built").length,
    declarationsWithProvenTheorems: rows.filter((r) => r.theorems.some((t: any) => t.status === "PROVEN")).length,
    theorems: v.theorems.length,
    proven,
    unproven: v.theorems.length - proven,
    theoremsAboutNoDeclaration: v.theorems.filter((t: any) => t.about.length === 0).length,
    theoremsWithExternalHypotheses: 0,
  }
  w.smt.summary = { ...w.smt.summary, ...smtSummary(w.smt.functions) }
  w.inputs = {
    ...w.inputs,
    verify: { ...w.inputs.verify, verdict: v.verdict },
    smt: { ...w.inputs.smt, modules: w.smt.modules },
    drt: { ...w.inputs.drt, modules: w.drt.modules, verdict: w.drt.verdict, seed: w.drt.seed },
  }
}

/** The clean world: module a.ts (f -> g, a theorem about f), module b.ts (h run by nothing, r refused). */
export function world(): World {
  const modules = [{ path: "a.ts", tsirHash: HASH_A }, { path: "b.ts", tsirHash: HASH_B }]
  const smtRows = [
    { module: "a.ts", fn: "f", verdict: "BOUNDED", query: "spec", depth: 3 },
    { module: "a.ts", fn: "g", verdict: "unknown", reason: "no query planned: the function has no `//@ ensures` and its result is not a number" },
  ]
  const verify = {
    format: "tsl-report/1",
    verdict: "pass",
    project: { claimLevels: { ...CLAIM_LEVEL_DEFINITIONS }, modules },
    steps: ["extract", "translate", "build", "audit", "theorems"].map((step) => ({ step, status: "pass", detail: "", failures: [] })),
    declarations: [
      row("t:a.ts#T", "a.ts", "type"),
      row("v:a.ts#f", "a.ts", "function", { modelFault: "possible", stops: [STOP], deps: ["v:a.ts#g"], assumptions: ["a:1"], theorems: [{ name: "thm_f", status: "PROVEN" }] }),
      row("v:a.ts#g", "a.ts", "function"),
      row("v:b.ts#h", "b.ts", "function"),
      row("v:b.ts#r", "b.ts", "value", { extraction: { status: "refused", codes: ["TSL-E101"] }, translation: { status: "not-reached", codes: [], lean: null }, build: "not-reached" }),
    ],
    theorems: [
      { name: "thm_f", status: "PROVEN", kernelChecked: true, axioms: ["propext"], about: ["v:a.ts#f"], boundaries: ["model-fault"], assumptions: ["a:1"], hypotheses: [] },
    ],
    assumptions: [
      { id: "a:1", kind: "realm", level: "ASSUMED", modules: ["a.ts", "b.ts"], decls: [] },
      { id: "b:model-fault", kind: "model-boundary", level: "ASSUMED", modules: [], decls: [] },
    ],
    summary: {},
  }
  const smt = { reportVersion: "smt-analyze/4", modules, summary: {}, functions: smtRows }
  const drt = {
    format: "tsl-drt-report/2",
    modules,
    profile: "pr",
    seed: 7,
    verdict: "pass",
    functions: [
      { key: "v:a.ts#f", seed: 1, cases: 11, ok: 8, throw: 2, outOfModel: 1, outside: { "none:external": 1 }, divergences: 0, harness: 0 },
      { key: "v:a.ts#g", seed: 2, cases: 4, ok: 4, throw: 0, outOfModel: 0, outside: {}, divergences: 0, harness: 0 },
    ],
    notRun: [{ key: "v:b.ts#h", exported: false, reason: "not exported: Node cannot call it" }],
    divergences: [],
    harness: [],
  }
  const w: World = {
    verify,
    smt,
    drt,
    divergences: { format: "tsl-drt-divergences/0", profile: "pr", seed: 7, divergences: [], harness: [] },
    inputs: {
      verify: { format: "tsl-report/1", sha256: H("1"), verdict: "pass" },
      smt: { format: "smt-analyze/4", sha256: H("2"), modules },
      drt: { format: "tsl-drt-report/2", sha256: H("3"), profile: "pr", seed: 7, verdict: "pass", modules },
      divergences: { sha256: H("4") },
    },
  }
  resum(w)
  return w
}

export const combine = (w: World): ClaimsDocument => combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)

/** The combined document as JSON (what a file holds), so a test can forge it field by field. */
export const plain = (d: ClaimsDocument): any => JSON.parse(JSON.stringify(d))

/** Build a world, mutate it, combine. */
export function build(mutate?: (w: World) => void): ClaimsDocument {
  const w = world()
  mutate?.(w)
  return combine(w)
}

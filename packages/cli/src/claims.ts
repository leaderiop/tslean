/**
 * The one claim-level judgement (ADR-EL-015, ARCHITECTURE §6, D-08).
 *
 * This module is the only place that decides and names a claim level. The
 * producers (the Lean pipeline, smt, drt, the assumption register) emit raw
 * evidence; the judges below turn one subject's evidence into a level, and
 * `claimInvariants` re-judges every level a document records from the
 * evidence it records. No I/O: the tests are evidence tables.
 *
 * Parts of one property combine by the weakest (`judgeSpec`, `judgeFidelity`);
 * independent evidence for one property is headlined by the strongest sound
 * level (`headline`); ASSUMED is what a property rests on, never a headline.
 */
import { ALLOWED_AXIOMS } from "./lean/index.ts"

export type Claim =
  | { readonly level: "PROVEN" }
  | { readonly level: "BOUNDED"; readonly depth: number }
  | { readonly level: "TESTED"; readonly cases: number; readonly seed: number; readonly profile: string; readonly outOfModel: number }
  | { readonly level: "REFUTED"; readonly witness: Witness }
  | { readonly level: "ASSUMED"; readonly register: string; readonly kind: string }

/** Not a claim: reported with its reason, never counted as evidence. */
export type NoClaim =
  | { readonly level: "UNPROVEN"; readonly reason: string }
  | { readonly level: "unconfirmed"; readonly reason: string }
  | { readonly level: "unknown"; readonly reason: string }
  | { readonly level: "untested"; readonly reason: string }
  | { readonly level: "stale"; readonly reason: string }

export type Judgement = Claim | NoClaim

/** Replay-confirmed witnesses: tsl-value/0 JSON (D-04 codec). */
export type Witness =
  | { readonly source: "smt-replay"; readonly query: "spec" | "no-fail"; readonly input: readonly unknown[]; readonly outcome: unknown; readonly rounds: number }
  | { readonly source: "drt"; readonly kind: string; readonly input: readonly unknown[]; readonly replay: string }
  | { readonly source: "smt-replay-oracle"; readonly input: readonly unknown[]; readonly ts: string; readonly lean: string }

/* ---------------- evidence: the producers' raw facts (no level words) ---------------- */

export interface TheoremEvidence {
  readonly name: string
  readonly kernelChecked: boolean
  readonly axioms: readonly string[]
}

/** D-06's replay record, as claims needs it (smt's ReplayEvidence maps onto it in T-CLAIM-03). */
export interface ReplayOutcome {
  readonly confirmed: boolean
  readonly reason?: string
  /** tsl-value/0 JSON. */
  readonly input: readonly unknown[]
  /** What the real TypeScript did. */
  readonly ts: unknown
  readonly lean?:
    | { readonly k: "agree" }
    | { readonly k: "diverge"; readonly kind: string; readonly ts: string; readonly lean: string }
    | { readonly k: "outside"; readonly reason: string }
    | { readonly k: "harness"; readonly detail: string }
    | { readonly k: "skipped"; readonly reason: string }
  readonly rounds?: number
}

export type QueryEvidence =
  | { readonly query: "spec" | "no-fail"; readonly tier: "bounded"; readonly depth: number }
  | { readonly query: "spec" | "no-fail"; readonly tier: "unknown"; readonly reason: string }
  | { readonly query: "spec" | "no-fail"; readonly tier: "counterexample"; readonly exact: boolean; readonly replay: ReplayOutcome }

export type FidelityEvidence =
  | {
      readonly run: true
      readonly profile: string
      readonly seed: number
      readonly agree: number
      readonly outOfModel: number
      readonly divergences: readonly {
        readonly kind: string
        readonly status: "confirmed" | "flaky"
        readonly input: readonly unknown[]
        readonly replay: string
      }[]
      readonly harness: number
    }
  | { readonly run: false; readonly reason: string }

export interface RegisterEntry {
  readonly id: string
  readonly kind: string
}

export interface ModuleHashes {
  readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]
}

/* ---------------- judges: pure; the only producers of level words ---------------- */

/** PROVEN iff the kernel replay checked the theorem and every axiom it rests on
 * is allowed; UNPROVEN's reason is "depends on <disallowed, …>" or "the kernel
 * replay did not check it". */
export function judgeTheorem(e: TheoremEvidence): { readonly level: "PROVEN" } | { readonly level: "UNPROVEN"; readonly reason: string } {
  const disallowed = e.axioms.filter((a) => !ALLOWED_AXIOMS.includes(a))
  if (disallowed.length > 0) return { level: "UNPROVEN", reason: `depends on ${disallowed.join(", ")}` }
  if (!e.kernelChecked) return { level: "UNPROVEN", reason: "the kernel replay did not check it" }
  return { level: "PROVEN" }
}

/** The reason of a judgement over no query at all: nothing was established. */
export const NO_QUERY_REASON = "no query planned: the function has no `//@ ensures` and its result is not a number"

const UNCONFIRMED_REASON = "the counterexample replay did not confirm it"

/**
 * T-PS-21: the spec's queries combine by the weakest. The `spec` query is
 * decided first. REFUTED is existential: one replay-confirmed counterexample
 * (the first) establishes it. BOUNDED is universal: only when every query is
 * bounded, and at least one, at the smallest depth. Otherwise the first
 * unconfirmed counterexample, else the first unknown, with its reason; no
 * query is unknown(NO_QUERY_REASON).
 */
export function judgeSpec(queries: readonly QueryEvidence[]): Judgement {
  if (queries.length === 0) return { level: "unknown", reason: NO_QUERY_REASON }
  const ordered = [...queries.filter((q) => q.query === "spec"), ...queries.filter((q) => q.query !== "spec")]
  let unconfirmed: Judgement | undefined
  let unknown: Judgement | undefined
  const depths: number[] = []
  for (const q of ordered) {
    if (q.tier === "counterexample") {
      if (q.replay.confirmed) {
        return { level: "REFUTED", witness: { source: "smt-replay", query: q.query, input: q.replay.input, outcome: q.replay.ts, rounds: q.replay.rounds ?? 1 } }
      }
      unconfirmed ??= { level: "unconfirmed", reason: q.replay.reason ?? UNCONFIRMED_REASON }
    } else if (q.tier === "unknown") {
      unknown ??= { level: "unknown", reason: q.reason }
    } else {
      depths.push(q.depth)
    }
  }
  return unconfirmed ?? unknown ?? { level: "BOUNDED", depth: Math.min(...depths) }
}

/**
 * TESTED(K, seed) iff K (the agreeing cases; outside-the-model cases are
 * counted, never part of K) is at least 1 and there is no divergence
 * (confirmed or flaky), no harness failure and no oracle replay whose Lean
 * side diverged or hit the harness. A confirmed DRT divergence is REFUTED
 * (drt witness); an oracle replay where Lean disagreed with the real
 * TypeScript is REFUTED (smt-replay-oracle witness). Flaky, harness,
 * all-outside and not-run are untested with their reason.
 */
export function judgeFidelity(drt: FidelityEvidence, oracleReplays: readonly ReplayOutcome[]): Judgement {
  if (drt.run) {
    const confirmed = drt.divergences.find((d) => d.status === "confirmed")
    if (confirmed !== undefined) return { level: "REFUTED", witness: { source: "drt", kind: confirmed.kind, input: confirmed.input, replay: confirmed.replay } }
  }
  for (const r of oracleReplays) {
    if (r.lean?.k === "diverge") return { level: "REFUTED", witness: { source: "smt-replay-oracle", input: r.input, ts: r.lean.ts, lean: r.lean.lean } }
  }
  if (!drt.run) return { level: "untested", reason: drt.reason }
  const flaky = drt.divergences.filter((d) => d.status === "flaky").length
  if (flaky > 0) return { level: "untested", reason: `${flaky} flaky divergence${flaky === 1 ? "" : "s"}: not reproduced on replay` }
  if (drt.harness > 0) return { level: "untested", reason: `${drt.harness} harness failure${drt.harness === 1 ? "" : "s"}` }
  const oracleHarness = oracleReplays.find((r) => r.lean?.k === "harness")
  if (oracleHarness?.lean?.k === "harness") return { level: "untested", reason: `oracle replay harness failure: ${oracleHarness.lean.detail}` }
  if (drt.agree < 1) {
    return {
      level: "untested",
      reason: drt.outOfModel > 0 ? `every one of ${drt.outOfModel} cases was outside the model` : "no case ran",
    }
  }
  return { level: "TESTED", cases: drt.agree, seed: drt.seed, profile: drt.profile, outOfModel: drt.outOfModel }
}

export function judgeAssumption(e: RegisterEntry): Extract<Claim, { level: "ASSUMED" }> {
  return { level: "ASSUMED", register: e.id, kind: e.kind }
}

/**
 * Independent evidence for ONE property is headlined by the strongest sound
 * level: REFUTED > PROVEN > BOUNDED > TESTED (the first of that level wins).
 * Every other judgement is `supporting`. A REFUTED beside a PROVEN or a
 * BOUNDED is a contradiction, returned and never resolved. ASSUMED is never a
 * headline; with no claim at all the headline is the first non-claim, else
 * unknown("no evidence").
 */
export function headline(js: readonly Judgement[]): { readonly headline: Judgement; readonly supporting: readonly Judgement[]; readonly contradiction: boolean } {
  const order = ["REFUTED", "PROVEN", "BOUNDED", "TESTED"] as const
  let top: Judgement | undefined
  for (const level of order) {
    top = js.find((j) => j.level === level)
    if (top !== undefined) break
  }
  top ??= js.find((j) => j.level !== "ASSUMED") ?? { level: "unknown", reason: "no evidence" }
  const supporting = js.filter((j) => j !== top)
  const has = (level: Judgement["level"]) => js.some((j) => j.level === level)
  return { headline: top, supporting, contradiction: has("REFUTED") && (has("PROVEN") || has("BOUNDED")) }
}

/** ARCHITECTURE §6: a PROVEN theorem about a declaration whose fidelity is
 * REFUTED (itself or a declaration it reaches) keeps PROVEN and gains this
 * boundary; the combined verdict fails. */
export const FIDELITY_REFUTED_BOUNDARY = "fidelity-refuted"

export function theoremBoundaries(
  about: readonly string[],
  deps: ReadonlyMap<string, readonly string[]>,
  fidelity: ReadonlyMap<string, Judgement>,
): readonly string[] {
  const seen = new Set<string>()
  const stack = [...about]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    if (fidelity.get(id)?.level === "REFUTED") return [FIDELITY_REFUTED_BOUNDARY]
    stack.push(...(deps.get(id) ?? []))
  }
  return []
}

/** Freshness: evidence whose module hashes differ from `expected` is stale
 * (never a claim). The reason names the first differing module. */
export function freshness(expected: ModuleHashes, evidence: ModuleHashes, source: string): NoClaim | null {
  const have = new Map(evidence.modules.map((m) => [m.path, m.tsirHash]))
  const want = new Map(expected.modules.map((m) => [m.path, m.tsirHash]))
  const stale = (why: string): NoClaim => ({ level: "stale", reason: `${source}: ${why}` })
  for (const [path, hash] of want) {
    const got = have.get(path)
    if (got === undefined) return stale(`no evidence for module ${path}`)
    if (got !== hash) return stale(`module ${path} changed since the evidence was produced (${got} is not ${hash})`)
  }
  for (const path of have.keys()) if (!want.has(path)) return stale(`evidence about module ${path}, which is not in the verified program`)
  return null
}

/** The definitions every report prints. PROVEN and UNPROVEN keep verify.ts's text verbatim. */
export const CLAIM_LEVEL_DEFINITIONS: Readonly<Record<Judgement["level"], string>> = {
  PROVEN:
    "a Lean theorem that exists in the built proof library, replayed through the kernel with everything it depends on outside the Lean toolchain, axioms within {propext, Classical.choice, Quot.sound}; it holds under the assumptions and hypotheses listed with it",
  UNPROVEN: "a theorem whose axioms include anything else (e.g. sorryAx), or that the kernel replay did not check; never a claim",
  BOUNDED: "every query of the spec was answered unsat within depth N; a statement about inputs up to that bound, not a proof",
  TESTED: "K differential-testing cases agreed with the real TypeScript under run seed S, with no divergence and no harness failure; K counts agreeing cases only, never outside-the-model ones",
  REFUTED: "a counterexample confirmed by replay on the real TypeScript (or a divergence the oracle confirmed); the witness is recorded",
  ASSUMED: "a trust point from the assumption register that the claims beside it rest on; listed with the property, never a headline",
  unconfirmed: "a solver counterexample that the replay on the real TypeScript did not confirm; not a confirmed bug and never a claim",
  unknown: "no trustworthy solver answer (timeout, solver error or no query planned); never a claim",
  untested: "no usable differential-testing evidence (not run, flaky, harness failure or every case outside the model); never a claim",
  stale: "evidence about a different TSIR than the one verified; never a claim",
}

/* ---------------- the claim-bearing views of the evidence documents ---------------- */

/** tsl-report/1 (T-CLAIM-02 produces it). */
export interface VerifyReportView {
  readonly format: "tsl-report/1"
  readonly verdict: "pass" | "fail"
  readonly project: ModuleHashes & { readonly claimLevels: Readonly<Record<string, string>> }
  readonly steps: readonly { readonly step: string; readonly status: string }[]
  readonly theorems: readonly {
    readonly name: string
    readonly status: string
    readonly kernelChecked: boolean
    readonly axioms: readonly string[]
    readonly boundaries: readonly string[]
  }[]
  readonly assumptions: readonly { readonly id: string; readonly kind: string; readonly level: string }[]
}

/** One smt-analyze/3 row (T-RUN-03 produces the format; T-CLAIM-03 the judgement). */
export interface AnalyzeRowView {
  readonly module: string
  readonly fn: string
  readonly verdict: string
  readonly query?: string
  readonly depth?: number
  readonly reason?: string
  /** The replay record (T-PS-20 fields). */
  readonly input?: unknown
  readonly result?: unknown
  /** The TS side of the replay (T-RUN-03): `ok` | `thrown` | `outside` | `failed` | `timeout`. Only `ok` and `thrown` can confirm. */
  readonly replayStatus?: string
}

export interface AnalyzeReportView extends ModuleHashes {
  readonly reportVersion: "smt-analyze/3"
  readonly summary: { readonly functions: number; readonly refuted: number; readonly unconfirmed: number; readonly bounded: number; readonly unknown: number }
  readonly functions: readonly AnalyzeRowView[]
}

/** tsl-drt-report/1 (T-CLAIM-04 produces it): raw evidence, no level words. */
export interface DrtReportView extends ModuleHashes {
  readonly format: "tsl-drt-report/1"
  readonly profile: string
  readonly seed: number
}

/* ---------------- claimInvariants ---------------- */

const obj = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)
const HEX64 = /^[0-9a-f]{64}$/
const LEVEL_WORDS: ReadonlySet<string> = new Set(Object.keys(CLAIM_LEVEL_DEFINITIONS))

/** `modules` is a sorted, duplicate-free list of `{path, tsirHash}` with 64-hex hashes. */
function modulesViolations(at: string, modules: unknown, nonEmpty: boolean): string[] {
  if (!Array.isArray(modules)) return [`${at}: missing or not an array`]
  const out: string[] = []
  if (nonEmpty && modules.length === 0) out.push(`${at}: empty`)
  let previous: string | undefined
  modules.forEach((m, i) => {
    if (!obj(m) || typeof m.path !== "string" || typeof m.tsirHash !== "string") {
      out.push(`${at}[${i}]: not a {path, tsirHash} record`)
      return
    }
    if (!HEX64.test(m.tsirHash)) out.push(`${at}[${i}]: tsirHash of ${m.path} is not 64 lowercase hex digits`)
    if (previous !== undefined && !(previous < m.path)) out.push(`${at}[${i}]: ${m.path} is ${previous === m.path ? "a duplicate" : "out of order"} (paths must be sorted and unique)`)
    previous = m.path
  })
  return out
}

/** The re-judged level of a recorded top-level theorem, or undefined when its evidence is malformed (a shape problem reported elsewhere). */
function rejudge(t: unknown): "PROVEN" | "UNPROVEN" | undefined {
  if (!obj(t) || !Array.isArray(t.axioms) || !t.axioms.every((a) => typeof a === "string") || typeof t.kernelChecked !== "boolean") return undefined
  return judgeTheorem({ name: String(t.name), kernelChecked: t.kernelChecked, axioms: t.axioms as string[] }).level
}

/**
 * The per-declaration theorem statuses and the summary counts of a
 * tsl-report/1 (C08.1): every one is re-judged from the top-level theorem
 * evidence, by the rule the report builder uses to derive it.
 */
function declarationViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = []
  const theorems = Array.isArray(doc.theorems) ? doc.theorems : []
  const byName = new Map<string, { readonly i: number; readonly t: unknown }>()
  theorems.forEach((t, i) => {
    if (!obj(t) || typeof t.name !== "string") return
    const first = byName.get(t.name)
    if (first !== undefined) out.push(`theorems[${i}]: duplicate theorem name ${JSON.stringify(t.name)} (first at theorems[${first.i}])`)
    else byName.set(t.name, { i, t })
  })
  if (!Array.isArray(doc.declarations)) return [...out, "declarations: missing or not an array"]
  const rows = doc.declarations
  const rowOfId = new Map<string, number>()
  rows.forEach((row, i) => {
    if (!obj(row)) return
    if (typeof row.id === "string") {
      const first = rowOfId.get(row.id)
      if (first !== undefined) out.push(`declarations[${i}]: duplicate declaration id ${JSON.stringify(row.id)} (first at declarations[${first}])`)
      else rowOfId.set(row.id, i)
    }
  })
  const listed = new Set<string>()
  const provenRows = new Set<number>()
  rows.forEach((row, i) => {
    const at = `declarations[${i}]`
    if (!obj(row)) return void out.push(`${at}: not an object`)
    if (!Array.isArray(row.theorems)) return void out.push(`${at}.theorems: not an array`)
    const seen = new Set<string>()
    row.theorems.forEach((e, j) => {
      const here = `${at}.theorems[${j}]`
      if (!obj(e) || typeof e.name !== "string") return void out.push(`${here}: not a {name, status} record`)
      if (seen.has(e.name)) out.push(`${here}: theorem ${JSON.stringify(e.name)} is listed twice in the declaration`)
      seen.add(e.name)
      const hit = byName.get(e.name)
      if (hit === undefined) return void out.push(`${here}: theorem ${JSON.stringify(e.name)} is not in theorems`)
      listed.add(`${i}\u0000${e.name}`)
      const about = obj(hit.t) && Array.isArray(hit.t.about) ? hit.t.about : []
      if (typeof row.id !== "string" || !about.includes(row.id)) out.push(`${here}: theorems[${hit.i}] is not about declaration ${JSON.stringify(row.id)}`)
      const level = rejudge(hit.t)
      if (level === undefined) return
      if (e.status !== level) out.push(`${here}: ${JSON.stringify(e.status)} but theorems[${hit.i}] (${e.name}) is re-judged ${level}`)
      if (level === "PROVEN") provenRows.add(i)
    })
  })
  // The other direction: a theorem about a declaration of this document is listed in its row.
  theorems.forEach((t, k) => {
    if (!obj(t) || typeof t.name !== "string" || byName.get(t.name)?.i !== k || !Array.isArray(t.about)) return
    for (const id of t.about) {
      const i = typeof id === "string" ? rowOfId.get(id) : undefined
      if (i !== undefined && !listed.has(`${i}\u0000${t.name}`)) out.push(`theorems[${k}]: about ${JSON.stringify(id)} but declarations[${i}].theorems does not list it`)
    }
  })
  if (!obj(doc.summary)) return [...out, "summary: missing"]
  const count = (xs: readonly unknown[], p: (x: unknown) => boolean): number => xs.filter(p).length
  const rowField = (r: unknown, k: string, sub?: string): unknown => {
    if (!obj(r)) return undefined
    const v = r[k]
    return sub === undefined ? v : obj(v) ? v[sub] : undefined
  }
  const rejudged: Readonly<Record<string, number>> = {
    declarations: rows.length,
    extracted: count(rows, (r) => rowField(r, "extraction", "status") === "extracted"),
    extractionRefused: count(rows, (r) => rowField(r, "extraction", "status") === "refused"),
    translated: count(rows, (r) => rowField(r, "translation", "status") === "translated"),
    translationRefused: count(rows, (r) => rowField(r, "translation", "status") === "refused"),
    built: count(rows, (r) => rowField(r, "build") === "built"),
    declarationsWithProvenTheorems: provenRows.size,
    theorems: theorems.length,
    proven: count(theorems, (t) => rejudge(t) === "PROVEN"),
    unproven: count(theorems, (t) => rejudge(t) !== "PROVEN"),
    theoremsAboutNoDeclaration: count(theorems, (t) => obj(t) && Array.isArray(t.about) && t.about.length === 0),
    theoremsWithExternalHypotheses: count(theorems, (t) => obj(t) && Array.isArray(t.hypotheses) && t.hypotheses.some((h) => obj(h) && h.kind === "external")),
  }
  for (const [k, n] of Object.entries(rejudged)) {
    if (doc.summary[k] !== n) out.push(`summary.${k}: recorded ${JSON.stringify(doc.summary[k])}, re-judged ${n}`)
  }
  return out
}

function verifyViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = []
  const project = obj(doc.project) ? doc.project : undefined
  if (project === undefined) out.push("project: missing")
  else {
    out.push(...modulesViolations("project.modules", project.modules, doc.verdict === "pass"))
    const levels = obj(project.claimLevels) ? project.claimLevels : {}
    const sameKeys = Object.keys(levels).sort().join("\u0000") === Object.keys(CLAIM_LEVEL_DEFINITIONS).sort().join("\u0000")
    if (!sameKeys || Object.entries(CLAIM_LEVEL_DEFINITIONS).some(([k, v]) => levels[k] !== v)) out.push("project.claimLevels: not CLAIM_LEVEL_DEFINITIONS")
  }
  if (!Array.isArray(doc.theorems)) out.push("theorems: missing or not an array")
  else {
    doc.theorems.forEach((t, i) => {
      const at = `theorems[${i}]`
      if (!obj(t)) return void out.push(`${at}: not an object`)
      const axioms = Array.isArray(t.axioms) && t.axioms.every((a) => typeof a === "string") ? (t.axioms as string[]) : undefined
      if (axioms === undefined) return void out.push(`${at}.axioms: not a string array`)
      if (typeof t.kernelChecked !== "boolean") return void out.push(`${at}.kernelChecked: not a boolean`)
      const judged = judgeTheorem({ name: String(t.name), kernelChecked: t.kernelChecked, axioms })
      if (t.status !== judged.level) {
        out.push(
          judged.level === "UNPROVEN"
            ? `${at}: ${JSON.stringify(t.status)} but ${judged.reason} (re-judged UNPROVEN)`
            : `${at}: ${JSON.stringify(t.status)} but the evidence is PROVEN`,
        )
      }
      if (!Array.isArray(t.boundaries) || !t.boundaries.every((b) => typeof b === "string")) out.push(`${at}.boundaries: not a string array`)
    })
  }
  out.push(...declarationViolations(doc))
  if (!Array.isArray(doc.assumptions)) out.push("assumptions: missing or not an array")
  else {
    doc.assumptions.forEach((a, i) => {
      if (!obj(a) || a.level !== judgeAssumption({ id: String(obj(a) ? a.id : ""), kind: String(obj(a) ? a.kind : "") }).level) out.push(`assumptions[${i}]: level is not ASSUMED`)
    })
  }
  return out
}

const REPLAY_STATUSES: ReadonlySet<string> = new Set(["ok", "thrown", "outside", "failed", "timeout"])

/** A replayed row's `replayStatus` against its level (D-06 §7/§8): an unknown value is a problem; a REFUTED row needs
 * a replay that ran (`ok` or `thrown`); a replay that did not run to an outcome (`outside`, `failed`, `timeout`) can
 * only be `unconfirmed`. Absent is allowed (documents from before T-RUN-03 have none). */
function replayStatusViolations(at: string, row: Readonly<Record<string, unknown>>): string[] {
  const status = row.replayStatus
  if (status === undefined) return []
  if (typeof status !== "string" || !REPLAY_STATUSES.has(status)) return [`${at}: replayStatus ${JSON.stringify(status)} is not ok, thrown, outside, failed or timeout`]
  const ran = status === "ok" || status === "thrown"
  if (row.verdict === "REFUTED" && !ran) return [`${at}: REFUTED but its replayStatus is ${status} (only ok or thrown confirm)`]
  if (!ran && row.verdict !== "unconfirmed") return [`${at}: replayStatus ${status} but the level is ${JSON.stringify(row.verdict)}, not unconfirmed`]
  return []
}

/** The seeded-bug bench of an `--bench` report: each entry is one query's judgement (no module, function or depth),
 * and a REFUTED one carries its replay record like a function row. `confirmedCount` is the entries REFUTED by `spec`. */
function benchViolations(bench: unknown): string[] {
  if (bench === undefined) return []
  if (!obj(bench) || !Array.isArray(bench.entries)) return ["bench.entries: missing or not an array"]
  const out: string[] = []
  let confirmed = 0
  bench.entries.forEach((e, i) => {
    const at = `bench.entries[${i}]`
    if (!obj(e) || typeof e.verdict !== "string") return void out.push(`${at}: not a {bug, verdict} entry`)
    if (!["REFUTED", "unconfirmed", "BOUNDED", "unknown"].includes(e.verdict)) return void out.push(`${at}: verdict ${JSON.stringify(e.verdict)} is not REFUTED, unconfirmed, BOUNDED or unknown`)
    const hasReplay = e.input !== undefined && e.result !== undefined
    if (e.verdict === "REFUTED") {
      if (!hasReplay) out.push(`${at}: REFUTED without the replay record (input and result)`)
      if (e.query === "spec") confirmed++
    }
    if (e.verdict === "unconfirmed" && typeof e.reason !== "string") out.push(`${at}: unconfirmed without a reason`)
    if (e.verdict === "BOUNDED" && (e.input !== undefined || e.result !== undefined)) out.push(`${at}: BOUNDED carries a replay record`)
    out.push(...replayStatusViolations(at, e))
  })
  if (bench.confirmedCount !== confirmed) out.push(`bench.confirmedCount: recorded ${JSON.stringify(bench.confirmedCount)}, re-judged ${confirmed}`)
  return out
}

function analyzeViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = modulesViolations("modules", doc.modules, false)
  if (!Array.isArray(doc.functions)) return [...out, "functions: missing or not an array"]
  const groups = new Map<string, QueryEvidence[]>()
  doc.functions.forEach((row, i) => {
    const at = `functions[${i}]`
    if (!obj(row) || typeof row.module !== "string" || typeof row.fn !== "string" || typeof row.verdict !== "string") return void out.push(`${at}: not a {module, fn, verdict} row`)
    const key = `${row.module}\u0000${row.fn}`
    const list = groups.get(key) ?? []
    groups.set(key, list)
    const query = row.query === "no-fail" ? "no-fail" : "spec"
    const hasReplay = row.input !== undefined && row.result !== undefined
    out.push(...replayStatusViolations(at, row))
    switch (row.verdict) {
      case "REFUTED":
      case "unconfirmed": {
        if (row.verdict === "REFUTED" && !hasReplay) out.push(`${at}: REFUTED without the replay record (input and result)`)
        if (row.verdict === "unconfirmed" && typeof row.reason !== "string") out.push(`${at}: unconfirmed without a reason`)
        const input = Array.isArray(row.input) ? row.input : row.input === undefined ? [] : [row.input]
        list.push({
          query,
          tier: "counterexample",
          exact: true,
          replay: { confirmed: row.verdict === "REFUTED", ...(typeof row.reason === "string" ? { reason: row.reason } : {}), input, ts: row.result },
        })
        break
      }
      case "BOUNDED":
        if (typeof row.depth !== "number") out.push(`${at}: BOUNDED without a depth`)
        if (row.input !== undefined || row.result !== undefined) out.push(`${at}: BOUNDED carries a replay record`)
        list.push({ query, tier: "bounded", depth: typeof row.depth === "number" ? row.depth : 0 })
        break
      case "unknown":
        list.push({ query, tier: "unknown", reason: typeof row.reason === "string" ? row.reason : "" })
        break
      default:
        out.push(`${at}: verdict ${JSON.stringify(row.verdict)} is not REFUTED, unconfirmed, BOUNDED or unknown`)
    }
  })
  const counts = { functions: groups.size, refuted: 0, unconfirmed: 0, bounded: 0, unknown: 0 }
  for (const queries of groups.values()) {
    const level = judgeSpec(queries).level
    if (level === "REFUTED") counts.refuted++
    else if (level === "unconfirmed") counts.unconfirmed++
    else if (level === "BOUNDED") counts.bounded++
    else counts.unknown++
  }
  if (!obj(doc.summary)) out.push("summary: missing")
  else {
    for (const [k, n] of Object.entries(counts)) {
      if (doc.summary[k] !== n) out.push(`summary.${k}: recorded ${JSON.stringify(doc.summary[k])}, re-judged ${n}`)
    }
  }
  out.push(...benchViolations(doc.bench))
  return out
}

function drtViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = modulesViolations("modules", doc.modules, false)
  const walk = (at: string, v: unknown): void => {
    if (typeof v === "string") {
      if (LEVEL_WORDS.has(v)) out.push(`${at}: the string ${JSON.stringify(v)} is a claim-level word (the DRT report is raw evidence)`)
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(`${at}[${i}]`, x))
    else if (obj(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (k === "level") out.push(`${at}.${k}: a field named level (the DRT report is raw evidence)`)
        walk(`${at}.${k}`, x)
      }
    }
  }
  walk("$", doc)
  return out
}

/**
 * Re-judge every level the document records from the evidence it records;
 * each string is a located violation ("theorems[3]: ..."). Recognizes
 * tsl-report/1, smt-analyze/3 and tsl-drt-report/1 by `format` /
 * `reportVersion`; any other document is one "unsupported document" violation.
 * T-CLAIM-05 adds tsl-claims/0.
 */
export function claimInvariants(doc: unknown): readonly string[] {
  if (obj(doc)) {
    if (doc.format === "tsl-report/1") return verifyViolations(doc)
    if (doc.reportVersion === "smt-analyze/3") return analyzeViolations(doc)
    if (doc.format === "tsl-drt-report/1") return drtViolations(doc)
  }
  const named = obj(doc) ? (doc.format ?? doc.reportVersion) : undefined
  return [`unsupported document: ${typeof named === "string" ? named : "no format or reportVersion"}`]
}

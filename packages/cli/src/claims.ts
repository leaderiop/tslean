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
import { CALLERS_ID } from "./caller-inputs.ts"
import { stopsProblems } from "./model-stops.ts"
import { BOUNDARY_WORDS } from "./theorem-words.ts"
import type { ModelStop } from "./model-stops.ts"
import { DRT_REPORT_FORMAT, ORACLE_RECORD, pendingModule } from "@ts-lean/drt"
import { idModule, toCanonicalJson } from "@ts-lean/tsir"
import { ALLOWED_AXIOMS } from "./lean/judge.ts"

export type Claim =
  /** `reason`: what failed in the run and says nothing about this theorem. */
  | { readonly level: "PROVEN"; readonly reason?: string }
  | { readonly level: "BOUNDED"; readonly depth: number }
  | { readonly level: "TESTED"; readonly cases: number; readonly seed: number; readonly profile: string; readonly outOfModel: number }
  | { readonly level: "REFUTED"; readonly witness: Witness }
  | { readonly level: "ASSUMED"; readonly register: string; readonly kind: string }

/** Not a claim: reported with its reason, never counted as evidence. */
export type NoClaim =
  | { readonly level: "CONDITIONAL"; readonly reason: string }
  | { readonly level: "UNPROVEN"; readonly reason: string }
  | { readonly level: "unconfirmed"; readonly reason: string }
  | { readonly level: "unknown"; readonly reason: string }
  | { readonly level: "untested"; readonly reason: string }
  | { readonly level: "stale"; readonly reason: string }

export type Judgement = Claim | NoClaim
/** A judgement that has a witness against the program. */
export type Refuted = Extract<Judgement, { level: "REFUTED" }>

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
  /** The proof library was built without a wall, and its code trusted (`--trust-proof-build`). Absent: no. */
  readonly buildTrusted?: true
  /** Of the declarations with an annotation that was not read, those that the statement or the proof reaches (T-P6-635). Absent, or with a name
   * that the step did not fail for: not known. */
  readonly unread?: readonly string[]
  /** The Lean names of the program that the theorem is about, or that such a declaration rests on, and that belong to no declaration: nobody
   * can say what the theorem rests on. */
  readonly unknown?: readonly string[]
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
  /** The TS side of the replay (`ok` | `thrown` | `outside` | `failed` | `timeout`); only `ok` and `thrown` can confirm. */
  readonly status?: string
}

/**
 * One solved query's evidence. There is deliberately no `exact` flag (C08.12): the SMT solver does say whether a
 * model avoided every havoc value, but that fact is spent before claims sees it, by the replay that decides the
 * counterexample (an exact one is never re-solved, an unconfirmed exact one is an encoder bug, a havoc one may be an
 * over-approximation artifact; both are in `replay.reason`). The level then rests on `replay.confirmed` alone: a
 * havoc model that real TypeScript confirms IS a counterexample (REFUTED), and one that it does not confirm is
 * `unconfirmed` whatever its exactness, never BOUNDED and never a claim (spec 010 section 7, 013 section 7).
 */
export type QueryEvidence =
  | { readonly query: "spec" | "no-fail"; readonly tier: "bounded"; readonly depth: number }
  | { readonly query: "spec" | "no-fail"; readonly tier: "unknown"; readonly reason: string }
  | { readonly query: "spec" | "no-fail"; readonly tier: "counterexample"; readonly replay: ReplayOutcome }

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
      /** What the first harness record says; absent without one. */
      readonly harnessDetail?: string
      /** Why the agreeing cases are no evidence (T-P6-607): the module still held timers or requests at the end, or the answers of the oracle cannot be told
       * apart. Absent: they are. */
      readonly unseen?: string
    }
  | { readonly run: false; readonly reason: string }

export interface RegisterEntry {
  readonly id: string
  readonly kind: string
}

export interface ModuleHashes {
  readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]
}

/** The register entry of a run that built the proofs of others without a wall (T-P6-472). */
export const PROOF_BUILD_ASSUMPTION = "a:proof-build"

/** Why a combined report of such a run never passes: no theorem of it is PROVEN, also none that is about no declaration. */
const TRUSTED_BUILD = `the proof library was built without a wall and its code trusted (${PROOF_BUILD_ASSUMPTION})`

/* ---------------- judges: pure; the only producers of level words ---------------- */

/** The steps of `ts-lean verify`. */
export const VERIFY_STEPS = ["extract", "translate", "build", "audit", "theorems"] as const

/** The names that the failures of a recorded step are about, each of them (`Only`, `pipeline/steps.ts`), or `null`: then it says something
 * about every theorem. Which kind belongs to which step is fixed, and a record of any other shape names nothing. */
export function namesOf(record: Readonly<Record<string, unknown>>): { readonly kind: "declarations" | "proofs"; readonly names: readonly string[] } | null {
  const kind = record.step === "extract" ? "declarations" : record.step === "audit" || record.step === "theorems" ? "proofs" : null
  if (kind === null || record.status !== "fail" || !obj(record.only) || Object.keys(record.only).join() !== kind) return null
  const names = record.only[kind]
  return isStrArr(names) && names.length > 0 ? { kind, names } : null
}

/** At most three of the names, which every theorem of a run may have to repeat; the record of the step has them all. */
const some = (names: readonly string[]): string => (names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`)

/** The steps of a run that did not pass, as {@link judgeTheorem} takes them. */
export type NotPassed = readonly { readonly step: string; readonly said: string; readonly about: { readonly kind: "declarations" | "proofs"; readonly names: ReadonlySet<string> } | null }[]

/** Reads the recorded steps of a run, once for all its theorems. They can come from a document of any shape: a step with no record, or
 * with a record that is no `pass`, did not pass. */
export function notPassed(steps: readonly unknown[]): NotPassed {
  const records = new Map<unknown, { failed: boolean; passed: boolean; readonly first: Readonly<Record<string, unknown>>; count: number }>()
  for (const s of steps) {
    if (!obj(s)) continue
    const seen = records.get(s.step) ?? { failed: false, passed: true, first: s, count: 0 }
    records.set(s.step, seen)
    seen.count++
    if (s.status === "fail") seen.failed = true
    if (s.status !== "pass") seen.passed = false
  }
  return VERIFY_STEPS.flatMap((step) => {
    const found = records.get(step)
    if (found?.passed === true) return []
    const about = found?.count === 1 ? namesOf(found.first) : null
    const said = `the step ${step} ${found?.failed === true ? "failed" : "did not run"}`
    return [{ step, said: about === null ? said : `${said} for ${some(about.names)}`, about: about === null ? null : { kind: about.kind, names: new Set(about.names) } }]
  })
}

/** What the steps that did not pass say against the theorem `e` (`against`), and what failed without a word about it (`beside`). */
function stepsSay(e: Pick<TheoremEvidence, "name" | "unread">, steps: NotPassed): { readonly against: readonly string[]; readonly beside: readonly string[] } {
  const against: string[] = []
  const beside: string[] = []
  for (const { step, said, about } of steps) {
    if (about === null) against.push(said)
    else if (about.kind === "proofs") (about.names.has(e.name) ? against : beside).push(said)
    else if (e.unread === undefined || !e.unread.every((name) => about.names.has(name))) against.push(`${said}, and whether this reaches it is not known`)
    else {
      const reached = e.unread.filter((name) => about.names.has(name))
      if (reached.length > 0) against.push(`the step ${step} failed for ${some(reached)}, which this reaches`)
      else beside.push(said)
    }
  }
  return { against, beside }
}

/** PROVEN iff the kernel replay checked the theorem, every axiom it rests on
 * is allowed, and no step of the run says anything against it (T-P6-635). UNPROVEN's reason is "depends on <disallowed, …>", "the kernel
 * replay did not check it" or the steps that failed or did not run: what was read may then not be
 * what the source says. Where a step failed for others only, the theorem keeps its level, and the reason says what failed. CONDITIONAL in the place of PROVEN when the proofs were
 * built without a wall (T-P6-472): their code could change what was read. */
export function judgeTheorem(e: TheoremEvidence, steps: NotPassed): { readonly level: "PROVEN"; readonly reason?: string } | { readonly level: "CONDITIONAL" | "UNPROVEN"; readonly reason: string } {
  const disallowed = e.axioms.filter((a) => !ALLOWED_AXIOMS.includes(a))
  if (disallowed.length > 0) return { level: "UNPROVEN", reason: `depends on ${disallowed.join(", ")}` }
  if (!e.kernelChecked) return { level: "UNPROVEN", reason: "the kernel replay did not check it" }
  if (e.unknown !== undefined && e.unknown.length > 0) return { level: "UNPROVEN", reason: `nothing is established: it rests on ${some(e.unknown)}, and no declaration of the program has that name in Lean` }
  const { against, beside } = stepsSay(e, steps)
  if (against.length > 0) return { level: "UNPROVEN", reason: `nothing is established: ${against.join("; ")}` }
  const failed = beside.length === 0 ? null : `the run as a whole failed: ${beside.join("; ")}`
  if (e.buildTrusted === true) return { level: "CONDITIONAL", reason: `it holds if the build code of the proof library is honest (${PROOF_BUILD_ASSUMPTION})${failed === null ? "" : `; ${failed}`}` }
  return { level: "PROVEN", ...(failed === null ? {} : { reason: failed }) }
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
  return unconfirmed ?? unknown ?? { level: "BOUNDED", depth: minOf(depths) }
}

/**
 * TESTED(K, seed) iff K (the agreeing cases; outside-the-model cases are
 * counted, never part of K) is at least 1 and there is no divergence
 * (confirmed or flaky), no harness failure and no oracle replay whose Lean
 * side diverged or hit the harness. A confirmed DRT divergence is REFUTED
 * (drt witness); an oracle replay where Lean disagreed with the real
 * TypeScript is REFUTED (smt-replay-oracle witness). Flaky, harness,
 * all-outside, not-run and a function whose module still held a timer or a request (`unseen`) are untested with their reason.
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
  if (drt.harness > 0) return { level: "untested", reason: `${drt.harness} harness failure${drt.harness === 1 ? "" : "s"}${drt.harnessDetail === undefined ? "" : `: ${drt.harnessDetail}`}` }
  const oracleHarness = oracleReplays.find((r) => r.lean?.k === "harness")
  if (oracleHarness?.lean?.k === "harness") return { level: "untested", reason: `oracle replay harness failure: ${oracleHarness.lean.detail}` }
  if (drt.agree < 1) {
    return {
      level: "untested",
      reason: drt.outOfModel > 0 ? `every one of ${drt.outOfModel} cases was outside the model` : "no case ran",
    }
  }
  if (drt.unseen !== undefined) return { level: "untested", reason: drt.unseen }
  return { level: "TESTED", cases: drt.agree, seed: drt.seed, profile: drt.profile, outOfModel: drt.outOfModel }
}

export function judgeAssumption(e: RegisterEntry): Extract<Claim, { level: "ASSUMED" }> {
  return { level: "ASSUMED", register: e.id, kind: e.kind }
}

/* ---------------- the evidence of a DRT report ---------------- */

/**
 * What a DRT report says of each declaration, for `verify` and `report` alike (T-P6-607). The divergences and the harness failures are those of the report's
 * lists: a `fault` stands only there, and a count without a record is a divergence whose record is missing, not an agreement.
 */
export function readDrt(doc: Readonly<Record<string, unknown>>): {
  /** key -> its place in `functions`. */
  readonly functions: ReadonlyMap<string, number>
  readonly notRun: ReadonlyMap<string, string>
  readonly evidenceOf: (id: string) => FidelityEvidence
  /** The keys of the list of divergences: they need not stand in `functions`. */
  readonly divergent: readonly string[]
} {
  const number = (v: unknown): number => (typeof v === "number" ? v : 0)
  const byKey = (list: unknown): ReadonlyMap<string, readonly Readonly<Record<string, unknown>>[]> => Map.groupBy(arr(list).filter(obj), (x) => String(x.key))
  const runs = arr(doc.functions)
  const entries = byKey(runs)
  const functions = new Map(runs.flatMap((f, i): [string, number][] => (obj(f) && typeof f.key === "string" ? [[f.key, i]] : [])))
  const notRun = new Map(arr(doc.notRun).flatMap((n): [string, string][] => (obj(n) && typeof n.key === "string" ? [[n.key, String(n.reason)]] : [])))
  const divergences = byKey(doc.divergences)
  const harness = byKey(doc.harness)
  const pending = new Map(strs(doc.warnings).flatMap((w): [string, string][] => {
    const module = pendingModule(w)
    return module === null ? [] : [[module, w]]
  }))
  // A record of no function: which answer belongs to which question is not known, for none of them.
  const oracle = harness.get(ORACLE_RECORD)?.map((r) => String(r.detail))[0]
  const evidenceOf = (id: string): FidelityEvidence => {
    const at = functions.get(id)
    if (at === undefined && !divergences.has(id)) return { run: false, reason: notRun.get(id) ?? "the drt report has no entry for this declaration" }
    const f = at === undefined ? {} : (runs[at] as Readonly<Record<string, unknown>>)
    const counted = (entries.get(id) ?? []).reduce((sum, entry) => sum + number(entry.divergences), 0)
    const listed = (divergences.get(id) ?? []).map((d) => ({ kind: String(d.kind), status: d.status === "flaky" ? "flaky" as const : "confirmed" as const, input: arr(d.input), replay: String(d.replay) }))
    const detail = harness.get(id)?.[0]?.detail
    const unseen = pending.get(idModule(id) ?? "") ?? oracle
    return {
      run: true,
      profile: String(doc.profile),
      seed: number(doc.seed),
      agree: number(f.ok) + number(f.throw),
      outOfModel: number(f.outOfModel),
      divergences: listed.length === 0 && counted > 0 ? [{ kind: "no record", status: "confirmed", input: [], replay: `the report counts ${counted} and has no record of one` }] : listed,
      harness: Math.max(number(f.harness), harness.get(id)?.length ?? 0),
      ...(typeof detail === "string" ? { harnessDetail: detail } : {}),
      ...(unseen === undefined ? {} : { unseen }),
    }
  }
  return { functions, notRun, evidenceOf, divergent: [...divergences.keys()] }
}

/* ---------------- input-domain discharge (T-P5-12, EL-COMP-011 §6) ---------------- */

/** The register kind of a schema input domain: a parameter declared with an Effect schema's decoded type. */
export const INPUT_DOMAIN_KIND = "input-domain"

/** The DRT evidence a schema input domain's discharge rests on, as `verify` reads it from a {@link DRT_REPORT_FORMAT}
 * document (the committed PR report for the corpus) and records it beside the register entry. */
export interface InputDomainEvidence {
  /** The DRT report read (repository-relative). */
  readonly report: string
  readonly profile: string
  readonly seed: number
  /** The report's gate verdict (`pass` | `fail`). */
  readonly verdict: string
  /** The report names the declaration's module with the TSIR hash of the verified program. */
  readonly fresh: boolean
  /** How the run drew this parameter (its `inputDomains` record): from the schema, or from its TSIR type (the schema
   * did not load); `null`: the report records no such domain. */
  readonly drawn: "schema" | "type" | null
  /** The cases whose argument the run checked against the schema, and how many were outside its domain. */
  readonly cases: number
  readonly outside: number
  /** The declaration's divergences and harness errors in that run (its function report; 0 when it was not run). */
  readonly divergences: number
  readonly harness: number
}

/** A discharge: the input-domain assumption stays ASSUMED (with why), or it is `validated`. Not a claim level: the
 * register entry is ASSUMED either way (D-08: ASSUMED is what a property rests on); `validated` says the domain was
 * exercised, never that a property holds. */
export type InputDomainJudgement = { readonly after: "validated"; readonly reason: null } | { readonly after: "ASSUMED"; readonly reason: string }

/** The one rule of an input-domain discharge: `validated` only on a passing, fresh DRT run that drew the parameter
 * from the schema, checked at least one case's argument against it, found none outside its domain, and saw no
 * divergence or harness error of the declaration. Otherwise ASSUMED, with the first failing condition as the reason. */
export function judgeInputDomain(e: InputDomainEvidence | null): InputDomainJudgement {
  const assumed = (reason: string): InputDomainJudgement => ({ after: "ASSUMED", reason })
  if (e === null) return assumed("no DRT report to rest on")
  if (!e.fresh) return assumed(`stale: ${e.report} tested another TSIR of the declaration's module`)
  if (e.verdict !== "pass") return assumed(`the DRT run ${e.report} did not pass`)
  if (e.drawn === null) return assumed(`${e.report} records no input domain of this parameter`)
  if (e.drawn !== "schema") return assumed("the run drew it from its TSIR type: the schema is not exported or not an Effect schema")
  if (e.cases < 1) return assumed("no case was drawn from the schema")
  if (e.outside > 0) return assumed(`${e.outside} of ${e.cases} arguments are outside the schema's domain`)
  if (e.divergences > 0 || e.harness > 0) return assumed(`the declaration diverged or hit the harness in ${e.report}`)
  return { after: "validated", reason: null }
}

/** The evidence record of a document, or why it is not one (a forged or truncated `discharge.evidence`). */
function inputDomainEvidenceOf(v: unknown): InputDomainEvidence | null | string {
  if (v === null) return null
  if (!obj(v)) return "not an evidence record"
  const strs = ["report", "profile", "verdict"] as const
  const nums = ["seed", "cases", "outside", "divergences", "harness"] as const
  for (const k of strs) if (typeof v[k] !== "string") return `${k} is not a string`
  for (const k of nums) if (typeof v[k] !== "number" || !Number.isFinite(v[k])) return `${k} is not a number`
  if (typeof v.fresh !== "boolean") return "fresh is not a boolean"
  if (v.drawn !== null && v.drawn !== "schema" && v.drawn !== "type") return "drawn is not schema, type or null"
  return v as unknown as InputDomainEvidence
}

/** The input-domain entries of a register, re-judged (T-P5-12): an `input-domain` entry carries a `discharge`
 * (`before` ASSUMED, `after`, `reason`, `evidence`) whose `after` and `reason` are the judgement of its evidence;
 * no other entry carries one. Each string is a located violation. */
function dischargeViolations(assumptions: readonly unknown[]): string[] {
  const out: string[] = []
  assumptions.forEach((a, i) => {
    if (!obj(a)) return
    const at = `assumptions[${i}]`
    if (a.kind !== INPUT_DOMAIN_KIND) {
      if (a.discharge !== undefined) out.push(`${at}: a ${String(a.kind)} entry carries a discharge (only ${INPUT_DOMAIN_KIND} entries are discharged)`)
      return
    }
    const d = a.discharge
    if (!obj(d)) return void out.push(`${at}: an ${INPUT_DOMAIN_KIND} entry without a discharge`)
    if (d.before !== "ASSUMED") out.push(`${at}.discharge.before: ${JSON.stringify(d.before)}, not ASSUMED`)
    const evidence = inputDomainEvidenceOf(d.evidence)
    if (typeof evidence === "string") return void out.push(`${at}.discharge.evidence: ${evidence}`)
    const judged = judgeInputDomain(evidence)
    if (d.after !== judged.after || d.reason !== judged.reason) {
      out.push(`${at}.discharge: recorded ${JSON.stringify(d.after)} (${JSON.stringify(d.reason)}), re-judged ${judged.after} (${JSON.stringify(judged.reason)})`)
    }
  })
  return out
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
    pushAll(stack, deps.get(id) ?? [])
  }
  return []
}

/** T-P6-411: a theorem about a function that was never compared with Node keeps its level, since it holds of the Lean model,
 * and gains this boundary: nothing checked that the model answers as the TypeScript does. It does not fail a verdict. */
export const NOT_COMPARED_BOUNDARY = "not-compared"

/** T-P6-429: the model may stop in a declaration that the theorem reaches. */
export const MODEL_FAULT_BOUNDARY = "model-fault"
/** T-P6-593: with `model-fault`, a statement that can be true of the model because it stopped, and false of Node (`run (f x) ≠ some (.ok 1)`). */
export const STOP_UNSEEN_BOUNDARY = "stop-unseen"

/** T-P6-680: the statement compares values that can hold a zero, and the model has one zero for 0 and -0. It does not fail a verdict. */
export const ZEROS_BOUNDARY = "zeros"

/** Each has its words on the screen (theorem-words.ts). */
export type TheoremBoundary = typeof MODEL_FAULT_BOUNDARY | typeof STOP_UNSEEN_BOUNDARY | typeof FIDELITY_REFUTED_BOUNDARY | typeof NOT_COMPARED_BOUNDARY | typeof ZEROS_BOUNDARY

/** The declarations of `functions` that no comparison with Node reached: not compared themselves, and called by no compared one.
 * `deps`: what each declaration calls. A comparison that ran a declaration of a module that changed since (`isStale`), itself or
 * something it calls, was of another program: it counts for nothing. */
export function notComparedDeclarations(functions: Iterable<string>, compared: Iterable<string>, deps: ReadonlyMap<string, readonly string[]>, isStale: (id: string) => boolean): ReadonlySet<string> {
  const reached = comparedThrough(compared, deps, isStale)
  return new Set([...functions].filter((id) => !reached.has(id)))
}

/** Every declaration that a comparison with Node reached, with the compared one through which it did: itself, where it was compared. */
export function comparedThrough(compared: Iterable<string>, deps: ReadonlyMap<string, readonly string[]>, isStale: (id: string) => boolean): ReadonlyMap<string, string> {
  const callers = new Map<string, string[]>()
  for (const [id, uses] of deps) for (const used of uses) callers.set(used, [...(callers.get(used) ?? []), id])
  const old = closure([...deps.keys(), ...callers.keys()].filter(isStale), callers)
  const direct = [...compared].filter((id) => !isStale(id) && !old.has(id)).sort(byString)
  const through = new Map(direct.map((id) => [id, id]))
  for (const id of direct) {
    const stack = [...(deps.get(id) ?? [])]
    while (stack.length > 0) {
      const next = stack.pop()!
      if (through.has(next)) continue
      through.set(next, id)
      pushAll(stack, deps.get(next) ?? [])
    }
  }
  return through
}

/** What `from` reaches along `edges`, itself included. */
function closure(from: readonly string[], edges: ReadonlyMap<string, readonly string[]>): ReadonlySet<string> {
  const reached = new Set<string>()
  const stack = [...from]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (reached.has(id)) continue
    reached.add(id)
    pushAll(stack, edges.get(id) ?? [])
  }
  return reached
}

/** The declarations whose comparison agreed. One that Node refuted, or that was not judged, says nothing of what it calls (T-P6-607). */
export const testedDeclarations = (fidelity: ReadonlyMap<string, Judgement>): string[] => [...fidelity].filter(([, j]) => j.level === "TESTED").map(([id]) => id)

/** {@link notComparedDeclarations} from the fidelity of each. A refuted one was compared: it has the boundary {@link FIDELITY_REFUTED_BOUNDARY}. */
const notComparedByFidelity = (fidelity: ReadonlyMap<string, Judgement>, deps: ReadonlyMap<string, readonly string[]>, isStale: (id: string) => boolean): ReadonlySet<string> =>
  new Set([...notComparedDeclarations(fidelity.keys(), testedDeclarations(fidelity), deps, isStale)].filter((id) => fidelity.get(id)?.level !== "REFUTED"))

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
    "a Lean theorem that exists in the built proof library, replayed through the kernel with everything it depends on outside the Lean toolchain, axioms within {propext, Classical.choice, Quot.sound}, in a run in which every step passed or failed only for other names, which the reason beside it then gives; it holds under the assumptions and hypotheses listed with it",
  CONDITIONAL:
    "a theorem that is checked as a PROVEN one is, in a run where the build code of the proof library was trusted (`--trust-proof-build`): that code could change what the check reads, so it holds if the code is honest (`a:proof-build` of the assumption register); never PROVEN",
  UNPROVEN: "a theorem whose axioms include anything else (e.g. sorryAx), or that the kernel replay did not check, or about which a step that failed or did not run says that nothing is established; never a claim",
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

/** One smt-analyze/4 row (T-RUN-03 produces the format; T-CLAIM-03 the judgement). */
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

/**
 * The seeded-bug bench of `ts-lean analyze --bench` (T-CLAIM-09, C08.11): the one place that names its functions.
 * Every bench function lives in the synthetic module `BENCH_MODULE`, so its declaration id is `v:bench.ts#<fn>`,
 * and each seeded bug is the one function that carries it. `benchSet` (analyze.ts) builds the TSIR of exactly these
 * functions and `claimInvariants` checks a report's bench entries against them, so a report cannot name a function
 * the bench does not have, repeat one, or put one in another module. The bench is not a part of the verified program
 * (it has no verify row and no TSIR hash), which is why the combined report does not carry it (013 section 7).
 */
export const BENCH_MODULE = "bench.ts"
export const BENCH_CATALOGUE: readonly { readonly bug: string; readonly fn: string }[] = [
  { bug: "wrong-arithmetic-op", fn: "wrongOp" },
  { bug: "emod-vs-tmod", fn: "emodBug" },
  { bug: "off-by-one-bound", fn: "offByOne" },
  { bug: "dropped-negation", fn: "droppedNeg" },
]

/** One `bench.entries[i]` of an smt-analyze/4 report: the seeded bug, the function that carries it, and the judgement
 * of that function's queries (the same fields as a function row, plus `bug`). */
export interface BenchEntryView extends AnalyzeRowView {
  readonly bug: string
}

export interface AnalyzeReportView extends ModuleHashes {
  readonly reportVersion: "smt-analyze/4"
  readonly summary: { readonly functions: number; readonly refuted: number; readonly unconfirmed: number; readonly bounded: number; readonly unknown: number }
  readonly functions: readonly AnalyzeRowView[]
  /** Present when the run had `--bench`. */
  readonly bench?: { readonly set: string; readonly entries: readonly BenchEntryView[]; readonly confirmedCount: number }
}

/** {@link DRT_REPORT_FORMAT} (T-CLAIM-04 produces it): raw evidence, no level words. */
export interface DrtReportView extends ModuleHashes {
  readonly format: typeof DRT_REPORT_FORMAT
  readonly profile: string
  readonly seed: number
}

/* ---------------- claimInvariants ---------------- */

const obj = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)

/** The deepest nesting any evidence or claims document legitimately has is a dozen levels; a value nested deeper
 * (valid JSON, a few thousand levels) overflows every recursive walk and print, and makes the ones that catch the
 * overflow quadratic, so a document with one is refused as a located violation before anything walks it. */
export const MAX_DOCUMENT_DEPTH = 256

/** The path of the first value nested deeper than MAX_DOCUMENT_DEPTH levels, or undefined (iterative: total on any
 * JSON value, however deep). */
export function excessiveDepth(doc: unknown): { readonly path: string } | undefined {
  type Node = { readonly v: unknown; readonly depth: number; readonly parent: Node | undefined; readonly key: string | number }
  const stack: Node[] = [{ v: doc, depth: 0, parent: undefined, key: "" }]
  for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
    if (typeof n.v !== "object" || n.v === null) continue
    if (n.depth > MAX_DOCUMENT_DEPTH) {
      const parts: (string | number)[] = []
      for (let at: Node | undefined = n; at !== undefined && at.parent !== undefined; at = at.parent) parts.unshift(at.key)
      // the path to the first value past the limit, cut to its first levels (the rest is the nesting itself)
      return { path: parts.slice(0, 12).join(".") }
    }
    const entries: [string | number, unknown][] = Array.isArray(n.v) ? n.v.map((x, i) => [i, x]) : Object.entries(n.v)
    for (const [key, v] of entries) stack.push({ v, depth: n.depth + 1, parent: n, key })
  }
  return undefined
}

/** No evidence document has an array this long (the corpus: 327 declarations, 47 modules); `ts-lean report` refuses an
 * input with a longer one as a located exit 2 instead of combining 100,000s of rows into a report that violates its
 * own invariants. `claimInvariants` itself has no cap: it is total on any width (its loops never spread an array into
 * a call), so the gate and the fuzz still judge a wide document. */
export const MAX_DOCUMENT_ARRAY = 50_000

/** The path and length of the first array longer than MAX_DOCUMENT_ARRAY elements, or undefined (iterative; run it
 * only on a value already known to be within MAX_DOCUMENT_DEPTH). */
export function oversizedArray(doc: unknown): { readonly path: string; readonly length: number } | undefined {
  type Node = { readonly v: unknown; readonly parent: Node | undefined; readonly key: string | number }
  const stack: Node[] = [{ v: doc, parent: undefined, key: "" }]
  for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
    if (typeof n.v !== "object" || n.v === null) continue
    if (Array.isArray(n.v) && n.v.length > MAX_DOCUMENT_ARRAY) {
      const parts: (string | number)[] = []
      for (let at: Node | undefined = n; at !== undefined && at.parent !== undefined; at = at.parent) parts.unshift(at.key)
      return { path: parts.join("."), length: n.v.length }
    }
    if (Array.isArray(n.v)) for (let i = 0; i < n.v.length; i++) stack.push({ v: n.v[i], parent: n, key: i })
    else for (const key of Object.keys(n.v)) stack.push({ v: (n.v as Record<string, unknown>)[key], parent: n, key })
  }
  return undefined
}

/** The refusal of a document whose format is not one the claims know; a DRT report of another format names the
 * command that regenerates it (C08.9). */
export function unsupportedDocument(named: unknown): string {
  const text = typeof named === "string" ? named : "no format or reportVersion"
  return `unsupported document: ${text}${typeof named === "string" && /^tsl-drt-report\//.test(named) ? " (regenerate the report: ts-lean drt --profile pr --out <dir>)" : ""}`
}

/** The longest `recorded` text: a message names a value, it does not reprint it (a 1e6-key object in a document
 * must not cost seconds to name, nor fill the output). */
export const MAX_RECORDED_CHARS = 200
const TRUNCATION_MARK = "...[truncated]"

/** Append to a bounded buffer: past the bound the print stops (the sentinel is caught by `recorded`). */
class RecordedStop extends Error {}

/** Whether a value cut off by the print bound is nested deeper than MAX_DOCUMENT_DEPTH (the cut can hide it: 200
 * opening brackets fill the bound at depth 200). Bounded: at most RECORDED_PROBE_NODES nodes are visited. */
const RECORDED_PROBE_NODES = 20_000
function nestedPastLimit(v: unknown): boolean {
  const stack: [unknown, number][] = [[v, 0]]
  for (let seen = 0, n = stack.pop(); n !== undefined && seen < RECORDED_PROBE_NODES; n = stack.pop(), seen++) {
    const [x, depth] = n
    if (typeof x !== "object" || x === null) continue
    if (depth > MAX_DOCUMENT_DEPTH) return true
    if (Array.isArray(x)) for (let i = 0; i < x.length && i < 64; i++) stack.push([x[i], depth + 1])
    else {
      let k = 0
      for (const key in x) {
        if (k++ >= 64) break
        if (Object.hasOwn(x, key)) stack.push([(x as Record<string, unknown>)[key], depth + 1])
      }
    }
  }
  return false
}

/** A recorded value as a message prints it: `JSON.stringify` prints NaN and the infinities as `null`, which a
 * recorded `null` is not (C08.8), so non-finite numbers are named. The text is JSON, cut after MAX_RECORDED_CHARS
 * characters with a truncation marker; the walk stops at the cut (its cost is bounded by the bound, not by the size
 * of the value), and a value nested deeper than MAX_DOCUMENT_DEPTH on the way is named as too deep. */
export function recorded(v: unknown): string {
  if (typeof v === "number" && !Number.isFinite(v)) return String(v)
  let buf = ""
  const put = (t: string): void => {
    buf += t
    if (buf.length > MAX_RECORDED_CHARS) throw new RecordedStop()
  }
  const walk = (x: unknown, depth: number): void => {
    if (depth > MAX_DOCUMENT_DEPTH) throw new TypeError("deep")
    if (x === null) return put("null")
    switch (typeof x) {
      case "string":
        return put(JSON.stringify(x.length > MAX_RECORDED_CHARS + 2 ? x.slice(0, MAX_RECORDED_CHARS + 2) : x))
      case "number":
        return put(Number.isFinite(x) ? JSON.stringify(x) : "null")
      case "boolean":
        return put(x ? "true" : "false")
      case "bigint":
        throw new TypeError("unserializable")
      case "object": {
        if (Array.isArray(x)) {
          put("[")
          for (let i = 0; i < x.length; i++) {
            if (i > 0) put(",")
            const e: unknown = x[i]
            if (e === undefined || typeof e === "function" || typeof e === "symbol") put("null")
            else walk(e, depth + 1)
          }
          return put("]")
        }
        put("{")
        let first = true
        for (const k in x) {
          if (!Object.hasOwn(x, k)) continue
          const e: unknown = (x as Record<string, unknown>)[k]
          if (e === undefined || typeof e === "function" || typeof e === "symbol") continue
          if (!first) put(",")
          first = false
          put(JSON.stringify(k.length > MAX_RECORDED_CHARS + 2 ? k.slice(0, MAX_RECORDED_CHARS + 2) : k))
          put(":")
          walk(e, depth + 1)
        }
        return put("}")
      }
      default:
        throw new TypeError("unserializable")
    }
  }
  try {
    if (v === undefined) return "undefined"
    walk(v, 0)
    return buf
  } catch (e) {
    if (e instanceof RecordedStop) return (nestedPastLimit(v) ? "<a value nested too deeply to print>" : buf.slice(0, MAX_RECORDED_CHARS) + TRUNCATION_MARK)
    if (e instanceof TypeError && e.message === "deep") return "<a value nested too deeply to print>"
    // a value JSON cannot serialize (a BigInt): named, never thrown (the gate's contract is a located violation,
    // never an exception)
    return "<a value that is not serializable>"
  }
}

/** Push every element of `items` onto `target`. Never `target.push(...items)`: a call spread of an untrusted array
 * puts every element on the stack, and an array of ~120k elements (a 1.5 MB document) throws RangeError. */
export function pushAll<T>(target: T[], items: readonly T[]): void {
  for (let i = 0; i < items.length; i++) target.push(items[i]!)
}

/** The least of a list of numbers (`Math.min(...xs)` overflows the stack on a long list); Infinity when empty. */
export function minOf(xs: readonly number[]): number {
  let m = Infinity
  for (let i = 0; i < xs.length; i++) if (xs[i]! < m) m = xs[i]!
  return m
}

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

/** What a recorded theorem says of its build: the assumption is among those that it rests on. */
/** What a recorded theorem says of the annotations that were not read, and of the names that nobody knows. */
const unreadOf = (record: Readonly<Record<string, unknown>>): Pick<TheoremEvidence, "unread" | "unknown"> =>
  ({ ...(isStrArr(record.unread) ? { unread: record.unread } : {}), ...(isStrArr(record.unknown) ? { unknown: record.unknown } : {}) })

const trustedBuild = (assumptions: unknown): { readonly buildTrusted?: true } => (Array.isArray(assumptions) && assumptions.includes(PROOF_BUILD_ASSUMPTION) ? { buildTrusted: true } : {})

/** The re-judged level of a recorded top-level theorem, or undefined when its evidence is malformed (a shape problem reported elsewhere). */
function rejudge(t: unknown, steps: NotPassed): "PROVEN" | "CONDITIONAL" | "UNPROVEN" | undefined {
  if (!obj(t) || !Array.isArray(t.axioms) || !t.axioms.every((a) => typeof a === "string") || typeof t.kernelChecked !== "boolean") return undefined
  return judgeTheorem({ name: String(t.name), kernelChecked: t.kernelChecked, axioms: t.axioms as string[], ...trustedBuild(t.assumptions), ...unreadOf(t) }, steps).level
}

/**
 * The per-declaration theorem statuses and the summary counts of a
 * tsl-report/1 (C08.1): every one is re-judged from the top-level theorem
 * evidence, by the rule the report builder uses to derive it.
 */
function declarationViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = []
  const theorems = Array.isArray(doc.theorems) ? doc.theorems : []
  const steps = notPassed(arr(doc.steps))
  const levelOf = (t: unknown): ReturnType<typeof rejudge> => rejudge(t, steps)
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
      const level = levelOf(hit.t)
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
    proven: count(theorems, (t) => levelOf(t) === "PROVEN"),
    ...(theorems.some((t) => levelOf(t) === "CONDITIONAL") ? { conditional: count(theorems, (t) => levelOf(t) === "CONDITIONAL") } : {}),
    unproven: count(theorems, (t) => levelOf(t) !== "PROVEN" && levelOf(t) !== "CONDITIONAL"),
    theoremsAboutNoDeclaration: count(theorems, (t) => obj(t) && Array.isArray(t.about) && t.about.length === 0),
    theoremsWithExternalHypotheses: count(theorems, (t) => obj(t) && Array.isArray(t.hypotheses) && t.hypotheses.some((h) => obj(h) && h.kind === "external")),
  }
  for (const [k, n] of Object.entries(rejudged)) {
    if (doc.summary[k] !== n) out.push(`summary.${k}: recorded ${recorded(doc.summary[k])}, re-judged ${n}`)
  }
  return out
}

/** What the rows of a document say together about the build (T-P6-317). A module is built whole or not at all, so one
 * module never has a row that is `not-built` beside one that is in the environment; and theorems are read only after
 * a passing build, so a failed one has none, whichever modules it built. */
function moduleBuildViolations(rows: readonly unknown[], buildStep: unknown): string[] {
  const out: string[] = []
  const notBuilt = new Map<string, number>()
  rows.forEach((r, i) => {
    if (obj(r) && r.build === "not-built" && typeof r.module === "string" && !notBuilt.has(r.module)) notBuilt.set(r.module, i)
  })
  rows.forEach((r, i) => {
    if (!obj(r)) return
    const at = typeof r.module === "string" ? notBuilt.get(r.module) : undefined
    if (at !== undefined && (r.build === "built" || r.build === "missing")) out.push(`declarations[${i}].build: ${recorded(r.build)} but declarations[${at}] of the same module is not-built`)
    if (buildStep !== undefined && buildStep !== "pass" && Array.isArray(r.theorems) && r.theorems.length > 0) out.push(`declarations[${i}].theorems: theorems of a built environment but the recorded verify step build is ${String(buildStep)}`)
  })
  return out
}

/** A build failure located in the generated Lean text of a declaration is in that declaration's module, which was then
 * not built: no declaration of the module may be recorded as `built` (T-P6-317). A failure in a proof file names
 * declarations too, of modules that may well be built: its file is not theirs. */
function locatedBuildViolations(rows: readonly unknown[], failures: readonly unknown[]): string[] {
  const rowOf = new Map(rows.flatMap((r) => (obj(r) && typeof r.id === "string" ? [[r.id, r] as const] : [])))
  const failed = new Map<unknown, string>()
  for (const f of failures) {
    if (!obj(f) || !obj(f.lean) || typeof f.lean.file !== "string") continue
    const file = f.lean.file
    for (const t of arr(f.ts)) {
      const row = obj(t) && typeof t.decl === "string" ? rowOf.get(t.decl) : undefined
      const lean = row !== undefined && obj(row.translation) ? row.translation.lean : undefined
      if (row === undefined || typeof lean !== "string") continue
      const path = `/${file.replace(/\.lean$/, "")}`
      const parts = lean.split(".")
      if (parts.some((_, n) => n > 0 && path.endsWith(`/${parts.slice(0, n).join("/")}`))) failed.set(row.module, file)
    }
  }
  return rows.flatMap((r, i) => (obj(r) && r.build === "built" && failed.has(r.module) ? [`declarations[${i}].build: "built" but the build failed in its module (${failed.get(r.module)!})`] : []))
}

function verifyViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = []
  const project = obj(doc.project) ? doc.project : undefined
  if (project === undefined) out.push("project: missing")
  else {
    pushAll(out, modulesViolations("project.modules", project.modules, doc.verdict === "pass"))
    const levels = obj(project.claimLevels) ? project.claimLevels : {}
    const sameKeys = Object.keys(levels).sort().join("\u0000") === Object.keys(CLAIM_LEVEL_DEFINITIONS).sort().join("\u0000")
    if (!sameKeys || Object.entries(CLAIM_LEVEL_DEFINITIONS).some(([k, v]) => levels[k] !== v)) out.push("project.claimLevels: not CLAIM_LEVEL_DEFINITIONS")
  }
  if (!Array.isArray(doc.theorems)) out.push("theorems: missing or not an array")
  else {
    const steps = notPassed(arr(doc.steps))
    doc.theorems.forEach((t, i) => {
      const at = `theorems[${i}]`
      if (!obj(t)) return void out.push(`${at}: not an object`)
      const axioms = Array.isArray(t.axioms) && t.axioms.every((a) => typeof a === "string") ? (t.axioms as string[]) : undefined
      if (axioms === undefined) return void out.push(`${at}.axioms: not a string array`)
      if (typeof t.kernelChecked !== "boolean") return void out.push(`${at}.kernelChecked: not a boolean`)
      const judged = judgeTheorem({ name: String(t.name), kernelChecked: t.kernelChecked, axioms, ...trustedBuild(t.assumptions), ...unreadOf(t) }, steps)
      if (t.status !== judged.level) {
        out.push(
          judged.level !== "PROVEN"
            ? `${at}: ${JSON.stringify(t.status)} but ${judged.reason} (re-judged ${judged.level})`
            : `${at}: ${JSON.stringify(t.status)} but the evidence is PROVEN`,
        )
      }
      if (t.status === judged.level && t.reason !== judged.reason) out.push(`${at}.reason: ${recorded(t.reason)} but the evidence says: ${judged.reason ?? "none"}`)
      if (!Array.isArray(t.boundaries) || !t.boundaries.every((b) => typeof b === "string")) out.push(`${at}.boundaries: not a string array`)
    })
  }
  pushAll(out, declarationViolations(doc))
  const buildStep = arr(doc.steps).filter(obj).find((s) => s.step === "build")
  pushAll(out, moduleBuildViolations(arr(doc.declarations), buildStep?.status))
  pushAll(out, locatedBuildViolations(arr(doc.declarations), arr(buildStep?.failures)))
  if (!Array.isArray(doc.assumptions)) out.push("assumptions: missing or not an array")
  else {
    doc.assumptions.forEach((a, i) => {
      if (!obj(a) || a.level !== judgeAssumption({ id: String(obj(a) ? a.id : ""), kind: String(obj(a) ? a.kind : "") }).level) out.push(`assumptions[${i}]: level is not ASSUMED`)
    })
    pushAll(out, dischargeViolations(doc.assumptions))
    if (doc.assumptions.some((a) => obj(a) && a.id === PROOF_BUILD_ASSUMPTION)) {
      arr(doc.theorems).forEach((t, i) => {
        if (obj(t) && !arr(t.assumptions).includes(PROOF_BUILD_ASSUMPTION)) out.push(`theorems[${i}].assumptions: missing ${PROOF_BUILD_ASSUMPTION}, on which every theorem of this run rests`)
      })
    }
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

/** What is wrong with a recorded Lean side, or `undefined` for a well-formed `LeanReplay` (`packages/smt/src/replay-target.ts`). */
export function leanReplayProblem(lean: unknown): string | undefined {
  if (!obj(lean) || typeof lean.k !== "string") return "lean is not a {k} record"
  switch (lean.k) {
    case "agree":
      return undefined
    case "diverge":
      return typeof lean.kind === "string" && typeof lean.ts === "string" && typeof lean.lean === "string" ? undefined : "lean is diverge without kind, ts and lean"
    case "outside":
      return typeof lean.reason === "string" ? undefined : "lean is outside without a reason"
    case "harness":
      return typeof lean.detail === "string" ? undefined : "lean is harness without a detail"
    case "skipped":
      return typeof lean.reason === "string" && lean.reason !== "" ? undefined : "lean is skipped without a reason"
    default:
      return `lean.k ${recorded(lean.k)} is not agree, diverge, outside, harness or skipped`
  }
}

/** The Lean side of a counterexample row or bench entry (T-PS-26; spec 010 §7): every REFUTED and unconfirmed one
 * carries `lean`, the `LeanReplay` of the reported attempt (`--lean-replay off` records `skipped`), so a replay that
 * silently stopped asking the oracle is a violation. A shape check only: the Lean side never changes a level. */
function leanSideViolations(at: string, row: { readonly verdict?: unknown; readonly lean?: unknown }): string[] {
  if (row.verdict !== "REFUTED" && row.verdict !== "unconfirmed") return []
  if (row.lean === undefined) return [`${at}: ${row.verdict} without its Lean side (lean)`]
  const problem = leanReplayProblem(row.lean)
  return problem === undefined ? [] : [`${at}: ${problem}`]
}

/** The seeded-bug bench of an `--bench` report (T-CLAIM-09): each entry names its seeded `bug`, its `module` and its
 * `fn`, and is one function's judgement (a REFUTED one carries its replay record like a function row). The entries
 * are exactly the functions of BENCH_CATALOGUE, each once, in its module: a violation is located by index and by
 * the declaration id the entry names. `confirmedCount` is the entries REFUTED by `spec`. */
function benchViolations(bench: unknown): string[] {
  if (bench === undefined) return []
  if (!obj(bench) || !Array.isArray(bench.entries)) return ["bench.entries: missing or not an array"]
  const out: string[] = []
  let confirmed = 0
  const fnOfBug = new Map(BENCH_CATALOGUE.map((c) => [c.bug, c.fn]))
  const bugOfFn = new Map(BENCH_CATALOGUE.map((c) => [c.fn, c.bug]))
  const firstAt = new Map<string, number>()
  bench.entries.forEach((e, i) => {
    const at = `bench.entries[${i}]`
    if (!obj(e)) return void out.push(`${at}: not a {bug, module, fn, verdict} entry`)
    // each field is read once (a bounded pass over a wide entry list)
    const { bug, module, fn, verdict } = e
    if (typeof bug !== "string" || typeof module !== "string" || typeof fn !== "string" || typeof verdict !== "string") return void out.push(`${at}: not a {bug, module, fn, verdict} entry`)
    // the entry is located by the declaration it names (a name a forged document chose is printed bounded)
    const where = `${at} (${recorded(`v:${module}#${fn}`)})`
    if (module !== BENCH_MODULE) out.push(`${where}: module ${recorded(module)} is not the bench module ${BENCH_MODULE}`)
    if (!bugOfFn.has(fn)) out.push(`${where}: ${recorded(fn)} is not a bench function`)
    else if (!fnOfBug.has(bug)) out.push(`${where}: ${recorded(bug)} is not a seeded bug of the bench`)
    else if (fnOfBug.get(bug) !== fn) out.push(`${where}: the seeded bug ${recorded(bug)} is carried by ${recorded(fnOfBug.get(bug))}, not ${recorded(fn)}`)
    const key = `${module}\u0000${fn}`
    const seen = firstAt.get(key)
    if (seen !== undefined) out.push(`${where}: repeats bench.entries[${seen}]`)
    else firstAt.set(key, i)
    if (!["REFUTED", "unconfirmed", "BOUNDED", "unknown"].includes(verdict)) return void out.push(`${where}: verdict ${JSON.stringify(verdict)} is not REFUTED, unconfirmed, BOUNDED or unknown`)
    const { input, result, query, reason } = e
    const hasReplay = input !== undefined && result !== undefined
    if (verdict === "REFUTED") {
      if (!hasReplay) out.push(`${where}: REFUTED without the replay record (input and result)`)
      if (query === "spec") confirmed++
    }
    if (verdict === "unconfirmed" && typeof reason !== "string") out.push(`${where}: unconfirmed without a reason`)
    if (verdict === "BOUNDED" && (input !== undefined || result !== undefined)) out.push(`${where}: BOUNDED carries a replay record`)
    pushAll(out, replayStatusViolations(where, e))
    pushAll(out, leanSideViolations(where, e))
  })
  for (const c of BENCH_CATALOGUE) if (!firstAt.has(`${BENCH_MODULE}\u0000${c.fn}`)) out.push(`bench.entries: no entry for ${BENCH_MODULE}#${c.fn} (the bench runs every seeded function)`)
  if (bench.confirmedCount !== confirmed) out.push(`bench.confirmedCount: recorded ${recorded(bench.confirmedCount)}, re-judged ${confirmed}`)
  return out
}

/** 2^53 − 1: the bound of a safe integer, for the digits of a recorded `{int}`. */
const MAX_SAFE_INT = 2n ** 53n - 1n

/** Whether a recorded tsl-value/0 JSON value is a safe integer, as `Number.isSafeInteger` judges the decoded double
 * (the replay's own test, `packages/smt/src/reify.ts`): an `{int}` (canonical digits) within ±(2^53 − 1), or exactly
 * `{negZero: true}` (`Number.isSafeInteger(-0)` is true). `{frac}`, `"NaN"`, `"±Inf"`, an integral `{int}` past the
 * bound, a malformed `{negZero}` and every non-number are not. */
function isSafeIntegerValue(v: unknown): boolean {
  if (obj(v) && Object.keys(v).length === 1 && v.negZero === true) return true
  // 17 characters hold "-9007199254740991"; longer canonical digits are past the bound (and are never parsed)
  if (!obj(v) || Object.keys(v).length !== 1 || typeof v.int !== "string" || v.int.length > 17 || !/^-?(0|[1-9][0-9]*)$/.test(v.int)) return false
  const n = BigInt(v.int)
  return n <= MAX_SAFE_INT && n >= -MAX_SAFE_INT
}

/**
 * The confirmation an `smt-analyze/4` row's own replay facts decide, re-derived the way the replay decided it
 * (`packages/smt/src/reify.ts`, T-PS-25): a replay that threw on inputs the requires admit confirms (`replayStatus`
 * `thrown`); a returned `no-fail` replay confirms iff its recorded result (`result.actual`, tsl-value/0 JSON) is not
 * a safe integer, and a returned replay with no recorded result confirms nothing. `undefined` where no recorded fact
 * decides it: a `spec` query whose replay returned is confirmed against the function's ensures clauses, which the
 * document does not carry; a document from before T-RUN-03 records no `replayStatus`; and a replay that did not run
 * to an outcome (`outside`, `failed`, `timeout`) is `replayStatusViolations`' (it can only be `unconfirmed`).
 */
function factsConfirmation(row: { readonly query?: unknown; readonly replayStatus?: unknown; readonly result?: unknown }): boolean | undefined {
  switch (row.replayStatus) {
    case "thrown":
      return true
    case "ok":
      return row.query === "no-fail" ? obj(row.result) && "actual" in row.result && !isSafeIntegerValue(row.result.actual) : undefined
    default:
      return undefined
  }
}

/** The replay facts `factsConfirmation` decided from, for a violation message (a recorded value is printed bounded). */
function confirmationFacts(row: { readonly replayStatus?: unknown; readonly result?: unknown }): string {
  const result = obj(row.result) ? row.result : {}
  if (row.replayStatus === "thrown") return "the replay threw, replayStatus thrown"
  if (!("actual" in result)) return "a returned no-fail replay without a recorded result (result.actual)"
  return `a no-fail replay returned ${recorded(result.actual)}, ${isSafeIntegerValue(result.actual) ? "a safe integer" : "not a safe integer"}`
}

/**
 * The confirmation of an `smt-analyze/4` row's replayed counterexample: re-derived from the row's replay facts
 * (`factsConfirmation`) wherever they decide it, and otherwise its own verdict word, REFUTED. The word is read only
 * for a `spec` query whose replay returned (or a row with no `replayStatus`; a REFUTED row whose replay did not run
 * to an outcome is refused by `replayStatusViolations`), and that is a stated limit of
 * INV-EL-011 (T-PS-25, CCR-EL-286), not an oversight: that confirmation rests on the function's ensures clauses,
 * which the document does not carry, so no recorded fact can check the word, and a fact added for it (say, the
 * violated clause) would be one more producer label. The judges bind everything around it (the replay record a
 * REFUTED row needs, a `replayStatus` that ran, the `thrown` and `no-fail` re-derivations, the summary); such a
 * `spec` row relabelled unconfirmed -> REFUTED with its summary re-summed passes, and the defence is re-running the
 * analysis (check-step 90).
 */
const recordedConfirmation = (row: { readonly verdict?: unknown; readonly query?: unknown; readonly replayStatus?: unknown; readonly result?: unknown }): boolean =>
  factsConfirmation(row) ?? row.verdict === "REFUTED"

/** No value of a report is shorter than this and cut (EL-COMP-010 §7), so a cut result is never a safe integer. */
export const LEAST_VALUE_CHARS = 100

/**
 * The values of a row that a report has only the beginning of (EL-COMP-009 §5): each says how much it has, of how much, and the hash of the
 * whole. One that does not could pass for a whole value, or for another one that begins alike, and a cut result decides the confirmation of
 * a `no-fail` row, so it has to be one that no safe integer can have.
 */
function cutViolations(at: string, row: Readonly<Record<string, unknown>>): string[] {
  const values: (readonly [string, unknown])[] = []
  for (const part of ["input", "result"]) if (obj(row[part])) pushAll(values, Object.entries(row[part]).map(([name, v]) => [`${part}.${name}`, v] as const))
  if (Array.isArray(row.findings)) row.findings.forEach((f, i) => obj(f) && Array.isArray(f.args) && pushAll(values, f.args.map((v, j) => [`findings[${i}].args[${j}]`, v] as const)))
  return values.flatMap(([where, v]) => {
    if (!obj(v) || !("cut" in v)) return []
    const cut = v.cut
    const right = Object.keys(v).length === 1 && obj(cut) && typeof cut.begins === "string" && cut.written === cut.begins.length && Number.isSafeInteger(cut.of)
      && (cut.of as number) > Math.max(LEAST_VALUE_CHARS, cut.begins.length) && typeof cut.sha256 === "string" && /^[0-9a-f]{64}$/.test(cut.sha256)
    return right ? [] : [`${at}.${where}: a cut value that does not say how much of it stands here, of how much, and its sha256`]
  })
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
    pushAll(out, replayStatusViolations(at, row))
    pushAll(out, leanSideViolations(at, row))
    pushAll(out, cutViolations(at, row))
    switch (row.verdict) {
      case "REFUTED":
      case "unconfirmed": {
        if (row.verdict === "REFUTED" && !hasReplay) out.push(`${at}: REFUTED without the replay record (input and result)`)
        if (row.verdict === "unconfirmed" && typeof row.reason !== "string") out.push(`${at}: unconfirmed without a reason`)
        const decided = factsConfirmation(row)
        if (decided !== undefined && decided !== (row.verdict === "REFUTED")) {
          out.push(`${at}: ${row.verdict} but its replay facts re-derive ${decided ? "a confirmation" : "no confirmation"} (${confirmationFacts(row)})`)
        }
        const input = Array.isArray(row.input) ? row.input : row.input === undefined ? [] : [row.input]
        list.push({
          query,
          tier: "counterexample",
          replay: { confirmed: recordedConfirmation(row), ...(typeof row.reason === "string" ? { reason: row.reason } : {}), input, ts: row.result },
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
      if (doc.summary[k] !== n) out.push(`summary.${k}: recorded ${recorded(doc.summary[k])}, re-judged ${n}`)
    }
  }
  pushAll(out, benchViolations(doc.bench))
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

/* ---------------- tsl-claims/1: the combined per-property report (T-CLAIM-05) ---------------- */

/** One property of one declaration: the headline, the weaker evidence beside it, and the exact evidence judged. */
export interface PropertyClaim {
  readonly headline: Judgement
  readonly supporting: readonly Judgement[]
  readonly contradiction: boolean
  /** The exact evidence judged: spec = `QueryEvidence[][]` (one array per independent source), fidelity =
   * `{drt: FidelityEvidence, oracle: ReplayOutcome[]}`, theorem = `TheoremEvidence`. */
  readonly evidence: unknown
  /** Where the evidence came from, e.g. `smt:functions[3,4]`, `drt:functions[12]`, `verify:theorems[7]`. */
  readonly ref: string
}

export type TheoremClaim = PropertyClaim & {
  readonly name: string
  /** The declarations the theorem is about (verify's attribution, never matched by name). */
  readonly about: readonly string[]
  /** verify's `model-fault`, `fidelity-refuted` when the theorem reaches a declaration whose fidelity is REFUTED, and
   * `not-compared` when it is about a function that no comparison of this document's DRT report reached. */
  readonly boundaries: readonly string[]
  /** The register ids the theorem rests on. */
  readonly assumed: readonly string[]
}

export interface DeclarationClaims {
  readonly id: string
  readonly module: string
  /** verify's recorded row statuses; bound to verify's steps and the TSIR module hashes (C08.8). */
  readonly extraction: { readonly status: string; readonly codes: readonly string[] }
  readonly translation: { readonly status: string; readonly codes: readonly string[]; readonly lean: string | null }
  readonly build: string
  /** verify's `modelFault` (none | possible | not-determined): what a theorem's `model-fault` boundary is re-derived from. */
  readonly modelFault: string
  /** verify's `stops`: where the model may stop, and why (EL-COMP-013 §2.2). `modelFault` is `possible` iff there is one. */
  readonly stops: readonly ModelStop[] | null
  /** The declarations this one reaches (verify's `deps`): what `fidelity-refuted` follows. */
  readonly deps: readonly string[]
  readonly spec: PropertyClaim | null
  readonly fidelity: PropertyClaim | null
  readonly theorems: readonly TheoremClaim[]
  readonly assumed: readonly Extract<Claim, { level: "ASSUMED" }>[]
}

export interface ClaimsInputs {
  readonly verify: { readonly format: string; readonly sha256: string; readonly verdict: string }
  readonly smt: { readonly format: string; readonly sha256: string; readonly modules: readonly { readonly path: string; readonly tsirHash: string }[] }
  readonly drt: {
    readonly format: string
    readonly sha256: string
    readonly profile: string
    readonly seed: number
    readonly verdict: string
    readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]
  }
  readonly divergences: { readonly sha256: string } | null
}

export interface ClaimsDocument {
  readonly format: "tsl-claims/1"
  readonly inputs: ClaimsInputs
  /** The verified TSIR (verify's `project.modules`). */
  readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]
  /** verify's recorded step statuses: what each declaration row's statuses are bound to. */
  readonly steps: readonly { readonly step: string; readonly status: string }[]
  /** The assumption register (verify's): what ASSUMED entries name. */
  readonly register: readonly (RegisterEntry & {
    readonly modules: readonly string[]
    /** Of `c:callers`, where there are any: the constants that a wrong value could change (T-P6-560). A theorem that reaches one rests on the entry. */
    readonly constants?: readonly string[]
  })[]
  readonly claimLevels: typeof CLAIM_LEVEL_DEFINITIONS
  readonly declarations: readonly DeclarationClaims[]
  readonly summary: Readonly<Record<Judgement["level"], number>>
  readonly contradictions: readonly { readonly id: string; readonly property: string; readonly levels: readonly string[] }[]
  readonly stale: readonly { readonly source: "smt" | "drt"; readonly module: string; readonly reason: string }[]
  readonly findings: readonly { readonly id: string; readonly kind: "translation-divergence" | "harness"; readonly detail: string }[]
  readonly verdict: "pass" | "fail"
  readonly verdictReasons: readonly string[]
}

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const arr = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : [])
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === "string")
/** Canonical text of an untrusted value, or a marker when it is not serializable (never throws). */
const canon = (v: unknown): string => {
  try {
    return toCanonicalJson(v).replace(/\s+/g, " ").trim()
  } catch {
    return "<not serializable>"
  }
}
/** Canonical equality of untrusted values; a value that is not serializable equals nothing. */
const same = (a: unknown, b: unknown): boolean => {
  try {
    return toCanonicalJson(a) === toCanonicalJson(b)
  } catch {
    return false
  }
}

/** Every stale module of `evidence` against the verified program (the per-module form of `freshness`):
 * `reason` is the text without the source prefix. Sorted by module path. */
export function staleModules(expected: ModuleHashes, evidence: ModuleHashes): readonly { readonly module: string; readonly reason: string }[] {
  const have = new Map(evidence.modules.map((m) => [m.path, m.tsirHash]))
  const want = new Map(expected.modules.map((m) => [m.path, m.tsirHash]))
  const out: { module: string; reason: string }[] = []
  for (const [path, hash] of want) {
    const got = have.get(path)
    if (got === undefined) out.push({ module: path, reason: `no evidence for module ${path}` })
    else if (got !== hash) out.push({ module: path, reason: `module ${path} changed since the evidence was produced (${got} is not ${hash})` })
  }
  for (const path of have.keys()) if (!want.has(path)) out.push({ module: path, reason: `evidence about module ${path}, which is not in the verified program` })
  return out.sort((a, b) => byString(a.module, b.module))
}

/** The spec property: every independent source is judged by `judgeSpec` (the weakest rule inside one source) and
 * the sources are headlined by the strongest sound level (a REFUTED beside a BOUNDED is a contradiction). */
export function judgeSpecProperty(sources: readonly (readonly QueryEvidence[])[]): { readonly headline: Judgement; readonly supporting: readonly Judgement[]; readonly contradiction: boolean } {
  return headline(sources.map((s) => judgeSpec(s)))
}

const staleJudgement = (source: string, reason: string): NoClaim => ({ level: "stale", reason: `${source}: ${reason}` })

/** Fidelity of one declaration: DRT evidence plus the oracle replays of its smt rows. */
export function judgeFidelityProperty(e: { readonly drt: FidelityEvidence; readonly oracle: readonly ReplayOutcome[] }): { readonly headline: Judgement; readonly supporting: readonly Judgement[]; readonly contradiction: boolean } {
  return headline([judgeFidelity(e.drt, e.oracle)])
}

/** The per-declaration statuses bound to the recorded verify steps and the TSIR module hashes (C08.8): every
 * message is located at `at`. */
export function rowStatusViolations(
  at: string,
  row: { readonly module: string; readonly extraction: unknown; readonly translation: unknown; readonly build: unknown },
  steps: ReadonlyMap<string, string>,
  moduleHashes: ReadonlySet<string>,
): string[] {
  const out: string[] = []
  const ex = obj(row.extraction) ? row.extraction : {}
  const tr = obj(row.translation) ? row.translation : {}
  const exStatus = ex.status
  const trStatus = tr.status
  const build = row.build
  const exCodes = arr(ex.codes)
  const trCodes = arr(tr.codes)
  if (exStatus !== "extracted" && exStatus !== "refused") out.push(`${at}.extraction.status: ${recorded(exStatus)} is not extracted or refused`)
  if (!["translated", "refused", "not-reached", "missing"].includes(String(trStatus))) out.push(`${at}.translation.status: ${recorded(trStatus)} is not translated, refused, not-reached or missing`)
  if (!["built", "missing", "not-built", "not-reached", "not-determined"].includes(String(build))) out.push(`${at}.build: ${recorded(build)} is not built, missing, not-built, not-reached or not-determined`)
  if (out.length > 0) return out
  const stepStatus = (name: string): string => steps.get(name) ?? "absent"
  const needStep = (what: string, name: string): void => {
    if (stepStatus(name) !== "pass") out.push(`${at}: ${what} but the recorded verify step ${name} is ${stepStatus(name)}`)
  }
  if (exStatus === "extracted") {
    if (!moduleHashes.has(row.module)) out.push(`${at}: extracted but module ${row.module} has no modules[] hash entry`)
    needStep("extracted", "extract")
    if (exCodes.length > 0) out.push(`${at}.extraction: extracted with refusal codes`)
    if (trStatus === "not-reached") out.push(`${at}.translation.status: not-reached for an extracted declaration`)
  } else {
    if (exCodes.length === 0) out.push(`${at}.extraction: refused without a refusal code`)
    if (trStatus !== "not-reached") out.push(`${at}.translation.status: ${recorded(trStatus)} for a declaration the front end refused (must be not-reached)`)
    if (build !== "not-reached") out.push(`${at}.build: ${recorded(build)} for a declaration the front end refused (must be not-reached)`)
  }
  if (trStatus === "translated") {
    if (!moduleHashes.has(row.module)) out.push(`${at}: translated but module ${row.module} has no modules[] hash entry`)
    needStep("translated", "translate")
    if (typeof tr.lean !== "string" || tr.lean === "") out.push(`${at}.translation: translated without a Lean name`)
    if (trCodes.length > 0) out.push(`${at}.translation: translated with refusal codes`)
    if (build === "not-reached") out.push(`${at}.build: not-reached for a translated declaration`)
  } else {
    if (tr.lean !== null && tr.lean !== undefined) out.push(`${at}.translation: ${recorded(trStatus)} with a Lean name`)
    if (build !== "not-reached") out.push(`${at}.build: ${recorded(build)} for a declaration that was not translated (must be not-reached)`)
    if (trStatus === "refused" && trCodes.length === 0) out.push(`${at}.translation: refused without a refusal code`)
    if (trStatus !== "refused" && trCodes.length > 0) out.push(`${at}.translation: ${recorded(trStatus)} with refusal codes`)
  }
  if (build === "built" || build === "missing") {
    if (!moduleHashes.has(row.module)) out.push(`${at}: ${build} but module ${row.module} has no modules[] hash entry`)
    // A failed build still says which modules it built (T-P6-317); one that did not run says nothing.
    if (stepStatus("build") !== "fail") needStep(`build ${build}`, "build")
  }
  if (build === "not-built" && stepStatus("build") !== "fail") out.push(`${at}.build: not-built but the recorded verify step build is ${stepStatus("build")}`)
  if (build === "not-determined" && stepStatus("build") === "pass") out.push(`${at}.build: not-determined but the recorded verify step build is pass`)
  return out
}

interface RowFields {
  readonly module: string
  readonly fn: string
  readonly verdict: string
  readonly query?: unknown
  readonly depth?: unknown
  readonly reason?: unknown
  readonly input?: unknown
  readonly result?: unknown
  readonly replayStatus?: unknown
  readonly lean?: unknown
  readonly findings?: unknown
}

const asRow = (v: unknown): RowFields | undefined =>
  obj(v) && typeof v.module === "string" && typeof v.fn === "string" && typeof v.verdict === "string" ? (v as unknown as RowFields) : undefined

function rowEvidence(row: RowFields): QueryEvidence | undefined {
  const query = row.query === "no-fail" ? "no-fail" : "spec"
  switch (row.verdict) {
    case "REFUTED":
    case "unconfirmed":
      return {
        query,
        tier: "counterexample",
        replay: {
          confirmed: recordedConfirmation(row),
          ...(typeof row.reason === "string" ? { reason: row.reason } : {}),
          input: Array.isArray(row.input) ? row.input : row.input === undefined ? [] : [row.input],
          ts: row.result,
          ...(typeof row.replayStatus === "string" ? { status: row.replayStatus } : {}),
          ...(obj(row.lean) ? { lean: row.lean as unknown as NonNullable<ReplayOutcome["lean"]> } : {}),
        },
      }
    case "BOUNDED":
      return { query, tier: "bounded", depth: typeof row.depth === "number" ? row.depth : 0 }
    case "unknown":
      return { query, tier: "unknown", reason: typeof row.reason === "string" ? row.reason : "" }
    default:
      return undefined
  }
}

const oracleReplay = (row: RowFields): ReplayOutcome | undefined =>
  obj(row.lean) && typeof row.lean.k === "string"
    ? { confirmed: recordedConfirmation(row), input: Array.isArray(row.input) ? row.input : row.input === undefined ? [] : [row.input], ts: row.result, lean: row.lean as unknown as NonNullable<ReplayOutcome["lean"]> }
    : undefined

/**
 * The combined per-property report. Pure: no I/O, no clock. Verdict is pass iff verify's and drt's own verdicts
 * pass, no input document violates `claimInvariants`, no evidence is stale, no property contradicts itself, no
 * headline is REFUTED, no theorem carries `fidelity-refuted`, no replay finding exists and every declaration row's
 * statuses agree with verify's recorded steps and the TSIR module hashes.
 * The inputs are read defensively: a malformed document yields a located reason, never a throw.
 */
export function combineClaims(
  verify: VerifyReportView,
  smt: AnalyzeReportView,
  drt: DrtReportView & { readonly functions: readonly unknown[] },
  divergences: unknown | null,
  inputs: ClaimsInputs,
): ClaimsDocument {
  const reasons: string[] = []
  for (const [name, doc] of [["verify", verify], ["smt", smt], ["drt", drt]] as const) {
    for (const v of claimInvariants(doc)) reasons.push(`${name} input: ${v}`)
  }
  if (verify.verdict !== "pass") reasons.push("the verify report's own verdict is not pass")
  const drtVerdict = (drt as unknown as { verdict?: unknown }).verdict
  if (drtVerdict !== "pass") reasons.push("the drt report's own verdict is not pass")
  const vdoc = verify as unknown as Readonly<Record<string, unknown>>
  const ddoc = drt as unknown as Readonly<Record<string, unknown>>
  const project = obj(vdoc.project) ? vdoc.project : {}
  const modules = arr(project.modules).filter(obj).map((m) => ({ path: String(m.path), tsirHash: String(m.tsirHash) }))
  const moduleSet = new Set(modules.map((m) => m.path))
  const steps = arr(vdoc.steps).filter(obj).map((s) => ({ step: String(s.step), status: String(s.status), ...(obj(s.only) ? { only: s.only } : {}) }))
  const stepMap = new Map(steps.map((s) => [s.step, s.status]))
  const stepsNotPassed = notPassed(arr(vdoc.steps))
  const register = arr(vdoc.assumptions)
    .filter(obj)
    .map((a) => {
      const constants = a.id === CALLERS_ID && obj(a.state) ? [...new Set(strs(a.state.constants))].sort(byString) : []
      return { id: String(a.id), kind: String(a.kind), modules: [...new Set(strs(a.modules))].sort(byString), ...(constants.length === 0 ? {} : { constants }) }
    })
    .sort((a, b) => byString(a.id, b.id))
  const registerModules = new Set(register.flatMap((r) => r.modules))
  const registerKind = new Map(register.map((r) => [r.id, r.kind]))
  if (registerKind.has(PROOF_BUILD_ASSUMPTION)) reasons.push(TRUSTED_BUILD)

  // --- freshness (per module, per source)
  const stale: { source: "smt" | "drt"; module: string; reason: string }[] = []
  const smtModules = { modules: inputs.smt.modules }
  const drtModules = { modules: inputs.drt.modules }
  for (const s of staleModules({ modules }, smtModules)) stale.push({ source: "smt", ...s })
  for (const s of staleModules({ modules }, drtModules)) stale.push({ source: "drt", ...s })
  const staleOf = (source: "smt" | "drt", module: string): string | null => stale.find((s) => s.source === source && s.module === module)?.reason ?? null

  // --- the evidence by declaration id
  const smtRows = arr((smt as unknown as Readonly<Record<string, unknown>>).functions).map((r, i) => ({ row: asRow(r), i })).filter((x): x is { row: RowFields; i: number } => x.row !== undefined)
  const rowsOf = new Map<string, { row: RowFields; i: number }[]>()
  for (const x of smtRows) {
    const id = `v:${x.row.module}#${x.row.fn}`
    const list = rowsOf.get(id) ?? []
    rowsOf.set(id, list)
    list.push(x)
  }
  const { functions: drtFns, notRun, evidenceOf } = readDrt(ddoc)

  // --- the declarations
  const verifyRows = new Map<string, Readonly<Record<string, unknown>>>()
  for (const d of arr(vdoc.declarations)) if (obj(d) && typeof d.id === "string" && !verifyRows.has(d.id)) verifyRows.set(d.id, d)
  for (const id of [...rowsOf.keys(), ...drtFns.keys(), ...notRun.keys()]) {
    if (!verifyRows.has(id)) reasons.push(`${id}: evidence about a declaration the verify report does not list`)
  }
  const verifyTheorems = arr(vdoc.theorems).map((t, i) => ({ t, i })).filter((x): x is { t: Readonly<Record<string, unknown>>; i: number } => obj(x.t) && typeof x.t.name === "string")
  const decls: DeclarationClaims[] = []
  const findings: { id: string; kind: "translation-divergence" | "harness"; detail: string }[] = []
  for (const id of [...verifyRows.keys()].sort(byString)) {
    const v = verifyRows.get(id)!
    // The report is untrusted: an id that names no module (no `#`) stands for the module itself, its text after the kind.
    const module = typeof v.module === "string" ? v.module : idModule(id) ?? id.slice(2)
    const ex = obj(v.extraction) ? v.extraction : {}
    const tr = obj(v.translation) ? v.translation : {}
    const rows = rowsOf.get(id) ?? []
    // spec: one source per occurrence index of a query (the weakest rule joins a source's queries)
    let spec: PropertyClaim | null = null
    if (rows.length > 0) {
      const perQuery = { spec: [] as { e: QueryEvidence; i: number }[], "no-fail": [] as { e: QueryEvidence; i: number }[] }
      for (const x of rows) {
        const e = rowEvidence(x.row)
        if (e !== undefined) perQuery[e.query].push({ e, i: x.i })
      }
      const depth = Math.max(perQuery.spec.length, perQuery["no-fail"].length)
      const sources: QueryEvidence[][] = []
      const refs: number[] = []
      for (let k = 0; k < depth; k++) {
        const source = [perQuery.spec[k], perQuery["no-fail"][k]].filter((x) => x !== undefined)
        sources.push(source.map((x) => x!.e))
        pushAll(refs, source.map((x) => x!.i))
      }
      const staleReason = staleOf("smt", module)
      const j = staleReason !== null ? { headline: staleJudgement("smt", staleReason), supporting: [], contradiction: false } : judgeSpecProperty(sources)
      spec = { ...j, evidence: sources, ref: `smt:functions[${refs.join(",")}]` }
    }
    // fidelity
    let fidelity: PropertyClaim | null = null
    const oracle = rows.map((x) => oracleReplay(x.row)).filter((r): r is ReplayOutcome => r !== undefined)
    const run = drtFns.get(id)
    const kind = typeof v.kind === "string" ? v.kind : ""
    if (run !== undefined || notRun.has(id) || oracle.length > 0 || (kind === "function" && tr.status === "translated")) {
      const drtEvidence = evidenceOf(id)
      const staleReason = staleOf("drt", module)
      const j = staleReason !== null ? { headline: staleJudgement("drt", staleReason), supporting: [], contradiction: false } : judgeFidelityProperty({ drt: drtEvidence, oracle })
      fidelity = { ...j, evidence: { drt: drtEvidence, oracle }, ref: run !== undefined ? `drt:functions[${run}]` : `drt:notRun[${id}]` }
    }
    for (const x of rows) {
      for (const f of arr(x.row.findings)) {
        if (!obj(f) || (f.k !== "translation-divergence" && f.k !== "harness")) continue
        findings.push({ id, kind: f.k, detail: f.k === "harness" ? String(f.detail) : `${String(f.kind)}: TypeScript ${String(f.ts)}, Lean ${String(f.lean)}` })
      }
    }
    decls.push({
      id,
      module,
      extraction: { status: String(ex.status), codes: strs(ex.codes) },
      translation: { status: String(tr.status), codes: strs(tr.codes), lean: typeof tr.lean === "string" ? tr.lean : null },
      build: String(v.build),
      modelFault: typeof v.modelFault === "string" ? v.modelFault : "not-determined",
      stops: Array.isArray(v.stops) ? (v.stops as readonly ModelStop[]) : null,
      deps: [...new Set(strs(v.deps))].sort(byString),
      spec,
      fidelity,
      theorems: [],
      assumed: [...new Set(strs(v.assumptions))]
        .sort(byString)
        .map((rid) => judgeAssumption({ id: rid, kind: registerKind.get(rid) ?? "unregistered" })),
    })
    for (const rid of strs(v.assumptions)) if (!registerKind.has(rid)) reasons.push(`${id}: rests on ${rid}, which is not in the assumption register`)
  }

  // --- theorems, attributed by verify's `about` and bounded by the declarations they reach
  const fidelityOf = new Map<string, Judgement>()
  const depsOf = new Map<string, readonly string[]>()
  for (const d of decls) {
    depsOf.set(d.id, d.deps)
    if (d.fidelity !== null) fidelityOf.set(d.id, d.fidelity.headline)
  }
  const notCompared = notComparedByFidelity(fidelityOf, depsOf, (id) => staleOf("drt", idModule(id) ?? "") !== null)
  const rowOf = new Map(decls.map((d) => [d.id, d]))
  const mutable = new Map<string, TheoremClaim[]>()
  const attributed = new Set<string>()
  for (const { t, i } of verifyTheorems) {
    const about = [...new Set(strs(t.about))].sort(byString)
    const evidence: TheoremEvidence = {
      name: String(t.name),
      kernelChecked: t.kernelChecked === true,
      axioms: strs(t.axioms),
      ...trustedBuild(t.assumptions),
      ...unreadOf(t),
    }
    const fid = theoremBoundaries(about, depsOf, fidelityOf)
    // verify judged `not-compared` and `fidelity-refuted` from its own DRT report; this document judges them from the one it combines.
    const own = strs(t.boundaries).filter((b) => b !== NOT_COMPARED_BOUNDARY && b !== FIDELITY_REFUTED_BOUNDARY)
    const boundaries = [...new Set([...own, ...fid, ...(about.some((id) => notCompared.has(id)) ? [NOT_COMPARED_BOUNDARY] : [])])].sort(byString)
    const j = headline([judgeTheorem(evidence, stepsNotPassed)])
    const claim: TheoremClaim = { ...j, evidence, ref: `verify:theorems[${i}]`, name: evidence.name, about, boundaries, assumed: [...new Set(strs(t.assumptions))].sort(byString) }
    for (const rid of claim.assumed) if (!registerKind.has(rid)) reasons.push(`theorems[${i}]: rests on ${rid}, which is not in the assumption register`)
    for (const id of about) {
      if (!rowOf.has(id)) continue
      const list = mutable.get(id) ?? []
      mutable.set(id, list)
      if (!attributed.has(`${id}\u0000${claim.name}`)) {
        attributed.add(`${id}\u0000${claim.name}`)
        list.push(claim)
      }
    }
  }
  const declarations: DeclarationClaims[] = decls.map((d) => ({ ...d, theorems: (mutable.get(d.id) ?? []).sort((a, b) => byString(a.name, b.name)) }))

  // --- the theorems' trust lists bound to the register and the declarations (F3)
  pushAll(reasons, theoremBindingViolations(declarations, registerKind, constantsOf(register), (di, ti) => declarations[di]!.theorems[ti]!.ref))
  // --- the rows' statuses bound to the recorded steps and module hashes (C08.8)
  declarations.forEach((d, i) => {
    for (const v of rowStatusViolations(`declarations[${i}] (${d.id})`, d, stepMap, moduleSet)) reasons.push(v)
  })
  // --- C08.7: the modules cover exactly the declarations' modules
  pushAll(reasons, moduleCoverageViolations(modules, declarations, registerModules))

  const summary = summarize(declarations)
  const contradictions = contradictionsOf(declarations)
  for (const c of contradictions) reasons.push(`${c.id}: contradiction in ${c.property} (${c.levels.join(", ")})`)
  for (const s of stale) reasons.push(`stale ${s.source} evidence: ${s.reason}`)
  for (const d of declarations) {
    if (d.spec?.headline.level === "REFUTED") reasons.push(`${d.id}: spec is REFUTED`)
    if (d.fidelity?.headline.level === "REFUTED") reasons.push(`${d.id}: fidelity is REFUTED`)
    for (const t of d.theorems) if (t.boundaries.includes(FIDELITY_REFUTED_BOUNDARY)) reasons.push(`${d.id}: theorem ${t.name} carries the boundary ${FIDELITY_REFUTED_BOUNDARY}`)
    for (const t of d.theorems) if (t.headline.level !== "PROVEN") reasons.push(`${d.id}: theorem ${t.name} is ${t.headline.level}${"reason" in t.headline ? `: ${t.headline.reason}` : ""}`)
  }
  findings.sort((a, b) => byString(a.id, b.id) || byString(a.kind, b.kind) || byString(a.detail, b.detail))
  for (const f of findings) reasons.push(`${f.id}: replay finding (${f.kind}): ${f.detail}`)
  pushAll(reasons, divergencesFileViolations(divergences, ddoc))
  const unique = [...new Set(reasons)]
  return {
    format: "tsl-claims/1",
    inputs,
    modules,
    steps,
    register,
    claimLevels: CLAIM_LEVEL_DEFINITIONS,
    declarations,
    summary,
    contradictions,
    stale: stale.sort((a, b) => byString(a.source, b.source) || byString(a.module, b.module)),
    findings,
    verdict: unique.length === 0 ? "pass" : "fail",
    verdictReasons: unique,
  }
}

/** The optional divergences file must be the one of the DRT report it accompanies. */
function divergencesFileViolations(file: unknown | null, drt: Readonly<Record<string, unknown>>): string[] {
  if (file === null) return []
  if (!obj(file) || file.format !== "tsl-drt-divergences/0") return [`divergences: not a tsl-drt-divergences/0 document`]
  const out: string[] = []
  if (file.profile !== drt.profile || file.seed !== drt.seed) out.push(`divergences: profile/seed ${recorded(file.profile)}/${recorded(file.seed)} differ from the DRT report's ${recorded(drt.profile)}/${recorded(drt.seed)}`)
  if (!same(file.divergences ?? null, drt.divergences ?? null)) out.push("divergences: the file's divergences differ from the DRT report's")
  if (!same(file.harness ?? null, drt.harness ?? null)) out.push("divergences: the file's harness records differ from the DRT report's")
  return out
}

/** C08.7: `modules` names exactly the module paths the declarations refer to. */
function moduleCoverageViolations(
  modules: readonly { readonly path: string }[],
  declarations: readonly { readonly module: string; readonly extraction: { readonly status: string } }[],
  registerModules: ReadonlySet<string>,
): string[] {
  const out: string[] = []
  const have = new Set(modules.map((m) => m.path))
  const used = new Set(declarations.map((d) => d.module))
  for (const m of [...used].sort(byString)) if (!have.has(m)) out.push(`modules: a declaration refers to module ${m}, which has no modules[] entry`)
  if (declarations.some((d) => d.extraction.status === "extracted")) {
    // A module with no declaration at all (a supporting module of the corpus) is still named by the assumption
    // register's realm entries, which verify records per module: that reference counts.
    for (const m of modules) if (!used.has(m.path) && !registerModules.has(m.path)) out.push(`modules: ${m.path} is referred to by no declaration, smt row, DRT function or register entry`)
  }
  return out
}

const TRUST_BOUNDARIES: ReadonlySet<string> = new Set(Object.keys(BOUNDARY_WORDS))

/** F3: a theorem's trust lists are bound to what the document records. `about` names declarations of the document,
 * the same theorem is identical in every row it appears in and every row it is about lists it, `boundaries` are
 * `model-fault` / `fidelity-refuted` / `not-compared` / `stop-unseen` / `zeros` only (`model-fault` iff a declaration the theorem reaches has a
 * modelFault; `stop-unseen` only with it, and what verify read of the statement is not in the document),
 * `assumed` is the union of the assumptions of the declarations it reaches, `c:callers` where one of them is a constant
 * that a wrong value could change, plus theorem-scoped
 * `external-hypothesis` register entries. The latter cannot be bound: the document does not embed the Lean
 * hypotheses of a theorem (EL-COMP-013 §7). `declarations` must be structurally valid. */
function theoremBindingViolations(
  declarations: readonly DeclarationClaims[],
  registerKind: ReadonlyMap<string, string>,
  constants: ReadonlySet<string>,
  at: (declaration: number, theorem: number) => string,
): string[] {
  const out: string[] = []
  const rowById = new Map(declarations.map((d) => [d.id, d]))
  const first = new Map<string, { readonly text: string; readonly where: string }>()
  // the theorem names of each row, built once (a `row.theorems.some(...)` per theorem is quadratic in the width)
  const namesOfRow = new Map<DeclarationClaims, ReadonlySet<string>>()
  const listsTheorem = (row: DeclarationClaims, name: string): boolean => {
    let names = namesOfRow.get(row)
    if (names === undefined) namesOfRow.set(row, (names = new Set(row.theorems.map((x) => x.name))))
    return names.has(name)
  }
  let modelFaultUsed = false
  declarations.forEach((d, di) => {
    d.theorems.forEach((t, ti) => {
      const here = at(di, ti)
      const text = canon(t)
      const seenAt = first.get(t.name)
      if (seenAt === undefined) first.set(t.name, { text, where: here })
      else if (seenAt.text !== text) out.push(`${here}: theorem ${t.name} differs from the same theorem at ${seenAt.where}`)
      if (new Set(t.about).size !== t.about.length || t.about.join("\u0000") !== [...t.about].sort(byString).join("\u0000")) out.push(`${here}.about: not sorted and unique`)
      for (const id of t.about) {
        const row = rowById.get(id)
        if (row === undefined) out.push(`${here}.about: ${id} is not a declaration of this document`)
        else if (!listsTheorem(row, t.name)) out.push(`${here}: about ${id}, whose row does not list theorem ${t.name}`)
      }
      for (const b of t.boundaries) if (!TRUST_BOUNDARIES.has(b)) out.push(`${here}.boundaries: ${b} is not ${[...TRUST_BOUNDARIES].join(" or ")}`)
      const reach = new Set<string>(t.about)
      for (const id of t.about) for (const dep of rowById.get(id)?.deps ?? []) reach.add(dep)
      const reached = [...reach].map((id) => rowById.get(id)).filter((r): r is DeclarationClaims => r !== undefined)
      const fault = reached.some((r) => r.modelFault !== "none")
      if (t.boundaries.includes("model-fault") !== fault) out.push(`${here}.boundaries: ${fault ? "missing" : "carries"} model-fault (re-derived from the modelFault of the declarations it reaches)`)
      if (t.boundaries.includes("model-fault")) modelFaultUsed = true
      else if (t.boundaries.includes(STOP_UNSEEN_BOUNDARY)) out.push(`${here}.boundaries: ${STOP_UNSEEN_BOUNDARY} without model-fault`)
      if (new Set(t.assumed).size !== t.assumed.length || t.assumed.join("\u0000") !== [...t.assumed].sort(byString).join("\u0000")) out.push(`${here}.assumed: not sorted and unique`)
      const want = new Set(reached.flatMap((r) => r.assumed.map((a) => a.register)))
      // It is of the run and not of a declaration: every theorem of the run rests on it, or none.
      if (registerKind.has(PROOF_BUILD_ASSUMPTION)) want.add(PROOF_BUILD_ASSUMPTION)
      // It takes no value itself, and a wrong one can change what it reads.
      if ([...reach].some((id) => constants.has(id))) want.add(CALLERS_ID)
      const have = new Set(t.assumed.filter((a) => registerKind.get(a) !== "external-hypothesis"))
      for (const a of [...want].sort(byString)) if (!have.has(a)) out.push(`${here}.assumed: missing ${a} (an assumption of a declaration it reaches)`)
      for (const a of [...have].sort(byString)) if (!want.has(a)) out.push(`${here}.assumed: ${a} is not an assumption of any declaration it reaches`)
    })
  })
  if (modelFaultUsed && registerKind.get("b:model-fault") !== "model-boundary") out.push("register: a theorem carries model-fault but the register has no model-boundary entry b:model-fault")
  else if (registerKind.get("b:model-fault") !== "model-boundary" && declarations.some((d) => d.modelFault === "possible")) out.push("register: a function may stop but the register has no model-boundary entry b:model-fault")
  return out
}

/** The constants that a wrong value of a caller could change, as the register names them. */
const constantsOf = (register: readonly unknown[]): ReadonlySet<string> => new Set(register.flatMap((r) => (obj(r) ? strs(r.constants) : [])))

const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string")
const serializable = (v: unknown): boolean => {
  try {
    toCanonicalJson(v)
    return true
  } catch {
    return false
  }
}
const judgementShape = (at: string, j: unknown): string[] =>
  obj(j) && typeof j.level === "string" && Object.hasOwn(CLAIM_LEVEL_DEFINITIONS, j.level) && serializable(j) ? [] : [`${at}: not a judgement with a claim level`]
const propertyShape = (at: string, p: unknown): string[] => {
  if (!obj(p)) return [`${at}: not a property record`]
  const out = judgementShape(`${at}.headline`, p.headline)
  if (!Array.isArray(p.supporting)) out.push(`${at}.supporting: not an array`)
  else p.supporting.forEach((j, i) => pushAll(out, judgementShape(`${at}.supporting[${i}]`, j)))
  if (typeof p.contradiction !== "boolean") out.push(`${at}.contradiction: not a boolean`)
  if (typeof p.ref !== "string" || p.ref === "") out.push(`${at}.ref: missing`)
  if (p.evidence === undefined || !serializable(p.evidence)) out.push(`${at}.evidence: missing or not serializable`)
  return out
}

/** Structure first (F1): every record that a later derivation reads has the shape the derivation needs; the
 * derivations run only when this returns nothing, so a malformed document is a located violation, never a throw. */
function declarationShapeViolations(declarations: readonly unknown[]): string[] {
  const out: string[] = []
  declarations.forEach((d, i) => {
    const at = `declarations[${i}]`
    if (!obj(d) || typeof d.id !== "string" || typeof d.module !== "string") return void out.push(`${at}: not an {id, module} record`)
    if (!obj(d.extraction) || typeof d.extraction.status !== "string" || !isStrArr(d.extraction.codes)) out.push(`${at}.extraction: not a {status, codes} record`)
    if (!obj(d.translation) || typeof d.translation.status !== "string" || !isStrArr(d.translation.codes) || (d.translation.lean !== null && typeof d.translation.lean !== "string")) out.push(`${at}.translation: not a {status, codes, lean} record`)
    if (typeof d.build !== "string") out.push(`${at}.build: not a string`)
    if (d.modelFault !== "none" && d.modelFault !== "possible" && d.modelFault !== "not-determined") out.push(`${at}.modelFault: ${recorded(d.modelFault)} is not none, possible or not-determined`)
    else pushAll(out, stopsProblems(at, d.modelFault, d.stops))
    if (!isStrArr(d.deps)) out.push(`${at}.deps: not a string array`)
    if (d.spec !== null) pushAll(out, propertyShape(`${at}.spec`, d.spec))
    if (d.fidelity !== null) pushAll(out, propertyShape(`${at}.fidelity`, d.fidelity))
    if (!Array.isArray(d.assumed)) out.push(`${at}.assumed: not an array`)
    else d.assumed.forEach((a, j) => (obj(a) && typeof a.register === "string" && typeof a.kind === "string" && serializable(a) ? undefined : out.push(`${at}.assumed[${j}]: not an ASSUMED entry`)))
    if (!Array.isArray(d.theorems)) out.push(`${at}.theorems: not an array`)
    else {
      d.theorems.forEach((t, j) => {
        const here = `${at}.theorems[${j}]`
        if (!obj(t) || typeof t.name !== "string") return void out.push(`${here}: not a theorem record`)
        pushAll(out, propertyShape(here, t))
        for (const k of ["about", "boundaries", "assumed"]) if (!isStrArr(t[k])) out.push(`${here}.${k}: not a string array`)
        const ev = t.evidence
        if (!obj(ev) || typeof ev.name !== "string" || typeof ev.kernelChecked !== "boolean" || !isStrArr(ev.axioms)) out.push(`${here}.evidence: not {name, kernelChecked, axioms} of ${t.name}`)
      })
    }
  })
  return out
}

function summarize(declarations: readonly DeclarationClaims[]): Record<Judgement["level"], number> {
  const summary = Object.fromEntries(Object.keys(CLAIM_LEVEL_DEFINITIONS).map((k) => [k, 0])) as Record<Judgement["level"], number>
  for (const d of declarations) {
    if (d.spec !== null) summary[d.spec.headline.level]++
    if (d.fidelity !== null) summary[d.fidelity.headline.level]++
    for (const t of d.theorems) summary[t.headline.level]++
    summary.ASSUMED += d.assumed.length
  }
  return summary
}

function contradictionsOf(declarations: readonly DeclarationClaims[]): { id: string; property: string; levels: string[] }[] {
  const out: { id: string; property: string; levels: string[] }[] = []
  for (const d of declarations) {
    const add = (property: string, p: PropertyClaim | null): void => {
      if (p?.contradiction === true) out.push({ id: d.id, property, levels: [...new Set([p.headline, ...p.supporting].map((j) => j.level))].sort(byString) })
    }
    add("spec", d.spec)
    add("fidelity", d.fidelity)
    for (const t of d.theorems) add(`theorem ${t.name}`, t)
  }
  return out
}

/* ---- tsl-claims/1 invariants ---- */

function queryEvidenceViolations(at: string, e: unknown): string[] {
  if (!obj(e) || (e.query !== "spec" && e.query !== "no-fail")) return [`${at}: not a {query, tier} evidence record`]
  if (e.tier === "bounded") return typeof e.depth === "number" ? [] : [`${at}: bounded without a depth`]
  if (e.tier === "unknown") return typeof e.reason === "string" ? [] : [`${at}: unknown without a reason`]
  if (e.tier !== "counterexample") return [`${at}: tier ${recorded(e.tier)} is not bounded, unknown or counterexample`]
  const r = e.replay
  if (!obj(r) || typeof r.confirmed !== "boolean") return [`${at}.replay: not a replay outcome with a boolean confirmed`]
  const out: string[] = []
  if (!Array.isArray(r.input) || r.ts === undefined) {
    out.push(`${at}.replay: ${r.confirmed ? "REFUTED" : "unconfirmed"} without the replay record (input and result)`)
  }
  if (r.confirmed && r.status !== undefined && r.status !== "ok" && r.status !== "thrown") out.push(`${at}.replay: confirmed but its replayStatus is ${recorded(r.status)} (only ok or thrown confirm)`)
  return out
}

function fidelityEvidenceViolations(at: string, e: unknown): string[] {
  if (!obj(e) || !obj(e.drt) || !Array.isArray(e.oracle)) return [`${at}: not a {drt, oracle} evidence record`]
  const out: string[] = []
  const d = e.drt
  if (d.run === true) {
    const counts = ["seed", "agree", "outOfModel", "harness"].filter((k) => typeof d[k] !== "number" || !Number.isInteger(d[k]) || (d[k] as number) < 0)
    if (typeof d.profile !== "string") counts.push("profile")
    for (const k of counts) out.push(`${at}.drt.${k}: missing or not a non-negative integer/string`)
    for (const k of ["harnessDetail", "unseen"]) if (d[k] !== undefined && typeof d[k] !== "string") out.push(`${at}.drt.${k}: not a string`)
    if (!Array.isArray(d.divergences)) out.push(`${at}.drt.divergences: not an array`)
    else {
      d.divergences.forEach((x, i) => {
        if (!obj(x) || typeof x.kind !== "string" || (x.status !== "confirmed" && x.status !== "flaky") || !Array.isArray(x.input) || typeof x.replay !== "string" || x.replay === "") {
          out.push(`${at}.drt.divergences[${i}]: not a {kind, status, input, replay} record (a confirmed divergence needs its input and replay command)`)
        }
      })
    }
  } else if (d.run === false) {
    if (typeof d.reason !== "string") out.push(`${at}.drt.reason: missing`)
  } else out.push(`${at}.drt.run: not a boolean`)
  e.oracle.forEach((r, i) => {
    if (!obj(r) || typeof r.confirmed !== "boolean" || !Array.isArray(r.input)) return void out.push(`${at}.oracle[${i}]: not a replay outcome`)
    if (r.lean === undefined) return
    if (!obj(r.lean) || typeof r.lean.k !== "string") return void out.push(`${at}.oracle[${i}].lean: not a {k} record`)
    if (r.lean.k === "diverge" && (typeof r.lean.kind !== "string" || typeof r.lean.ts !== "string" || typeof r.lean.lean !== "string")) out.push(`${at}.oracle[${i}].lean: diverge without kind, ts and lean`)
    if (r.lean.k === "harness" && typeof r.lean.detail !== "string") out.push(`${at}.oracle[${i}].lean: harness without a detail`)
  })
  return out
}

/** Compare a recorded property with its re-judgement. */
function propertyMismatch(at: string, p: Readonly<Record<string, unknown>>, j: { readonly headline: Judgement; readonly supporting: readonly Judgement[]; readonly contradiction: boolean }): string[] {
  const out: string[] = []
  const level = (x: unknown): string => (obj(x) ? String(x.level) : "none")
  if (!same(p.headline, j.headline)) out.push(`${at}.headline: recorded ${level(p.headline)} ${canon(p.headline)}, re-judged ${j.headline.level} ${canon(j.headline)}`)
  if (!same(p.supporting, j.supporting)) out.push(`${at}.supporting: recorded ${canon(p.supporting)}, re-judged ${canon(j.supporting)}`)
  if (p.contradiction !== j.contradiction) out.push(`${at}.contradiction: recorded ${recorded(p.contradiction)}, re-judged ${j.contradiction}`)
  return out
}

const isHashList = (v: unknown): v is readonly { readonly path: string; readonly tsirHash: string }[] =>
  Array.isArray(v) && v.every((m) => obj(m) && typeof m.path === "string" && typeof m.tsirHash === "string")

function claimsViolations(doc: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = []
  const inputs = obj(doc.inputs) ? doc.inputs : undefined
  if (inputs === undefined || !obj(inputs.verify) || !obj(inputs.smt) || !obj(inputs.drt)) out.push("inputs: missing verify, smt or drt")
  else {
    for (const k of ["verify", "smt", "drt"] as const) {
      const x = inputs[k] as Readonly<Record<string, unknown>>
      if (typeof x.format !== "string" || typeof x.sha256 !== "string" || !HEX64.test(x.sha256)) out.push(`inputs.${k}: format or sha256 missing or malformed`)
    }
    if (inputs.divergences !== null && (!obj(inputs.divergences) || typeof inputs.divergences.sha256 !== "string" || !HEX64.test(inputs.divergences.sha256))) out.push("inputs.divergences: not null or {sha256}")
    if (!isHashList((inputs.smt as Readonly<Record<string, unknown>>).modules)) out.push("inputs.smt.modules: not a {path, tsirHash} list")
    if (!isHashList((inputs.drt as Readonly<Record<string, unknown>>).modules)) out.push("inputs.drt.modules: not a {path, tsirHash} list")
  }
  const verdictPass = doc.verdict === "pass"
  pushAll(out, modulesViolations("modules", doc.modules, verdictPass))
  const levels = obj(doc.claimLevels) ? doc.claimLevels : {}
  const sameKeys = Object.keys(levels).sort().join("\u0000") === Object.keys(CLAIM_LEVEL_DEFINITIONS).sort().join("\u0000")
  if (!sameKeys || Object.entries(CLAIM_LEVEL_DEFINITIONS).some(([k, v]) => levels[k] !== v)) out.push("claimLevels: not CLAIM_LEVEL_DEFINITIONS")
  const modules = isHashList(doc.modules) ? doc.modules : []
  const moduleSet = new Set(modules.map((m) => m.path))
  const steps = new Map<string, string>()
  if (!Array.isArray(doc.steps)) out.push("steps: missing or not an array")
  else doc.steps.forEach((s, i) => (obj(s) && typeof s.step === "string" && typeof s.status === "string" ? steps.set(s.step, s.status) : out.push(`steps[${i}]: not a {step, status} record`)))
  const registerKind = new Map<string, string>()
  const registerModules = new Set<string>()
  const constants = constantsOf(arr(doc.register))
  if (!Array.isArray(doc.register)) out.push("register: missing or not an array")
  else {
    doc.register.forEach((r, i) => {
      if (!obj(r) || typeof r.id !== "string" || typeof r.kind !== "string" || !Array.isArray(r.modules) || !r.modules.every((m) => typeof m === "string")) {
        return void out.push(`register[${i}]: not a {id, kind, modules} record`)
      }
      registerKind.set(r.id, r.kind)
      for (const m of r.modules as string[]) registerModules.add(m)
      if (r.constants === undefined) return
      const listed = strs(r.constants)
      if (r.id !== CALLERS_ID) out.push(`register[${i}].constants: not for ${r.id}`)
      else if (!isStrArr(r.constants) || listed.length === 0 || [...new Set(listed)].sort(byString).join("\u0000") !== listed.join("\u0000")) out.push(`register[${i}].constants: not a sorted list of declarations`)
    })
  }
  if (!Array.isArray(doc.declarations)) return [...out, "declarations: missing or not an array"]
  pushAll(out, declarationShapeViolations(doc.declarations))
  if (out.length > 0) return out
  pushAll(out, moduleBuildViolations(doc.declarations, steps.get("build")))
  // freshness, re-derived from the hashes the evidence recorded
  if (inputs !== undefined && isHashList((inputs.smt as Readonly<Record<string, unknown>>)?.modules) && isHashList((inputs.drt as Readonly<Record<string, unknown>>)?.modules) && isHashList(doc.modules)) {
    const expected = [
      ...staleModules({ modules }, { modules: (inputs.smt as unknown as ClaimsInputs["smt"]).modules }).map((s) => ({ source: "smt", ...s })),
      ...staleModules({ modules }, { modules: (inputs.drt as unknown as ClaimsInputs["drt"]).modules }).map((s) => ({ source: "drt", ...s })),
    ].sort((a, b) => byString(a.source, b.source) || byString(a.module, b.module))
    if (!same(doc.stale ?? null, expected)) out.push(`stale: recorded ${canon(doc.stale ?? null)}, re-derived ${canon(expected)}`)
  } else out.push("stale: cannot be re-derived (inputs.smt.modules, inputs.drt.modules or modules malformed)")
  const staleOf = (source: string, module: string): string | null => {
    const hit = arr(doc.stale).find((s) => obj(s) && s.source === source && s.module === module)
    return obj(hit) && typeof hit.reason === "string" ? hit.reason : null
  }
  // the declarations
  const decls: DeclarationClaims[] = []
  const seen = new Set<string>()
  let previous: string | undefined
  const fidelityHeads = new Map<string, Judgement>()
  const depsOf = new Map<string, readonly string[]>()
  const stepsNotPassed = notPassed(arr(doc.steps))
  doc.declarations.forEach((d, i) => {
    const at = `declarations[${i}]`
    if (!obj(d) || typeof d.id !== "string" || typeof d.module !== "string") return void out.push(`${at}: not an {id, module} record`)
    if (seen.has(d.id)) out.push(`${at}: duplicate declaration id ${JSON.stringify(d.id)}`)
    else if (previous !== undefined && !(previous < d.id)) out.push(`${at}: ${d.id} is out of order (sorted by id)`)
    seen.add(d.id)
    previous = d.id
    pushAll(out, rowStatusViolations(at, { module: d.module, extraction: d.extraction, translation: d.translation, build: d.build }, steps, moduleSet))
    depsOf.set(d.id, strs(d.deps))
    if (!Array.isArray(d.deps)) out.push(`${at}.deps: not an array`)
    decls.push(d as unknown as DeclarationClaims)
    // spec
    if (d.spec !== null && d.spec !== undefined) {
      const sp = d.spec
      if (!obj(sp) || !Array.isArray(sp.evidence) || !sp.evidence.every(Array.isArray)) out.push(`${at}.spec.evidence: not a list of sources`)
      else {
        const bad = sp.evidence.flatMap((src: unknown, a: number) => (src as unknown[]).flatMap((e, b) => queryEvidenceViolations(`${at}.spec.evidence[${a}][${b}]`, e)))
        pushAll(out, bad)
        if (bad.length === 0) {
          const reason = staleOf("smt", d.module)
          const j = reason !== null ? { headline: staleJudgement("smt", reason), supporting: [], contradiction: false } : judgeSpecProperty(sp.evidence as QueryEvidence[][])
          pushAll(out, propertyMismatch(`${at}.spec`, sp, j))
        }
      }
      if (obj(sp) && (typeof sp.ref !== "string" || sp.ref === "")) out.push(`${at}.spec.ref: missing`)
    }
    // fidelity
    if (d.fidelity !== null && d.fidelity !== undefined) {
      const f = d.fidelity
      if (!obj(f)) out.push(`${at}.fidelity: not a property record`)
      else {
        const bad = fidelityEvidenceViolations(`${at}.fidelity.evidence`, f.evidence)
        pushAll(out, bad)
        if (bad.length === 0) {
          const reason = staleOf("drt", d.module)
          const j = reason !== null ? { headline: staleJudgement("drt", reason), supporting: [], contradiction: false } : judgeFidelityProperty(f.evidence as Parameters<typeof judgeFidelityProperty>[0])
          pushAll(out, propertyMismatch(`${at}.fidelity`, f, j))
        }
        if (typeof f.ref !== "string" || f.ref === "") out.push(`${at}.fidelity.ref: missing`)
        if (obj(f.headline)) fidelityHeads.set(d.id, f.headline as unknown as Judgement)
      }
    }
    // assumed
    if (!Array.isArray(d.assumed)) out.push(`${at}.assumed: not an array`)
    else {
      let last: string | undefined
      d.assumed.forEach((a, j) => {
        const here = `${at}.assumed[${j}]`
        if (!obj(a) || typeof a.register !== "string" || typeof a.kind !== "string") return void out.push(`${here}: not an ASSUMED entry`)
        if (!same(a, judgeAssumption({ id: a.register, kind: a.kind }))) out.push(`${here}: not the ASSUMED judgement of ${a.register}`)
        if (registerKind.get(a.register) !== a.kind) out.push(`${here}: ${a.register} is ${registerKind.has(a.register) ? `a ${registerKind.get(a.register)}, not a ${a.kind}` : "not in the register"}`)
        if (last !== undefined && !(last < a.register)) out.push(`${here}: ${a.register} is out of order or duplicated`)
        last = a.register
      })
    }
  })
  // theorems (after every fidelity headline is known)
  const notCompared = notComparedByFidelity(fidelityHeads, depsOf, (id) => staleOf("drt", idModule(id) ?? "") !== null)
  doc.declarations.forEach((d, i) => {
    if (!obj(d) || typeof d.id !== "string") return
    const at = `declarations[${i}]`
    if (!Array.isArray(d.theorems)) return void out.push(`${at}.theorems: not an array`)
    let last: string | undefined
    d.theorems.forEach((t, j) => {
      const here = `${at}.theorems[${j}]`
      if (!obj(t) || typeof t.name !== "string") return void out.push(`${here}: not a theorem record`)
      if (last !== undefined && !(last < t.name)) out.push(`${here}: ${t.name} is out of order or duplicated`)
      last = t.name
      const ev = t.evidence
      if (!obj(ev) || !Array.isArray(ev.axioms) || !ev.axioms.every((a) => typeof a === "string") || typeof ev.kernelChecked !== "boolean" || ev.name !== t.name) {
        return void out.push(`${here}.evidence: not {name, kernelChecked, axioms} of ${t.name}`)
      }
      pushAll(out, propertyMismatch(here, t, headline([judgeTheorem({ name: t.name, kernelChecked: ev.kernelChecked, axioms: ev.axioms as string[], ...trustedBuild(t.assumed), ...unreadOf(ev) }, stepsNotPassed)])))
      const about = Array.isArray(t.about) && t.about.every((a) => typeof a === "string") ? (t.about as string[]) : undefined
      if (about === undefined) return void out.push(`${here}.about: not a string array`)
      if (!about.includes(d.id as string)) out.push(`${here}: not about declaration ${JSON.stringify(d.id)}`)
      const bounds = Array.isArray(t.boundaries) && t.boundaries.every((b) => typeof b === "string") ? (t.boundaries as string[]) : undefined
      if (bounds === undefined) out.push(`${here}.boundaries: not a string array`)
      else {
        const want = theoremBoundaries(about, depsOf, fidelityHeads).length > 0
        if (bounds.includes(FIDELITY_REFUTED_BOUNDARY) !== want) out.push(`${here}.boundaries: ${want ? "missing" : "carries"} ${FIDELITY_REFUTED_BOUNDARY} (re-judged from the fidelity of what it reaches)`)
        const alone = about.some((id) => notCompared.has(id))
        if (bounds.includes(NOT_COMPARED_BOUNDARY) !== alone) out.push(`${here}.boundaries: ${alone ? "missing" : "carries"} ${NOT_COMPARED_BOUNDARY} (re-judged from the fidelity of the functions that reach what it is about)`)
        if (new Set(bounds).size !== bounds.length || bounds.join("\u0000") !== [...bounds].sort(byString).join("\u0000")) out.push(`${here}.boundaries: not sorted and unique`)
      }
      const assumed = Array.isArray(t.assumed) && t.assumed.every((a) => typeof a === "string") ? (t.assumed as string[]) : undefined
      if (assumed === undefined) out.push(`${here}.assumed: not a string array`)
      else for (const r of assumed) if (!registerKind.has(r)) out.push(`${here}.assumed: ${r} is not in the register`)
      if (typeof t.ref !== "string" || t.ref === "") out.push(`${here}.ref: missing`)
    })
  })
  const ids = new Set(decls.map((d) => d.id))
  for (const id of constants) if (!ids.has(id)) out.push(`register: ${id} of ${CALLERS_ID} is not a declaration of this document`)
  pushAll(out, theoremBindingViolations(decls, registerKind, constants, (di, ti) => `declarations[${di}].theorems[${ti}]`))
  // C08.7: the modules cover exactly the declarations' modules
  const shaped = decls.filter((d) => typeof d.module === "string" && obj(d.extraction))
  pushAll(out, moduleCoverageViolations(modules, shaped, registerModules))
  // summary, contradictions: re-derived
  if (obj(doc.summary)) {
    const want = summarize(decls.filter((d) => obj(d)))
    for (const [k, n] of Object.entries(want)) {
      if (doc.summary[k] !== n) out.push(`summary.${k}: recorded ${recorded(doc.summary[k])}, re-judged ${n}`)
    }
    for (const k of Object.keys(doc.summary)) if (!Object.hasOwn(want, k)) out.push(`summary.${k}: not a claim level`)
  } else out.push("summary: missing")
  const wantContradictions = contradictionsOf(decls.filter((d) => obj(d)))
  if (!same(doc.contradictions ?? null, wantContradictions)) out.push(`contradictions: recorded ${canon(doc.contradictions ?? null)}, re-derived ${canon(wantContradictions)}`)
  // findings: shape; the verdict
  if (!Array.isArray(doc.findings)) out.push("findings: missing or not an array")
  else {
    doc.findings.forEach((f, i) => {
      if (!obj(f) || typeof f.id !== "string" || (f.kind !== "translation-divergence" && f.kind !== "harness") || typeof f.detail !== "string") out.push(`findings[${i}]: not an {id, kind, detail} replay finding`)
      else if (!seen.has(f.id)) out.push(`findings[${i}]: ${f.id} is not a declaration of this document`)
    })
  }
  if (!Array.isArray(doc.verdictReasons) || !doc.verdictReasons.every((r) => typeof r === "string")) out.push("verdictReasons: not a string array")
  if (doc.verdict !== "pass" && doc.verdict !== "fail") out.push(`verdict: ${recorded(doc.verdict)} is not pass or fail`)
  else if (Array.isArray(doc.verdictReasons) && (doc.verdict === "pass") !== (doc.verdictReasons.length === 0)) out.push(`verdict: ${doc.verdict} with ${doc.verdictReasons.length} reason(s) (pass iff there are none)`)
  if (doc.verdict === "pass") {
    const must: string[] = []
    if (inputs !== undefined && obj(inputs.verify) && inputs.verify.verdict !== "pass") must.push("the verify report's own verdict is not pass")
    if (inputs !== undefined && obj(inputs.drt) && inputs.drt.verdict !== "pass") must.push("the drt report's own verdict is not pass")
    if (arr(doc.register).some((r) => obj(r) && r.id === PROOF_BUILD_ASSUMPTION)) must.push(TRUSTED_BUILD)
    if (arr(doc.contradictions).length > 0) must.push("a contradiction is recorded")
    if (arr(doc.stale).length > 0) must.push("stale evidence is recorded")
    if (arr(doc.findings).length > 0) must.push("a replay finding is recorded")
    for (const d of decls) {
      if (!obj(d)) continue
      if (d.spec?.headline?.level === "REFUTED") must.push(`${d.id}: spec is REFUTED`)
      if (d.fidelity?.headline?.level === "REFUTED") must.push(`${d.id}: fidelity is REFUTED`)
      for (const t of arr(d.theorems)) if (obj(t) && (arr(t.boundaries).includes(FIDELITY_REFUTED_BOUNDARY) || (obj(t.headline) && t.headline.level !== "PROVEN"))) must.push(`${d.id}: theorem ${String(t.name)} is not a clean PROVEN`)
    }
    for (const m of must) out.push(`verdict: pass but ${m}`)
  }
  return out
}

/** The prefix of the one violation a defect of `claimsViolations` itself would produce (never expected). */
export const CLAIMS_INTERNAL = "claims: internal error while re-judging the document"

/**
 * Re-judge every level the document records from the evidence it records;
 * each string is a located violation ("theorems[3]: ..."). Recognizes
 * tsl-report/1, smt-analyze/4 and {@link DRT_REPORT_FORMAT} by `format` /
 * `reportVersion`, and tsl-claims/1 (the combined report); any other document
 * is one "unsupported document" violation (a DRT report of another format
 * names the command that regenerates it, C08.9).
 */
export function claimInvariants(doc: unknown): readonly string[] {
  const deep = excessiveDepth(doc)
  if (deep !== undefined) return [`${deep.path === "" ? "document" : deep.path}: nested deeper than ${MAX_DOCUMENT_DEPTH} levels (no evidence document nests that deep; it is not walked or printed)`]
  if (obj(doc)) {
    if (doc.format === "tsl-report/1") return verifyViolations(doc)
    if (doc.reportVersion === "smt-analyze/4") return analyzeViolations(doc)
    if (doc.format === DRT_REPORT_FORMAT) return drtViolations(doc)
    if (doc.format === "tsl-claims/1") {
      try {
        return claimsViolations(doc)
      } catch (e) {
        // Unreachable by construction (the structure is validated first); kept so a bug here fails closed with a
        // located violation instead of an exception, and named so the fuzz test can prove it never fires.
        return [`${CLAIMS_INTERNAL}: ${e instanceof Error ? e.message : String(e)}`]
      }
    }
  }
  const named = obj(doc) ? (doc.format ?? doc.reportVersion) : undefined
  return [unsupportedDocument(named)]
}

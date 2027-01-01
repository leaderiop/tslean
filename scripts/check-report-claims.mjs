/* The claims merge gate (TSL-S8, T-PS-07 / T-CLAIM-05, D-08 Decision 9, EL-COMP-013 §7):
 *
 *   node scripts/check-report-claims.mjs <tsl-claims.json>   check that document
 *   node scripts/check-report-claims.mjs                     build the corpus's combined report, then check it
 *   node scripts/check-report-claims.mjs --twice             the same, and `analyze` a second time: both reports are the
 *                                                            same bytes, so none depends on the order or the time (T-P6-531)
 *
 * Either way every level the document records is re-judged from the evidence it records (`claimInvariants`,
 * packages/cli/src/claims.ts) and the verdict must be pass; any violation prints
 * `check-report-claims: <located violation>` and exits 1. A PROVEN whose axioms include `sorryAx`, a REFUTED
 * without a confirming replay record, a stale module, a contradiction, a forged row status all fail here.
 *
 * With a path argument the document alone cannot recompute a module's TSIR hash: the gate checks the
 * declaration/module coverage and SAYS that the hashes were not re-derived (never a silent pass). Without an
 * argument it runs verify, analyze and drt on the corpus in a temporary directory (nothing tracked is written),
 * extracts the corpus afresh and requires `modules[].tsirHash` to equal the hash of each freshly extracted
 * module and every declaration row to equal the verify report's row, and `analyze` to have compared its counterexamples
 * with a Lean oracle that was there. A failing sub-command fails the gate with
 * its exit code and output; nothing is skipped. The corpus mode alone accepts a failing verdict whose every reason
 * is an intended refutation of `CORPUS_INTENDED_REFUTATIONS` (T-CLAIM-10), each REFUTED and confirmed by both
 * replays; a forged REFUTED without its replay record still fails (claimInvariants). */
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { moduleHash } from "../packages/tsir/src/index.ts"
import { claimInvariants, pushAll, recorded } from "../packages/cli/src/claims.ts"
import { readTsirGoldens } from "../packages/cli/src/pipeline/read-goldens.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const say = (line) => console.error(`check-report-claims: ${line}`)

/** An untrusted JSON value as message text: a string as itself, anything else through the bounded `recorded` (a
 * template literal or `String(x)` on a 3000-deep nested array overflows the stack: an exception, not a violation). */
const txt = (x) => (typeof x === "string" ? x : recorded(x))

/** The violations of a combined-report document (a parsed JSON value), and whether its verdict passes. */
export function checkClaims(doc) {
  const violations = []
  pushAll(violations, claimInvariants(doc))
  if (doc === null || typeof doc !== "object" || doc.format !== "tsl-claims/1") violations.push("not a tsl-claims/1 document")
  else if (doc.verdict !== "pass") {
    violations.push(`verdict is ${recorded(doc.verdict)}, not pass`)
    for (const r of Array.isArray(doc.verdictReasons) ? doc.verdictReasons : []) violations.push(`  because: ${txt(r)}`)
  }
  return violations
}

/** The corpus's intended refutations (T-CLAIM-10, C08.13, EL-COMP-013 section 7): declaration id -> why its spec
 * is false on purpose. A refuted spec is a claim about the program, not a tool failure, so the combined report
 * records it as it is (headline REFUTED, `verdict` fail, reason `<id>: spec is REFUTED`); only the corpus mode of
 * this gate accepts that one reason, and only for a REFUTED whose counterexample the TypeScript replay confirmed
 * and the Lean oracle agreed with. An intended refutation that is no longer REFUTED and confirmed by both fails,
 * so the exhibit cannot rot silently. The path mode never applies this list (another project's declaration of
 * the same id is not the corpus's exhibit). */
export const CORPUS_INTENDED_REFUTATIONS = Object.freeze(
  new Map([["v:apps/spec-claims.ts#grantIgnoringRevocation", "fixtures/apps/spec-claims.ts: the ensures is false on purpose; {allowed: true, revoked: true} returns false"]]),
)

/** A spec property whose recorded evidence holds a counterexample the TypeScript replay confirmed and the Lean
 * oracle agreed with (`replay.confirmed` true, `replay.lean.k` = agree). */
function confirmedByBoth(spec) {
  const sources = Array.isArray(spec?.evidence) ? spec.evidence : []
  for (const source of sources) {
    for (const ev of Array.isArray(source) ? source : []) {
      if (isObj(ev) && ev.tier === "counterexample" && isObj(ev.replay) && ev.replay.confirmed === true && isObj(ev.replay.lean) && ev.replay.lean.k === "agree") return true
    }
  }
  return false
}

/** The corpus mode's judgement of a combined-report document: `checkClaims`, except that a failing verdict whose
 * every reason is an intended refutation of `intended` (each REFUTED and confirmed by both replays) passes. Every
 * intended refutation must be present and so confirmed, whatever the verdict. */
export function checkCorpusClaims(doc, intended = CORPUS_INTENDED_REFUTATIONS) {
  const violations = []
  pushAll(violations, claimInvariants(doc))
  if (doc === null || typeof doc !== "object" || doc.format !== "tsl-claims/1") {
    violations.push("not a tsl-claims/1 document")
    return violations
  }
  const byId = new Map()
  for (const d of Array.isArray(doc.declarations) ? doc.declarations : []) if (isObj(d) && typeof d.id === "string" && !byId.has(d.id)) byId.set(d.id, d)
  const excused = new Set()
  for (const id of intended.keys()) {
    const d = byId.get(id)
    const level = isObj(d?.spec) && isObj(d.spec.headline) ? d.spec.headline.level : undefined
    if (d === undefined) violations.push(`intended refutation ${id}: no such declaration`)
    else if (level !== "REFUTED") violations.push(`intended refutation ${id}: spec is ${level === undefined ? "absent" : txt(level)}, not REFUTED`)
    else if (!confirmedByBoth(d.spec)) violations.push(`intended refutation ${id}: no counterexample confirmed by the TypeScript replay with the Lean oracle agreeing`)
    else excused.add(`${id}: spec is REFUTED`)
  }
  if (doc.verdict !== "pass") {
    const reasons = Array.isArray(doc.verdictReasons) ? doc.verdictReasons : []
    const rest = reasons.filter((r) => !excused.has(r))
    if (doc.verdict !== "fail" || reasons.length === 0 || rest.length > 0) {
      violations.push(`verdict is ${recorded(doc.verdict)}, not pass`)
      for (const r of rest) violations.push(`  because: ${txt(r)}`)
    }
  }
  return violations
}

/** `modules[].tsirHash` against the hash of each freshly extracted module (a hash edited in the document, or
 * evidence produced for another TSIR, fails): `fresh` is `[{path, tsirHash}]`. */
export function freshHashViolations(doc, fresh) {
  const out = []
  const recorded = Array.isArray(doc?.modules) ? doc.modules.filter(isObj) : []
  const have = new Map(recorded.map((m) => [m.path, m.tsirHash]))
  for (const m of fresh) {
    if (!have.has(m.path)) out.push(`modules: ${txt(m.path)} is in the fresh extraction but has no entry`)
    else if (have.get(m.path) !== m.tsirHash) out.push(`modules: ${txt(m.path)} tsirHash ${txt(have.get(m.path))} is not the fresh extraction's ${m.tsirHash}`)
  }
  const freshPaths = new Set(fresh.map((m) => m.path))
  for (const m of recorded) if (!freshPaths.has(m.path)) out.push(`modules: ${txt(m.path)} is not a module of the fresh extraction`)
  return out
}

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v)
const list = (v) => (Array.isArray(v) ? v : [])
const sortedUnique = (v) => [...new Set(list(v))].sort((a, b) => (txt(a) < txt(b) ? -1 : txt(a) > txt(b) ? 1 : 0))

/** Every declaration row of the document equals the verify report's row (extraction, translation, build,
 * modelFault, stops, deps, assumptions) and every theorem of the document equals the verify report's theorem
 * (status, about, assumptions, boundaries other than the two derived from the fidelity, `fidelity-refuted` and `not-compared`, kernelChecked, axioms):
 * a dropped, added or edited theorem or trust list fails. Total on any JSON value (never throws). */
export function rowViolations(doc, verify) {
  const out = []
  const byId = new Map(list(verify?.declarations).filter(isObj).map((d) => [d.id, d]))
  const theoremByName = new Map(list(verify?.theorems).filter(isObj).map((t) => [t.name, t]))
  const rows = Array.isArray(doc?.declarations) ? doc.declarations : []
  for (const [i, d] of rows.entries()) {
    if (!isObj(d)) {
      out.push(`declarations[${i}]: not a record`)
      continue
    }
    const v = byId.get(d.id)
    if (v === undefined) {
      out.push(`declarations[${i}]: ${txt(d.id)} is not a declaration of the verify report`)
      continue
    }
    if (recorded([v.extraction, v.translation, v.build]) !== recorded([d.extraction, d.translation, d.build])) out.push(`declarations[${i}]: ${d.id} statuses differ from the verify report's row`)
    if (v.modelFault !== d.modelFault) out.push(`declarations[${i}]: ${d.id} modelFault ${recorded(d.modelFault)} is not the verify report's ${recorded(v.modelFault)}`)
    if (recorded(v.stops ?? null) !== recorded(d.stops ?? null)) out.push(`declarations[${i}]: ${d.id} stops differ from the verify report's row`)
    if (recorded(sortedUnique(v.deps)) !== recorded(list(d.deps))) out.push(`declarations[${i}]: ${d.id} deps differ from the verify report's row`)
    if (recorded(sortedUnique(v.assumptions)) !== recorded(list(d.assumed).map((a) => (isObj(a) ? a.register : null)))) out.push(`declarations[${i}]: ${d.id} assumptions differ from the verify report's row`)
    const want = list(v.theorems).map((t) => `${txt(t?.name)}=${txt(t?.status)}`).sort().join("\u0000")
    const have = list(d.theorems).map((t) => `${txt(t?.name)}=${txt(t?.headline?.level)}`).sort().join("\u0000")
    if (want !== have) out.push(`declarations[${i}]: ${d.id} theorems differ from the verify report's row`)
    for (const [j, t] of list(d.theorems).entries()) {
      const here = `declarations[${i}].theorems[${j}]`
      const vt = isObj(t) ? theoremByName.get(t.name) : undefined
      if (vt === undefined) {
        out.push(`${here}: ${txt(t?.name)} is not a theorem of the verify report`)
        continue
      }
      const sort = (x) => recorded(sortedUnique(x))
      if (sort(vt.about) !== recorded(list(t.about))) out.push(`${here}: ${vt.name} about differs from the verify report's`)
      if (sort(vt.assumptions) !== recorded(list(t.assumed))) out.push(`${here}: ${vt.name} assumed differs from the verify report's assumptions`)
      const kept = (boundaries) => list(boundaries).filter((b) => b !== "fidelity-refuted" && b !== "not-compared")
      if (sort(kept(vt.boundaries)) !== recorded(kept(t.boundaries))) out.push(`${here}: ${vt.name} boundaries differ from the verify report's (apart from the derived fidelity-refuted and not-compared)`)
      if (vt.kernelChecked !== t.evidence?.kernelChecked || recorded(vt.axioms) !== recorded(t.evidence?.axioms)) out.push(`${here}: ${vt.name} kernelChecked or axioms differ from the verify report's`)
      if (vt.status !== t.headline?.level) out.push(`${here}: ${vt.name} status ${recorded(t.headline?.level)} is not the verify report's ${recorded(vt.status)}`)
    }
  }
  if (byId.size !== rows.length) out.push(`declarations: ${rows.length} rows for ${byId.size} verify declarations`)
  return out
}

/** What the report of `analyze` says was not compared with Lean because Lean, or ts-lean itself, was not there. `analyze` ends with 0 all the same
 * (EL-COMP-010 §7): its own results stand without Lean. Claims about both sides do not. Total on any JSON value (never throws). */
export function uncomparedViolations(smt) {
  const summary = isObj(smt?.summary) ? smt.summary : {}
  const rows = list(smt?.functions).filter((r) => isObj(r) && isObj(r.lean))
  const named = (of) => {
    const names = sortedUnique(rows.filter((r) => of(r.lean)).map((r) => `${txt(r.module)} ${txt(r.fn)}`))
    return names.length === 0 ? "" : `: ${names.join(", ")}`
  }
  const why = (of) => {
    const reasons = sortedUnique(rows.filter((r) => of(r.lean)).map((r) => r.lean.reason))
    return reasons.length === 0 ? "" : ` (${reasons.map(txt).join("; ")})`
  }
  const out = []
  const unavailable = (lean) => lean.k === "skipped" && txt(lean.reason).startsWith("oracle unavailable")
  const missing = summary.leanSkipped?.["oracle unavailable"]
  if (missing) out.push(`analyze compared nothing with Lean on ${txt(missing)} counterexample(s), the oracle was unavailable${why(unavailable)}${named(unavailable)}`)
  const died = summary.leanOutside?.crash
  if (died) out.push(`analyze compared nothing with Lean on ${txt(died)} counterexample(s), the oracle died${named((lean) => lean.k === "outside" && lean.reason === "crash")}`)
  const unjudged = summary.leanOutcomes?.harness
  if (unjudged) out.push(`the answer of Lean could not be judged on ${txt(unjudged)} counterexample(s) of analyze, a fault of ts-lean${named((lean) => lean.k === "harness")}`)
  if (summary.translatorFailure !== undefined) out.push(`the translator stopped in analyze: ${txt(summary.translatorFailure?.message)}`)
  const { agree, diverge } = isObj(summary.leanOutcomes) ? summary.leanOutcomes : {}
  if (!(agree + diverge > 0)) out.push("analyze compared no counterexample with Lean")
  return out
}

function readDoc(file) {
  let text
  try {
    text = readFileSync(file, "utf8")
  } catch (e) {
    say(`cannot read ${file}: ${e instanceof Error ? e.message : String(e)}`)
    return undefined
  }
  try {
    return JSON.parse(text)
  } catch {
    say(`${file} is not valid JSON`)
    return undefined
  }
}

function finish(violations) {
  for (const v of violations) say(v)
  if (violations.length > 0) {
    say(`FAIL: ${violations.length} violation(s)`)
    return 1
  }
  return 0
}

function cli(args) {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "packages/cli/src/main.ts", ...args], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })
  if (r.error !== undefined) throw r.error
  return { code: r.status ?? 1, text: `${r.stdout ?? ""}${r.stderr ?? ""}` }
}

/** What two reports of `analyze` over the same corpus differ in: nothing, or the first line that is not the same. */
export function repeatViolations(first, second) {
  if (first === second) return []
  const [a, b] = [first.split("\n"), second.split("\n")]
  const at = a.findIndex((line, i) => line !== b[i])
  const line = at < 0 ? a.length : at
  return [`two runs of analyze over the same corpus differ in line ${line + 1}: ${txt((a[line] ?? "(no line)").slice(0, 200))} and ${txt((b[line] ?? "(no line)").slice(0, 200))}`]
}

/** The corpus pipeline in a temporary directory; returns the combined-report path's violations. */
function gateCorpus(twice) {
  const tmp = mkdtempSync(path.join(tmpdir(), "tsl-report-claims-"))
  try {
    const steps = [
      ["verify", ["verify", "--gate", "--report", `${tmp}/verify.json`], [0]],
      ["analyze", ["analyze", "--out", `${tmp}/smt.json`], [0]],
      ...(twice ? [["analyze", ["analyze", "--out", `${tmp}/smt-again.json`], [0]]] : []),
      ["drt", ["drt", "--profile", "pr", "--out", `${tmp}/drt`], [0]],
      // extract exits 1 when the front end refuses declarations (the corpus has refusals); 2 is a refused project
      ["extract", ["extract", "--project", "fixtures/tsconfig.json", "--out", `${tmp}/tsir`], [0, 1]],
      [
        "report",
        ["report", "--verify", `${tmp}/verify.json`, "--smt", `${tmp}/smt.json`, "--drt", `${tmp}/drt/pr.json`, "--divergences", `${tmp}/drt/divergences.json`, "--out", `${tmp}/claims.json`],
        // 1 is a failing verdict: the document is written and the checks below print its reasons
        [0, 1],
      ],
    ]
    for (const [name, args, ok] of steps) {
      const r = cli(args)
      if (!ok.includes(r.code)) {
        process.stderr.write(r.text)
        say(`FAIL: ts-lean ${name} exited ${r.code} (the combined report cannot be built; nothing is skipped)`)
        return Math.max(1, r.code)
      }
    }
    const doc = readDoc(`${tmp}/claims.json`)
    if (doc === undefined) return 1
    const violations = checkCorpusClaims(doc)
    const fresh = readTsirGoldens(`${tmp}/tsir`).modules.map((m) => ({ path: m.path, tsirHash: moduleHash(m) }))
    pushAll(violations, freshHashViolations(doc, fresh))
    pushAll(violations, rowViolations(doc, readDoc(`${tmp}/verify.json`)))
    pushAll(violations, uncomparedViolations(readDoc(`${tmp}/smt.json`)))
    if (twice) pushAll(violations, repeatViolations(readFileSync(`${tmp}/smt.json`, "utf8"), readFileSync(`${tmp}/smt-again.json`, "utf8")))
    const recorded = Array.isArray(doc.modules) ? doc.modules : []
    const code = finish(violations)
    if (code === 0) console.log(`check-report-claims: ok (${doc.declarations.length} declarations, ${recorded.length} module hashes re-derived from a fresh extraction, ${CORPUS_INTENDED_REFUTATIONS.size} intended refutation(s) REFUTED and confirmed: ${[...CORPUS_INTENDED_REFUTATIONS.keys()].join(", ")})`)
    return code
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

export function main(argv) {
  const twice = argv[0] === "--twice"
  if (argv.length > 1 || (argv[0]?.startsWith("--") && !twice)) {
    say("usage: node scripts/check-report-claims.mjs [<tsl-claims.json> | --twice]")
    return 2
  }
  if (argv.length === 0 || twice) return gateCorpus(twice)
  const doc = readDoc(argv[0])
  if (doc === undefined) return 1
  const code = finish(checkClaims(doc))
  if (code === 0) console.log(`check-report-claims: ok (${argv[0]}; the module hashes were NOT re-derived: a document alone cannot recompute a TSIR hash, run the gate without an argument for that)`)
  return code
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))

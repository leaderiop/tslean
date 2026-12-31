/**
 * The score of D-32 in the generality census (T-P6-320): the pure half. It gives each declaration of a library its level, with the census's own
 * comparison with Node in place of the one that `ts-lean verify` does not have for a project, and counts them through the one `runningScore`.
 */
import { levelsOf } from "../../packages/cli/src/levels.ts"
import { combineScores, outcomeDeclarations, runningScore, runningScoreLine, scoreValidity, shareText } from "../../packages/cli/src/tsl-c3.ts"

/** Where D-32 asks for a share of the rows, each library on its own, and where for a share of the whole corpus. */
export const FLOORS = Object.freeze({ "std-semver@f834d02": 0.6, "tempo@e80e7f2": 0.6 })
export const TARGET = 0.6

/** What a verdict of the comparison says of a declaration, as a report says it. */
function comparisonOf(verdict) {
  if (verdict.verdict === "equal") return { compared: "itself", by: null, reason: null }
  return { compared: verdict.verdict === "different" ? "refuted" : "never", by: null, reason: `${verdict.verdict}${verdict.reason === undefined ? "" : `: ${verdict.reason}`}` }
}

/**
 * The score of one measured library. `againstNode`: what `againstNodeOf` says of it. `score: null` when one of the two was not run. The line that
 * `ts-lean verify` printed must be the score of the levels in its own report, over the declarations of the census; `verifyPrintedScore` holds it when
 * it is not (`null`: no such line), and the census then fails. `validity`: what the score is worth, as far as the committed files know it; each score
 * of `census.json` has it.
 */
export function scoreOf(lib, againstNode, validity) {
  if (lib.verify === undefined || lib.verify === null) return { score: null }
  const rows = lib.verify.declarations
  const declarations = outcomeDeclarations(lib.outcomes, rows)
  const count = (levels, compared) => runningScore(declarations, lib, (id) => levels.get(id)?.reached, compared)
  const expected = `verify: ${runningScoreLine(count(new Map(rows.map((r) => [r.id, r.level])), false), validity)}`
  const printed = lib.verify.printedScore ?? null
  const disagrees = printed === expected ? {} : { verifyPrintedScore: printed, verifyExpectedScore: expected }
  if (againstNode === null) return { score: null, ...disagrees }
  const verdicts = new Map(againstNode.declarations.map((d) => [d.id, d]))
  const levels = levelsOf(rows.map((r) => (verdicts.has(r.id) ? { ...r, node: comparisonOf(verdicts.get(r.id)) } : r)))
  return { score: { validity, ...count(levels, true) }, ...disagrees }
}

/** The score over the scored libraries, or `null` when none has one. */
export const totalScore = (libraries, validity) => {
  const parts = libraries.filter((l) => l.problem === null && l.score !== null).map((l) => l.score)
  return parts.length === 0 ? null : { validity, ...combineScores(parts) }
}

/** The hard failures of the score. */
export function scoreViolations(census) {
  return census.libraries.flatMap((l) => (l.verifyExpectedScore === undefined ? [] : [`${l.name}: ts-lean verify prints ${l.verifyPrintedScore === null ? "no line of the score" : JSON.stringify(l.verifyPrintedScore)}, but the census counts ${JSON.stringify(l.verifyExpectedScore)}: the one definition must give one number (D-32)`]))
}

const pct = (r) => `${(r * 100).toFixed(2)} %`

/** The score as the census prints it, with the libraries that it could not count. */
export function scoreLine(census, validity) {
  const total = census.summary.score
  if (total === null) return "TSL-C3 (D-32): not measured"
  const missing = census.libraries.filter((l) => l.problem !== null || l.score === null).map((l) => l.name)
  return `${runningScoreLine(total, validity)}${missing.length === 0 ? "" : `; NOT COUNTED: ${missing.join(", ")}`}`
}

/** The section of `report.md`, rendered from the census document alone. What the plan says is not in it: a task is filed without a new census. */
export function renderScore(census) {
  const validity = scoreValidity(census.expectedFailures, null)
  const out = [`**${scoreLine(census, validity)}.**`, ""]
  out.push("| Library | Rows | Class members | L0 | L1 | L2 | L3 | L4 | L5 | TSL-C3 (D-32) | Floor at the P11 exit |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|")
  for (const l of census.libraries) {
    if (l.problem !== null || l.score === null) continue
    const s = l.score
    const floor = FLOORS[l.name]
    out.push(`| ${l.name} | ${s.rows} | ${s.members} | ${Object.values(s.levels).join(" | ")} | ${shareText(s, validity)} | ${floor === undefined ? "none" : `${pct(floor)}: ${s.rate >= floor ? "reached" : "not reached"}`} |`)
  }
  out.push("", `A row is a function, a constant or a member that its class writes itself; a generic function is one row, at the lowest level of its instances. The levels are those of EL-COMP-013 §2.4 with the comparison with Node of this census (the definition: \`.plan/KPI-GATES.md\` § "TSL-C3 counting definition (D-32)"). The members of a refused class are rows at L0. An inherited member, a re-export and a type are no rows. The P14 exit asks for ${pct(TARGET)} of all rows.`)
  return out
}

import { readFileSync } from "node:fs"
import path from "node:path"
import { modulesNotCompared, wasCompared } from "../../packages/drt/src/report.ts"

/** T-P6-411 (EL-COMP-009 §8.6, TSL-S3): how much of the corpus was never compared with Node, held to one committed file.
 *
 * No divergence in a function that never ran is no agreement, so each number has a ceiling. A higher number fails: something
 * that was compared no longer is. A lower one fails too, until the file is lowered in the same commit, so that what was won
 * cannot be lost again unseen. The functions and the modules are held by name, or one won would hide one lost. Steps 80 and
 * 86 read it. */
export const CEILINGS = ".reports/tsl/drt/ceilings.json"
export const CEILINGS_FORMAT = "tsl-drt-ceilings/1"

/** What each ceiling counts, as the message says it. */
export const COUNTED = {
  exportedFunctionsNotCompared: "exported functions not compared",
  modulesWithNothingCompared: "modules with nothing compared",
  mutantsNotCompared: "mutants not compared",
  mutantsOutsideOnly: "mutants seen only as cases without an answer",
  mutantsUnreachable: "mutants of a definition that the corpus does not use",
}

/** The names in a DRT report, sorted: the exported functions and the modules without a comparison. */
export const countsOfDrt = (report) => ({
  exportedFunctionsNotCompared: [...report.functions.filter((f) => !wasCompared(f)), ...report.notRun.filter((n) => n.exported)].map((f) => f.key).sort(),
  modulesWithNothingCompared: modulesNotCompared(report),
})

/** The numbers of a mutation report: each is of mutants that no comparison caught. */
export const countsOfMutation = (report) => ({
  mutantsNotCompared: report.totals.uncompared,
  mutantsOutsideOnly: report.totals.outsideOnly,
  mutantsUnreachable: report.totals.unreachable,
})

/** The ceilings that are names, not a number. */
const NAMED = ["exportedFunctionsNotCompared", "modulesWithNothingCompared"]
const isListOfNames = (v) => Array.isArray(v) && v.every((name, i) => typeof name === "string" && (i === 0 || v[i - 1] < name))

/** The problem of a ceilings document, or null: the format, and for each of {@link COUNTED} its names or a natural number, nothing else. */
function malformed(doc) {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) return "is no object"
  if (doc.format !== CEILINGS_FORMAT) return `has the format ${JSON.stringify(doc.format)}, not ${CEILINGS_FORMAT}`
  const names = Object.keys(COUNTED)
  const unknown = Object.keys(doc).find((key) => key !== "format" && !names.includes(key))
  if (unknown !== undefined) return `has an unknown field ${unknown}`
  const list = NAMED.find((name) => !isListOfNames(doc[name]))
  if (list !== undefined) return `gives no sorted list of names, each once, for ${list}`
  const bad = names.find((name) => !NAMED.includes(name) && !Number.isSafeInteger(doc[name]) || doc[name] < 0)
  return bad === undefined ? null : `gives no natural number for ${bad}`
}

/** `counts` against the ceilings of `root`: `{ ok, lines }`, a line for each count. A missing or malformed file is not ok. */
export function checkCeilings(root, counts) {
  let doc
  try {
    doc = JSON.parse(readFileSync(path.join(root, CEILINGS), "utf8"))
  } catch (error) {
    return { ok: false, lines: [`${CEILINGS} cannot be read: ${error.message}`] }
  }
  const problem = malformed(doc)
  if (problem !== null) return { ok: false, lines: [`${CEILINGS} ${problem}`] }
  let ok = true
  const lines = Object.entries(counts).map(([name, count]) => {
    const ceiling = doc[name]
    if (NAMED.includes(name)) {
      const lost = count.filter((one) => !ceiling.includes(one))
      const won = ceiling.filter((one) => !count.includes(one))
      if (lost.length === 0 && won.length === 0) return `${count.length} ${COUNTED[name]}, those of ${CEILINGS}`
      ok = false
      return [
        `${count.length} ${COUNTED[name]}, not those of ${CEILINGS}`,
        ...(lost.length === 0 ? [] : [`  not named there (compared before, or new): ${lost.join(", ")}`]),
        ...(won.length === 0 ? [] : [`  named there, but compared now or gone; take them out of ${name} in the same commit: ${won.join(", ")}`]),
      ].join("\n")
    }
    if (count === ceiling) return `${count} ${COUNTED[name]}, as ${CEILINGS} says`
    ok = false
    return count > ceiling
      ? `${count} ${COUNTED[name]}, more than the ${ceiling} of ${CEILINGS}: something that was compared with Node, or caught, no longer is`
      : `${count} ${COUNTED[name]}, fewer than the ${ceiling} of ${CEILINGS}: write ${name}: ${count} there in the same commit`
  })
  return { ok, lines }
}

/** Print the check of `counts`; 0 when each is its ceiling, 1 otherwise. */
export function reportCeilings(root, counts) {
  const { ok, lines } = checkCeilings(root, counts)
  for (const line of lines) (ok ? console.log : console.error)(`drt ceilings: ${line}`)
  return ok ? 0 : 1
}

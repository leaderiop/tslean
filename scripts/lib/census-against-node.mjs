/**
 * How much of the end-to-end number was compared with Node (T-P6-314, EL-COMP-009 §8.8): the pure half. It joins the end-to-end values of a
 * library (H-15, `tsl-c3.ts`) with the verdicts of `compareProjectWithNode`, counts functions and constants apart, and renders both.
 */
import { idModule, idName } from "../../packages/tsir/src/ids.ts"
import { isEndToEnd, outcomeDeclarations } from "../../packages/cli/src/tsl-c3.ts"

/**
 * How many end-to-end values of each scored library are compared with Node and equal. The census fails when a library has fewer, and also
 * when it has more: the number here is then raised with the change that did it, so what is won cannot be lost unseen. Lowering one needs
 * a reason in the change that does it.
 */
export const COMPARED_WITH_NODE = Object.freeze({
  "std-semver@f834d02": { functions: 10, constants: 16 },
  "tempo@e80e7f2": { functions: 49, constants: 8 },
  "zod@ca42965": { functions: 4, constants: 2 },
})

const KINDS = [["function", "functions"], ["constant", "constants"]]
const VERDICTS = [["equal", "equal"], ["threw", "onlyThrew"], ["different", "different"], ["outside", "outside"], ["not-run", "notRun"]]
const NOTHING = { cases: 0, returned: 0, threw: 0, outside: {}, differing: 0 }

/**
 * The comparison of one measured library, over its end-to-end values. `againstNode: null` when it was not run. A value that the comparison
 * does not know is `not-run`, never left out.
 */
export function againstNodeOf(lib) {
  if (lib.againstNode === undefined || lib.againstNode === null || lib.verify === undefined || lib.verify === null) return { againstNode: null }
  const { seed, casesPerFunction, tests, trouble } = lib.againstNode
  const known = new Map(lib.againstNode.declarations.map((d) => [d.id, d]))
  const kinds = new Map((lib.translation ?? []).map((t) => [t.id, t.kind === "function" ? "function" : "constant"]))
  const values = outcomeDeclarations(lib.outcomes, lib.verify.declarations).filter((d) => d.id.startsWith("v:") && isEndToEnd(d))
  const declarations = values
    .map(({ id }) => known.get(id) ?? { id, kind: kinds.get(id) ?? "constant", verdict: "not-run", ...NOTHING, reason: "the comparison has no entry for it" })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const counts = Object.fromEntries(
    KINDS.map(([kind, name]) => {
      const of = declarations.filter((d) => d.kind === kind)
      return [name, { endToEnd: of.length, ...Object.fromEntries(VERDICTS.map(([verdict, key]) => [key, of.filter((d) => d.verdict === verdict).length])) }]
    }),
  )
  return { againstNode: { seed, casesPerFunction, tests, ...counts, trouble, declarations } }
}

const measured = (census) => census.libraries.filter((l) => l.problem === null)

/** The hard failures of the comparison; the census exits 1 on any.
 * @param {any} census @param {Readonly<Record<string, { readonly functions: number, readonly constants: number }>>} [expected] */
export function againstNodeViolations(census, expected = COMPARED_WITH_NODE) {
  const out = []
  for (const l of measured(census)) {
    // Without an end-to-end count there is nothing to compare, and the census says that already.
    if (l.tslC3 === null) continue
    const run = l.againstNode
    if (run === null) {
      out.push(`${l.name}: not compared with Node (scripts/tsl-census-against-node.mjs gave no result)`)
      continue
    }
    for (const t of run.trouble) out.push(`${l.name}: compared with Node: ${t}`)
    for (const d of run.declarations) if (d.verdict === "different") out.push(`${l.name}: ${d.id} differs from Node in ${d.differing} of ${d.cases} cases; ${d.reason}`)
  }
  // Over the names that are expected: a library that is refused, not there or not compared has none.
  for (const [library, wanted] of Object.entries(expected)) {
    if (!census.groups.scored.includes(library)) continue
    const run = measured(census).find((l) => l.name === library)?.againstNode ?? null
    for (const [, name] of KINDS) {
      const equal = run === null ? 0 : run[name].equal
      if (equal < wanted[name]) out.push(`${library}: ${equal} ${name} compared with Node and equal, and it was ${wanted[name]} (COMPARED_WITH_NODE)`)
      if (equal > wanted[name]) out.push(`${library}: ${equal} ${name} compared with Node and equal: raise COMPARED_WITH_NODE from ${wanted[name]}, so that it cannot fall unseen`)
    }
  }
  return out
}

const sumOf = (census, name, key) => measured(census).reduce((n, l) => n + (l.againstNode?.[name][key] ?? 0), 0)

const comparedFunctions = (l) => (l.againstNode?.declarations ?? []).filter((d) => d.kind === "function" && d.verdict === "equal")

/** The sentence that stands beside the end-to-end number. */
export function againstNodeLine(census) {
  const both = (key) => sumOf(census, "functions", key) + sumOf(census, "constants", key)
  const of = (name) => `${sumOf(census, name, "equal")} of ${sumOf(census, name, "endToEnd")} ${name}`
  const ran = measured(census).flatMap(comparedFunctions)
  const cases = (key) => ran.reduce((n, d) => n + d[key], 0)
  return `compared with Node: ${both("equal")} of the ${both("endToEnd")} values end to end (${of("functions")}, ${of("constants")}); the functions among them gave an equal value in ${cases("returned")} of ${cases("cases")} cases; ${both("different")} differ, ${both("onlyThrew")} only threw, ${both("outside")} ran with every case outside the model, ${both("notRun")} were not run`
}

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ")
const short = (id) => `\`${cell(`${idModule(id)}#${idName(id)}`)}\``

/** `against-node.md`, rendered from the census document alone. */
export function renderAgainstNode(census) {
  const out = ["# The end-to-end values compared with Node", ""]
  out.push(`> Generated by \`node scripts/tsl-census.mjs --corpus generality\` (${census.censusVersion}); do not edit. Data: [census.json](census.json). Checked by \`--check\`.`, "")
  out.push(`**${againstNodeLine(census)}.**`, "")
  out.push("A value is *equal* when at least one case gave a value in Node and in Lean and no case differs. That is a comparison of the cases in the tables below, and no proof. A function that *threw* in every case that the model decides is counted apart: nothing says what it does when it does not throw. *Outside* means that it ran and the model says of every case that it cannot decide it. A type has nothing to run and is not in these counts (EL-COMP-009 §8.8).", "")
  out.push("*Own calls* are the arguments that the library's own tests give the function, directly or through another function of the library, beside the drawn ones: how many of them gave an equal value, of how many.", "")
  out.push("| Library | Functions end to end | equal | threw | different | outside | not run | Constants end to end | equal | threw | different | outside | not run |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
  const numbers = (c) => [c.endToEnd, c.equal, c.onlyThrew, c.different, c.outside, c.notRun].join(" | ")
  for (const l of measured(census)) out.push(l.againstNode === null ? `| ${cell(l.name)} | not compared | | | | | | | | | | | |` : `| ${cell(l.name)} | ${numbers(l.againstNode.functions)} | ${numbers(l.againstNode.constants)} |`)
  out.push("")
  for (const l of measured(census)) {
    if (l.againstNode === null) continue
    const { declarations, casesPerFunction, tests } = l.againstNode
    out.push(`## ${l.name}`, "", `At most ${casesPerFunction} drawn cases for each function with parameters, and the calls of ${tests.files} test files of the library.`, "")
    if (tests.unread.length > 0) out.push(`Test files that could not be loaded to their end: ${tests.unread.map((f) => `\`${cell(f)}\``).join(", ")}.`, "")
    const fewest = comparedFunctions(l).sort((a, b) => a.returned - b.returned || (a.id < b.id ? -1 : 1)).slice(0, 5)
    if (fewest.length > 0) out.push(`Compared on the fewest values: ${fewest.map((d) => `${short(d.id)} (${d.returned} of ${d.cases})`).join(", ")}.`, "")
    const ran = declarations.filter((d) => d.kind === "function" && d.verdict !== "not-run")
    if (ran.length > 0) {
      out.push("| Function | Verdict | Cases | Gave an equal value | Own calls | Both threw the same | Differing | Outside the model |", "|---|---|---:|---:|---:|---:|---:|---|")
      for (const d of ran) out.push(`| ${short(d.id)} | ${d.verdict} | ${d.cases} | ${d.returned} | ${d.own === undefined ? "none" : `${d.own.returned} of ${d.own.cases}`} | ${d.threw} | ${d.differing} | ${Object.entries(d.outside).map(([reason, n]) => `${cell(reason)}: ${n}`).join("; ") || "0"} |`)
      out.push("")
    }
    const constants = declarations.filter((d) => d.kind === "constant" && d.verdict !== "not-run")
    if (constants.length > 0) out.push(`Constants, one case each: ${constants.map((d) => (d.verdict === "equal" ? short(d.id) : `${short(d.id)} (${d.verdict})`)).join(", ")}.`, "")
    const byReason = new Map()
    for (const d of declarations) if (d.verdict === "not-run") byReason.set(d.reason, [...(byReason.get(d.reason) ?? []), d.id])
    if (byReason.size > 0) {
      out.push("Not run:", "")
      for (const [reason, ids] of [...byReason].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))) out.push(`- **${ids.length}**, ${cell(reason)}: ${ids.map(short).join(", ")}`)
      out.push("")
    }
  }
  return out.join("\n")
}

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
  "std-semver@f834d02": { functions: 8, constants: 16 },
  "tempo@e80e7f2": { functions: 48, constants: 8 },
  "zod@ca42965": { functions: 5, constants: 2 },
})

const KINDS = [["function", "functions"], ["constant", "constants"]]
const VERDICTS = [["equal", "equal"], ["weak", "weak"], ["threw", "onlyThrew"], ["different", "different"], ["outside", "outside"], ["not-run", "notRun"]]
/** Fewer equal values than this, in any zone that was run, and a function is only weakly compared (EL-COMP-009 §8.8 says why this many). */
export const ENOUGH_VALUES = 30
const NOTHING = { cases: 0, returned: 0, threw: 0, outside: {}, differing: 0 }

/** One value over the runs in every zone: the worst verdict of them, and `weak` when a run gave too few equal values, or one answer in all of them. A function with one case has no parameters. */
function overZones(inUtc, zones) {
  const runs = [{ name: "UTC", d: inUtc }, ...zones]
  const worst = ["different", "not-run", "outside", "threw"].map((verdict) => runs.find((r) => r.d.verdict === verdict)).find((r) => r !== undefined)
  const enough = (d) => d.kind === "constant" || d.cases === 1 || (d.returned >= ENOUGH_VALUES && (d.oneValued === true || d.answers >= 2))
  const verdict = worst?.d.verdict ?? (runs.every((r) => enough(r.d)) ? "equal" : "weak")
  const reason = worst?.d.reason === undefined ? {} : { reason: worst.name === "UTC" ? worst.d.reason : `in ${worst.name}: ${worst.d.reason}` }
  const { reason: _, ...counts } = inUtc
  const inZones = zones.map(({ name, d: { cases, returned, threw, outside, differing, answers } }) => [name, { cases, returned, threw, outside, differing, ...(answers === undefined ? {} : { answers }) }])
  return { ...counts, verdict, ...reason, ...(inZones.length === 0 ? {} : { inZones: Object.fromEntries(inZones) }) }
}

/**
 * The comparison of one measured library, over its end-to-end values. `againstNode: null` when it was not run. A value that the comparison
 * does not know is `not-run`, never left out.
 */
export function againstNodeOf(lib) {
  if (lib.againstNode === undefined || lib.againstNode === null || lib.verify === undefined || lib.verify === null) return { againstNode: null }
  const { seed, casesPerFunction, tests, readsLocalTime, zones } = lib.againstNode
  const trouble = [...lib.againstNode.trouble, ...zones.flatMap((z) => z.trouble.map((t) => `in ${z.name}: ${t}`))]
  const known = new Map(lib.againstNode.declarations.map((d) => [d.id, d]))
  const inZones = zones.map((z) => ({ name: z.name, known: new Map(z.declarations.map((d) => [d.id, d])) }))
  const missing = (id, kind) => ({ id, kind, verdict: "not-run", ...NOTHING, reason: "the comparison has no entry for it" })
  const kinds = new Map((lib.translation ?? []).map((t) => [t.id, t.kind === "function" ? "function" : "constant"]))
  const values = outcomeDeclarations(lib.outcomes, lib.verify.declarations).filter((d) => d.id.startsWith("v:") && isEndToEnd(d))
  const declarations = values
    .map(({ id }) => {
      const d = known.get(id) ?? missing(id, kinds.get(id) ?? "constant")
      return overZones(d, inZones.map((z) => ({ name: z.name, d: z.known.get(id) ?? missing(id, d.kind) })))
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const counts = Object.fromEntries(
    KINDS.map(([kind, name]) => {
      const of = declarations.filter((d) => d.kind === kind)
      return [name, { endToEnd: of.length, ...Object.fromEntries(VERDICTS.map(([verdict, key]) => [key, of.filter((d) => d.verdict === verdict).length])) }]
    }),
  )
  return { againstNode: { seed, casesPerFunction, readsLocalTime, zones: ["UTC", ...zones.map((z) => z.name)], tests, ...counts, trouble, declarations } }
}

const outsideOf = (c) => Object.values(c.outside).reduce((n, x) => n + x, 0)
const casesIn = (d, zone) => (zone === "UTC" ? d : d.inZones[zone])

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
    for (const d of run.declarations) {
      const runs = run.zones.map((zone) => ({ zone, c: casesIn(d, zone) }))
      if (d.verdict === "different") out.push(`${l.name}: ${d.id} differs from Node in ${runs.map(({ zone, c }) => `${c.differing} of ${c.cases} cases in ${zone}`).join(", ")}; ${d.reason}`)
      for (const { zone, c } of runs) if (c.returned + c.threw + outsideOf(c) + c.differing !== c.cases) out.push(`${l.name}: ${d.id}: the ${c.cases} cases in ${zone} are not all told`)
    }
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
  const inexact = measured(census).flatMap((l) => l.againstNode?.declarations ?? []).reduce((n, d) => n + (d.own?.inexact ?? 0), 0)
  const left = measured(census).flatMap((l) => l.againstNode?.declarations ?? []).reduce((n, d) => n + Object.values(d.own?.left ?? {}).reduce((m, x) => m + x, 0), 0)
  const cases = (count) => ran.reduce((n, d) => n + count(d), 0)
  return `compared with Node: ${both("equal")} of the ${both("endToEnd")} values end to end (${of("functions")}, ${of("constants")}); of the ${cases((d) => d.cases)} cases of these functions in UTC, ${cases((d) => d.returned)} gave an equal value, in ${cases((d) => d.threw)} both sides threw the same, and ${cases(outsideOf)} are outside the model; ${both("weak")} weakly compared (fewer than ${ENOUGH_VALUES} equal values, or one answer in all of them), ${both("different")} differ, ${both("onlyThrew")} only threw, ${both("outside")} ran with every case outside the model, ${both("notRun")} were not run${left === 0 ? "" : `; ${left} calls of the libraries' own tests were not compared (the table says why)`}${inexact === 0 ? "" : `; ${inexact} of their calls were compared on a copy that is not exactly the input`}`
}

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ")
const leftOut = ({ same = 0, inexact = 0, left = {} }) => (same === 0 ? "" : `; ${same} equal to another case`) + (inexact === 0 ? "" : `; ${inexact} of these compared on a copy that is not exactly the input`) + Object.entries(left).map(([reason, n]) => `; ${n} left out: ${cell(reason)}`).join("")
const short = (id) => `\`${cell(`${idModule(id)}#${idName(id)}`)}\``

/** `against-node.md`, rendered from the census document alone. */
export function renderAgainstNode(census) {
  const out = ["# The end-to-end values compared with Node", ""]
  out.push(`> Generated by \`node scripts/tsl-census.mjs --corpus generality\` (${census.censusVersion}); do not edit. Data: [census.json](census.json). Checked by \`--check\`.`, "")
  out.push(`**${againstNodeLine(census)}.**`, "")
  out.push(`A value is *equal* when at least ${ENOUGH_VALUES} cases gave a value in Node and in Lean, in every zone that was run, no case differs, and these cases did not all give one and the same answer (unless the result type has one value only); a constant, and a function without parameters, has one case only. Otherwise it is *weak*, and not counted as compared. That is a comparison of the cases in the tables below, and no proof. A function that *threw* in every case that the model decides is counted apart: nothing says what it does when it does not throw. *Outside* means that it ran and the model says of every case that it cannot decide it. A type has nothing to run and is not in these counts (EL-COMP-009 §8.8).`, "")
  out.push("*Own calls* are the arguments that the library's own tests give the function, directly or through another function of the library, beside the drawn ones: how many of them gave an equal value, of how many. A call that is *left out* was recorded and not compared, for the reason that stands there. A call is given to both sides as Node copies it. The copy drops the class of an object, its symbol keys, hidden properties and accessors, the fields of an error, and that an object cannot be changed; such a call is *compared on a copy that is not exactly the input*.", "")
  out.push("| Library | Functions end to end | equal | weak | threw | different | outside | not run | Constants end to end | equal | weak | threw | different | outside | not run |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
  const numbers = (c) => [c.endToEnd, c.equal, c.weak, c.onlyThrew, c.different, c.outside, c.notRun].join(" | ")
  for (const l of measured(census)) out.push(l.againstNode === null ? `| ${cell(l.name)} | not compared | | | | | | | | | | | | | |` : `| ${cell(l.name)} | ${numbers(l.againstNode.functions)} | ${numbers(l.againstNode.constants)} |`)
  out.push("", "The cases of the functions that are *equal*, in each zone that was run:", "")
  out.push("| Library | Zone | Functions | Cases | Gave an equal value | Both threw the same | Outside the model |", "|---|---|---:|---:|---:|---:|---:|")
  for (const l of measured(census)) {
    const ran = comparedFunctions(l)
    for (const zone of l.againstNode?.zones ?? []) {
      const sum = (count) => ran.reduce((n, d) => n + count(casesIn(d, zone)), 0)
      out.push(`| ${cell(l.name)} | ${zone} | ${ran.length} | ${sum((c) => c.cases)} | ${sum((c) => c.returned)} | ${sum((c) => c.threw)} | ${sum(outsideOf)} |`)
    }
  }
  out.push("", "Node and the model run in the same zone, which is one of those named: what is said here holds for them and for no other zone. A library that reads no local time was run in UTC only, since its zone cannot matter. What a program asks of the locale (`localeCompare`, `Intl`) has no model, so such a case is outside it and never among the equal ones.", "")
  for (const l of measured(census)) {
    if (l.againstNode === null) continue
    const { declarations, casesPerFunction, tests, readsLocalTime, zones } = l.againstNode
    out.push(`## ${l.name}`, "", `At most ${casesPerFunction} drawn cases for each function with parameters, and the calls of ${tests.files} test files of the library. ${readsLocalTime ? `It reads local time: run in ${zones.join(", ")}. The table gives UTC, and the equal values in the others.` : "It reads no local time."}`, "")
    if (tests.unread.length > 0) out.push(`Test files that could not be loaded to their end: ${tests.unread.map((f) => `\`${cell(f)}\``).join(", ")}.`, "")
    if (tests.standIns.length > 0) out.push(`For these modules the tests got a stand-in, and a call that holds it is no call of a user: ${tests.standIns.map((name) => `\`${cell(name)}\``).join(", ")}. Functions handed to the test framework that ended with an error, some as the test wants it: ${tests.stopped}. What they would have called after it is not known.`, "")
    const drawnOnly = comparedFunctions(l).filter((d) => (d.own?.cases ?? 0) + (d.own?.same ?? 0) === 0)
    if (drawnOnly.length > 0) out.push(`Equal on drawn values only, since no call of the library's own tests could be compared: ${drawnOnly.map((d) => `${short(d.id)} (${d.own?.left === undefined ? "no test calls it" : "every call was left out"})`).join(", ")}.`, "")
    const others = zones.slice(1)
    const fewest = comparedFunctions(l).sort((a, b) => a.returned - b.returned || (a.id < b.id ? -1 : 1)).slice(0, 5)
    if (fewest.length > 0) out.push(`Compared on the fewest values: ${fewest.map((d) => `${short(d.id)} (${d.returned} of ${d.cases})`).join(", ")}.`, "")
    const ran = declarations.filter((d) => d.kind === "function" && d.verdict !== "not-run")
    if (ran.length > 0) {
      out.push(`| Function | Verdict | Cases | Gave an equal value | Different answers | Own calls | Both threw the same | Differing | Outside the model |${others.map((z) => ` Equal values in ${z} | Different answers there |`).join("")}`, `|---|---|---:|---:|---:|---:|---:|---:|---|${others.map(() => "---:|---:|").join("")}`)
      for (const d of ran) out.push(`| ${short(d.id)} | ${d.verdict} | ${d.cases} | ${d.returned} | ${d.answers ?? "not counted"}${d.oneValued ? " (its type has no other)" : ""} | ${d.own === undefined ? "none" : `${d.own.returned} of ${d.own.cases}${leftOut(d.own)}`} | ${d.threw} | ${d.differing} | ${Object.entries(d.outside).map(([reason, n]) => `${cell(reason)}: ${n}`).join("; ") || "0"} |${others.map((z) => ` ${d.inZones[z].returned} of ${d.inZones[z].cases} | ${d.inZones[z].answers ?? "not counted"} |`).join("")}`)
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

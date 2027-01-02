/** What a report of `verify` is worth against rows.mjs: pure, so tests/gate0-rows.test.ts shows each way in which a line is red without a run of the study. */

/** Errors of ts-lean itself that arrive as the refusal of one declaration: the lowering failed, the translator failed. They say nothing of the program. */
const DEFECT = /\bTSL-E(?:241|599)\b|ts-lean internal error/
/** Refusals of a project that is not set up: a type error, options, paths, unchecked JavaScript. Ours are set up, so the checkout or the machine is broken. */
const SETUP = new Set(["TSL-E001", "TSL-E002", "TSL-E003", "TSL-E005", "TSL-E007", "TSL-E008"])

/** @param {string} text */
export const isDefect = (text) => DEFECT.test(text)

/** @typedef {{ status: string, codes?: readonly string[] }} Stage
 *  @typedef {{ id: string, extraction: Stage, translation?: Stage | null }} Declaration
 *  @typedef {{ name: string, status: string, assumptions: readonly string[], boundaries: readonly string[] }} Theorem
 *  @typedef {{ step: string, status: string, failures: readonly { message: string, theorem?: string | null }[] }} Step
 *  @typedef {{ verdict: string, steps: readonly Step[], assumptions: readonly { id: string, statement: string }[], declarations: readonly Declaration[], theorems: readonly Theorem[] }} Report
 *  @typedef {{ set: string, decl: string, zone?: string }} Value
 *  @typedef {{ OPEN?: readonly { id: string, project: string, theorem: string, decl: string, words: RegExp, value?: Value }[],
 *   NAMED?: readonly { project: string, theorem: string, by: RegExp, words?: RegExp }[], REFUSED?: readonly { project: string, decl: string }[],
 *   TURNED_DOWN?: Readonly<Record<string, { why: string, step: string, words: RegExp }>> }} Rows
 *  @typedef {{ ok: boolean, text: string }} Line */

/** @param {Declaration} d */
const codesOf = (d) => [...d.extraction.codes ?? [], ...d.translation?.codes ?? []]

/** The errors of ts-lean itself that a report has, one line for each. @param {Report} report @returns {string[]} */
export const defectsIn = (report) => [
  ...report.declarations.filter((d) => codesOf(d).some(isDefect)).map((d) => `${d.id} ${codesOf(d).join(" ")}`),
  ...report.steps.flatMap((s) => s.failures).filter((f) => isDefect(f.message)).map((f) => f.message.slice(0, 200)),
]

/** The codes for which a declaration is refused, by itself or with its whole project; nothing where it is accepted, or is gone for another reason.
 *  A project is refused for a declaration only by an error in the file of that declaration. @param {Report} report @param {string} id @returns {string | undefined} */
export const refusedIn = (report, id) => {
  const d = report.declarations.find((x) => x.id === id)
  if (d !== undefined) {
    const codes = codesOf(d)
    const refused = d.extraction.status === "refused" || d.translation?.status === "refused"
    return refused && codes.length > 0 && !codes.some(isDefect) ? codes.join(" ") : undefined
  }
  const extract = report.steps.find((s) => s.step === "extract")
  if (report.declarations.length > 0 || extract?.status !== "fail") return undefined
  const file = id.slice(2).split("#")[0]
  const codes = extract.failures.flatMap((f) => {
    const [, at, code] = /^(.+?):\d+:\d+: (TSL-E\d+) /.exec(f.message) ?? []
    return at === file && code !== undefined ? [code] : []
  })
  return codes.length > 0 && !codes.some((c) => SETUP.has(c) || isDefect(c)) ? `the project, ${[...new Set(codes)].join(" ")}` : undefined
}

/** Why there is no theorem in a report whose proof file does not build: the first error of each theorem that has one. Nothing where the file builds.
 *  @param {Report} report @returns {string | undefined} */
const unbuilt = (report) => {
  const build = report.steps.find((s) => s.step === "build")
  if (build?.status !== "fail") return undefined
  const first = new Map(build.failures.map((f) => [f.theorem ?? "", f.message]).reverse())
  const why = [...first].reverse().map(([theorem, message]) => `${theorem === "" ? "" : `${theorem}: `}${message}`).join("; ")
  return `its proof file does not build because of ${why === "" ? "nothing that the report says" : why.slice(0, 300)}`
}

/** @param {{ name: string, report: Report, rows: Rows, compare: (value: Value) => { verdict: string, returned: number } | undefined }} given
 *  @returns {Line[]} */
export const judge = ({ name, report, rows, compare }) => {
  /** @type {Line[]} */
  const lines = []
  /** @param {boolean} ok @param {string} text */
  const say = (ok, text) => { lines.push({ ok, text: `${name}: ${text}` }) }
  /** @param {{ project: string }} row */
  const here = (row) => row.project === name
  /** @param {string} theorem */
  const of = (theorem) => report.theorems.find((t) => t.name === `P.${theorem}`)
  /** @param {Theorem} t @param {RegExp} words */
  const says = (t, words) => report.assumptions.some((a) => t.assumptions.includes(a.id) && words.test(a.statement))
  const proven = report.theorems.filter((t) => t.status === "PROVEN").length
  const built = unbuilt(report)

  for (const defect of defectsIn(report)) say(false, `an error of ts-lean itself: ${defect}`)

  const open = (rows.OPEN ?? []).filter(here)
  for (const row of open) {
    const title = `${row.id} ${row.theorem}`
    const refused = refusedIn(report, row.decl)
    const t = of(row.theorem)
    if (refused !== undefined) say(true, `${title}: refused (${refused})`)
    else if (t?.status === "PROVEN") { const named = says(t, row.words); say(named, `${title}: ${named ? "named" : "PROVEN, false in Node, and nothing at the theorem says why"}`) }
    else if (row.value === undefined) say(false, `${title}: neither refused nor named, and ${built ?? "not PROVEN: say in rows.mjs what the model answers now"}`)
    else {
      const v = compare(row.value)
      const right = v?.verdict === "equal" && v.returned > 0
      say(right, `${title}: ${right ? "the model gives Node's value" : `${built ?? "not PROVEN"}, and the comparison says ${v?.verdict ?? "nothing"} of ${row.value.decl}`}`)
    }
  }

  const named = (rows.NAMED ?? []).filter(here)
  for (const row of named) {
    const t = of(row.theorem)
    if (t?.status !== "PROVEN") { say(false, built === undefined ? `${row.theorem} is not PROVEN any more: if what it speaks of is refused, move the row to REFUSED` : `${row.theorem}: ${built}`); continue }
    if (![...t.assumptions, ...t.boundaries].some((id) => row.by.test(id))) say(false, `${row.theorem} is PROVEN and false in Node, and ${row.by} is not at the theorem any more`)
    else if (row.words !== undefined && !says({ ...t, assumptions: t.assumptions.filter((id) => row.by.test(id)) }, row.words)) say(false, `${row.theorem} is PROVEN and false in Node, and ${row.by} does not say why any more`)
  }

  for (const row of (rows.REFUSED ?? []).filter(here)) if (refusedIn(report, row.decl) === undefined) say(false, `${row.decl} is not refused for what the program does`)

  const down = rows.TURNED_DOWN?.[name]
  if (down === undefined) { say(report.verdict === "pass" && proven > 0 || open.length > 0, `verify says ${report.verdict}; ${proven} PROVEN, ${named.length} of them false in Node and named`); return lines }
  const at = report.steps.find((s) => s.status !== "pass")
  const reason = at?.step === down.step && at.failures.length > 0 && at.failures.every((f) => down.words.test(f.message))
  // the audit reads the theorems: without one it has turned nothing down
  const read = report.declarations.length > 0 && (down.step !== "audit" || report.theorems.length > 0)
  say(proven === 0 && report.verdict === "fail" && reason && read, `${proven} PROVEN; ${down.why}${reason && read ? "" : `; but it is not turned down for that: ${at === undefined ? "each step passes" : `${at.step} ${at.status}: ${at.failures.map((f) => f.message).join("; ").slice(0, 300)}`}; ${report.declarations.length} declarations, ${report.theorems.length} theorems`}`)
  return lines
}

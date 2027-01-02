/** What a report of `verify` is worth against rows.mjs: pure, so tests/gate0-rows.test.ts shows each way in which a line is red without a run of the study. */

/** Errors of ts-lean itself that arrive as the refusal of one declaration: the lowering failed, the translator failed. They say nothing of the program. */
const DEFECT = /\bTSL-E(?:241|599)\b|ts-lean internal error/
/** Refusals of a project that is not set up: a type error, options, paths, unchecked JavaScript. Ours are set up, so the checkout or the machine is broken. */
const SETUP = new Set(["TSL-E001", "TSL-E002", "TSL-E003", "TSL-E005", "TSL-E007", "TSL-E008"])

/** @param {string} text */
export const isDefect = (text) => DEFECT.test(text)

/** What a theorem says of itself whatever it is about: no reason why it is false. */
const SAYS_NOTHING = new Set(["not-compared", "model-fault"])

/** @typedef {{ status: string, codes?: readonly string[] }} Stage
 *  @typedef {{ id: string, extraction: Stage, translation?: Stage | null }} Declaration
 *  @typedef {{ name: string, status: string, assumptions: readonly string[], boundaries: readonly string[] }} Theorem
 *  @typedef {{ step: string, status: string, failures: readonly { message: string, theorem?: string | null }[] }} Step
 *  @typedef {{ id: string, scope: string, statement: string, uses?: readonly { decl: string, what: string }[] }} Assumption
 *  @typedef {{ verdict: string, steps: readonly Step[], assumptions: readonly Assumption[], declarations: readonly Declaration[], theorems: readonly Theorem[] }} Report
 *  @typedef {{ set: string, decl: string, zone?: string }} Value
 *  @typedef {{ project: string, theorem: string }} Row
 *  @typedef {{ OPEN?: readonly (Row & { id: string, decl: string, words: RegExp, value?: Value })[],
 *   NAMED?: readonly (Row & { by: RegExp, words?: RegExp, decl?: string })[], EXCLUDED?: readonly (Row & { by: RegExp, words: RegExp })[],
 *   REFUSED?: readonly { project: string, decl: string, code: string, theorem?: string }[], CORRECTED?: readonly (Row & { value: Value })[],
 *   TURNED_DOWN?: Readonly<Record<string, { why: string, step: string, words: RegExp }>> }} Rows
 *  @typedef {{ ok: boolean, text: string }} Line */

/** An entry for the whole program, which stands at every theorem of it, and says nothing of one declaration. @param {Assumption} a */
const isGeneral = (a) => a.scope === "module"
/** One text for all the declarations that need it, as `c:callers`: its id does not show what it is about. @param {Assumption} a */
const isShared = (a) => /^[a-z]:[\w-]+$/.test(a.id)
/** Does the entry say so: in its statement, or in what it has on `decl`? @param {Assumption} a @param {RegExp} words @param {string} [decl] */
const says = (a, words, decl) => words.test(a.statement) || (a.uses ?? []).some((u) => u.decl === decl && words.test(u.what))

/** @param {Declaration} d */
const codesOf = (d) => [...d.extraction.codes ?? [], ...d.translation?.codes ?? []]

/** The errors of ts-lean itself that a report has, one line for each. @param {Report} report @returns {string[]} */
export const defectsIn = (report) => [
  ...report.declarations.filter((d) => codesOf(d).some(isDefect)).map((d) => `${d.id} ${codesOf(d).join(" ")}`),
  ...report.steps.flatMap((s) => s.failures).filter((f) => isDefect(f.message)).map((f) => f.message.slice(0, 200)),
]

/** The codes for which a declaration is refused, by itself or with its whole project; nothing where it is accepted, or is gone for another reason.
 *  A project is refused for a declaration only by an error in the file of that declaration. @param {Report} report @param {string} id @returns {string[] | undefined} */
export const refusedIn = (report, id) => {
  const d = report.declarations.find((x) => x.id === id)
  if (d !== undefined) {
    const codes = codesOf(d)
    const refused = d.extraction.status === "refused" || d.translation?.status === "refused"
    return refused && codes.length > 0 && !codes.some(isDefect) ? codes : undefined
  }
  const extract = report.steps.find((s) => s.step === "extract")
  if (report.declarations.length > 0 || extract?.status !== "fail") return undefined
  const file = id.slice(2).split("#")[0]
  const codes = extract.failures.flatMap((f) => {
    const [, at, code] = /^(.+?):\d+:\d+: (TSL-E\d+) /.exec(f.message) ?? []
    return at === file && code !== undefined ? [code] : []
  })
  return codes.length > 0 && !codes.some((c) => SETUP.has(c) || isDefect(c)) ? [...new Set(codes)] : undefined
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
  /** @param {Theorem} t */
  const entriesOf = (t) => report.assumptions.filter((a) => t.assumptions.includes(a.id))
  /** @param {readonly Assumption[]} entries */
  const ids = (entries) => entries.map((a) => a.id).join(" ")
  /** @param {Value} value */
  const answer = (value) => { const v = compare(value); return { right: v?.verdict === "equal" && v.returned > 0, said: `the comparison says ${v?.verdict ?? "nothing"} of ${value.decl}` } }
  const proven = report.theorems.filter((t) => t.status === "PROVEN").length
  const built = unbuilt(report)

  for (const defect of defectsIn(report)) say(false, `an error of ts-lean itself: ${defect}`)

  // red whatever the report says: a row whose fault is gone has to move, and the lists below hold the repair from then on
  const open = (rows.OPEN ?? []).filter(here)
  for (const row of open) {
    const refused = refusedIn(report, row.decl)
    const t = of(row.theorem)
    /** @returns {string} */
    const state = () => {
      if (refused !== undefined) return `repaired: move this row to REFUSED with its code, ${refused.join(" ")}`
      if (t?.status === "PROVEN") {
        const said = entriesOf(t).filter((a) => says(a, row.words, row.decl)), exact = said.filter((a) => !isGeneral(a))
        if (exact.length > 0) return `repaired: move this row to NAMED with the exact entry, ${ids(exact)}`
        return `PROVEN, false in Node, and ${said.length > 0 ? `only an entry for the whole program says why: ${ids(said)}` : "nothing at the theorem says why"}`
      }
      if (row.value === undefined) return `neither refused nor named, and ${built ?? "not PROVEN: say in rows.mjs what the model answers now"}`
      const { right, said } = answer(row.value)
      return right ? "repaired: the model gives Node's value: move this row to CORRECTED" : `${built ?? "not PROVEN"}, and ${said}`
    }
    say(false, `${row.id} ${row.theorem}: ${state()}`)
  }

  const named = (rows.NAMED ?? []).filter(here), excluded = (rows.EXCLUDED ?? []).filter(here)
  /** @param {Row & { by: RegExp, words?: RegExp, decl?: string }} row @param {boolean} wholeProgram @returns {string | undefined} */
  const wrongOf = ({ theorem, by, words, decl }, wholeProgram) => {
    const t = of(theorem)
    if (t?.status !== "PROVEN") return built === undefined ? `${theorem} is not PROVEN any more: if what it speaks of is refused, move the row to REFUSED` : `${theorem}: ${built}`
    const entries = entriesOf(t).filter((a) => by.test(a.id)), limits = t.boundaries.filter((id) => by.test(id))
    const general = [...entries.filter(isGeneral).map((a) => a.id), ...limits.filter((id) => SAYS_NOTHING.has(id))]
    const it = `${theorem} is PROVEN and false in Node, and ${by}`
    if (entries.length + limits.length === 0) return `${it} is not at the theorem any more`
    if (wholeProgram && general.length < entries.length + limits.length) return `${it} is an entry of one declaration: move the row to NAMED`
    if (!wholeProgram && general.length > 0) return `${it} takes what stands at every theorem, ${general.join(" ")}: give the entry of the declaration`
    if (words === undefined) return entries.some(isShared) ? `${it} has one text for many declarations: give the row its \`words\`` : undefined
    // the statement of an entry with `uses` can hold the words for another declaration
    return entries.some((a) => decl === undefined ? words.test(a.statement) : says({ ...a, statement: "" }, words, decl)) ? undefined : `${it} does not say why any more`
  }
  for (const text of [...named.map((row) => wrongOf(row, false)), ...excluded.map((row) => wrongOf(row, true))]) if (text !== undefined) say(false, text)

  const refusedRows = (rows.REFUSED ?? []).filter(here), corrected = (rows.CORRECTED ?? []).filter(here)
  for (const row of refusedRows) {
    const codes = refusedIn(report, row.decl)
    if (codes === undefined) say(false, `${row.decl} is not refused for what the program does`)
    else if (!codes.includes(row.code)) say(false, `${row.decl} is refused for ${codes.join(" ")}, and not for ${row.code}`)
  }
  for (const row of corrected) { const { right, said } = answer(row.value); if (!right) say(false, `${row.theorem}: ${said}`) }

  const down = rows.TURNED_DOWN?.[name]
  const at = report.steps.find((s) => s.status !== "pass")
  const stop = at === undefined ? "each step passes" : `${at.step} ${at.status}: ${at.failures.map((f) => `${f.theorem == null ? "" : `${f.theorem}: `}${f.message}`).join("; ").slice(0, 300)}`
  // false theorems about what is refused, or has the right value, now: the proof file fails to build at each of them, and nowhere else
  const gone = [...refusedRows, ...corrected].flatMap((row) => row.theorem === undefined ? [] : [row.theorem])
  if (down !== undefined) {
    const reason = at?.step === down.step && at.failures.length > 0 && at.failures.every((f) => down.words.test(f.message))
    // the audit reads the theorems: without one it has turned nothing down
    const read = report.declarations.length > 0 && (down.step !== "audit" || report.theorems.length > 0)
    say(proven === 0 && report.verdict === "fail" && reason && read, `${proven} PROVEN; ${down.why}${reason && read ? "" : `; but it is not turned down for that: ${stop}; ${report.declarations.length} declarations, ${report.theorems.length} theorems`}`)
  } else if (gone.length > 0) {
    const whole = report.declarations.length === 0 && at?.step === "extract" && corrected.length === 0
    const failing = at?.step === "build" ? at.failures.map((f) => f.theorem ?? "") : []
    const right = report.verdict === "fail" && proven === 0 && (whole || failing.length > 0 && failing.every((t) => gone.includes(t)) && gone.every((t) => failing.includes(t)))
    say(right, `verify says ${report.verdict}; ${right ? `no proof of ${gone.join(" ")}, as it should be` : `the proof file has to fail at ${gone.join(" ")} and nowhere else, and ${proven} PROVEN; ${stop}`}`)
  } else say(report.verdict === "pass" && proven > 0 || open.length > 0, `verify says ${report.verdict}; ${proven} PROVEN, ${named.length + excluded.length} of them false in Node and named`)
  return lines
}

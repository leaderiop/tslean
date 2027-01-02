/**
 * The study for gate 0 (tests/fixtures/gate0, T-P6-857) stays loadable: it lists its units, and each of its rows names a theorem, a declaration
 * and a set that are there. And its judge says red for each way in which a report shows nothing, by small reports. No check runs the study itself:
 * T-P6-316 does.
 */
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { isDefect, judge } from "./fixtures/gate0/judge.mjs"
import * as rows from "./fixtures/gate0/rows.mjs"
import { notThere } from "./fixtures/gate0/rows-exist.mjs"

const STUDY = path.join(import.meta.dirname, "fixtures/gate0")
const open = { id: "G0-1", project: "t01-kind-of-a-record", theorem: "isList_never", decl: "v:index.ts#isList", words: /x/ }

type Given = Parameters<typeof judge>[0]
type Report = Given["report"]
type Rows = Given["rows"]

const passes = ["extract", "translate", "build", "audit", "theorems"].map((step) => ({ step, status: "pass", failures: [] }))
/** The steps of a run that stops at `step` for these reasons. */
const stops = (step: string, ...messages: string[]): Report["steps"] => passes.map((s, i) => {
  const at = passes.findIndex((p) => p.step === step)
  return i < at ? s : i > at ? { ...s, status: "skipped" } : { ...s, status: "fail", failures: messages.map((message) => ({ message })) }
})
const decl = (codes: string[] = [], at: "extraction" | "translation" = "extraction"): Report["declarations"][number] => {
  const good = { status: "extracted", codes: [] }
  return { id: "v:a.ts#f", extraction: good, translation: good, ...(codes.length === 0 ? {} : { [at]: { status: "refused", codes } }) }
}
const callers = { id: "c:callers", scope: "declaration", statement: "no list is given for a record" }
/** One function `f` of `a.ts`, and the theorem `t` about it, PROVEN under `c:callers`. */
const report = (other: Partial<Report> = {}): Report => ({
  verdict: "pass", steps: passes, assumptions: [callers], declarations: [decl()],
  theorems: [{ name: "P.t", status: "PROVEN", assumptions: ["c:callers"], boundaries: ["not-compared"] }], ...other,
})
const nothing = { verdict: "fail", declarations: [], theorems: [] }
const red = (given: Rows, of: Report, compare: Given["compare"] = () => undefined): string[] => judge({ name: "p", report: of, rows: given, compare }).filter((l) => !l.ok).map((l) => l.text)
const row = { id: "G0-0", project: "p", theorem: "t", decl: "v:a.ts#f", words: /a date/ }
/** The theorem `t` with these entries at it. */
const under = (...entries: Report["assumptions"]) => report({ assumptions: entries, theorems: report().theorems.map((t) => ({ ...t, assumptions: entries.map((a) => a.id) })) })

describe("the study for gate 0", () => {
  it("lists each set of programs and each project once", () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(STUDY, "all.mjs"), "--list"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })
    expect(stderr).toBe("")
    expect(status).toBe(0)
    const units = stdout.trim().split("\n").map((line) => line.split(" ")[1])
    expect(new Set(units).size).toBe(units.length)
    const folders = [...readdirSync(STUDY).filter((name) => name.startsWith("programs")), ...readdirSync(path.join(STUDY, "theorems")), ...readdirSync(path.join(STUDY, "real"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `real-${e.name}`)]
    expect(folders.filter((name) => !units.includes(name))).toEqual([])
  })

  it("has rows of what is there only", () => {
    expect(rows.OPEN.length + rows.NAMED.length).toBeGreaterThan(0)
    expect(notThere(rows)).toEqual([])
  })

  it.each([
    ["a project", { OPEN: [{ ...open, project: "t00-none" }] }, ["theorems/t00-none: no theorem isList_never", "theorems/t00-none: no file for v:index.ts#isList"]],
    ["a theorem", { NAMED: [{ project: open.project, theorem: "isList", by: /x/ }] }, ["theorems/t01-kind-of-a-record: no theorem isList"]],
    ["a declaration", { REFUSED: [{ project: open.project, decl: "v:index.ts#isLis" }] }, ["theorems/t01-kind-of-a-record: index.ts has no isLis"]],
    ["a declaration without its kind", { REFUSED: [{ project: open.project, decl: "index.ts#isList" }] }, ["theorems/t01-kind-of-a-record: no file for index.ts#isList"]],
    ["a theorem that is refused, or has the right value", { REFUSED: [{ ...open, theorem: "a" }], CORRECTED: [{ ...open, theorem: "b", value: { set: "programs0", decl: "v:a.ts#f" } }] }, ["theorems/t01-kind-of-a-record: no theorem a", "theorems/t01-kind-of-a-record: no theorem b", "programs0: no file for v:a.ts#f"]],
    ["a set of a value", { OPEN: [{ ...open, value: { set: "programs0", decl: "v:a.ts#f" } }] }, ["programs0: no file for v:a.ts#f"]],
    ["a proof file that is turned down", { TURNED_DOWN: { "t00-none": "why" } }, ["theorems/t00-none: no proof file"]],
    ["an exception", { EXCEPTIONS: [{ set: "programs3", decl: "v:f20-cls.ts#GONE", why: "" }] }, ["programs3: f20-cls.ts has no GONE"]],
  ])("says that %s is not there", (_, wrong, said) => {
    expect(notThere(wrong)).toEqual(said)
  })

  it("finds the types that a project names", () => {
    const named = readdirSync(path.join(STUDY, "theorems")).flatMap((project) => {
      const file = path.join(STUDY, "theorems", project, "tsconfig.json")
      const { compilerOptions }: { compilerOptions: { typeRoots?: string[] } } = JSON.parse(readFileSync(file, "utf8"))
      return (compilerOptions.typeRoots ?? []).map((root) => path.resolve(path.dirname(file), root))
    })
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter((root) => !existsSync(root))).toEqual([])
  })

  it("has no file that vitest would take for a test", () => {
    expect(existsSync(path.join(STUDY, "programs/p001-neg-zero.spec.ts"))).toBe(true)
    expect(readdirSync(STUDY, { recursive: true, encoding: "utf8" }).filter((file) => !file.includes("node_modules") && file.endsWith(".test.ts"))).toEqual([])
  })
})

describe("the judge of a report: a row of OPEN", () => {
  const OPEN = [row]
  const unnamed = "p: G0-0 t: PROVEN, false in Node, and nothing at the theorem says why"
  const gone = "p: G0-0 t: neither refused nor named, and not PROVEN: say in rows.mjs what the model answers now"
  const refusedProject = (...messages: string[]) => report({ ...nothing, steps: stops("extract", ...messages) })

  it("is red while the theorem is PROVEN and does not say why", () => {
    expect(red({ OPEN }, report())).toEqual([unnamed])
    expect(red({ OPEN }, report({ assumptions: [{ id: "a:date.f.1", scope: "declaration", statement: "a date" }] }))).toEqual([unnamed])
  })

  it("is not repaired by an entry for the whole program, which stands at every theorem", () => {
    const general = { id: "a:realm.7", scope: "module", statement: "a date" }
    expect(red({ OPEN }, under(general))).toEqual(["p: G0-0 t: PROVEN, false in Node, and only an entry for the whole program says why: a:realm.7"])
    expect(red({ OPEN }, under(general, { id: "a:realm.7.f.1", scope: "declaration", statement: "f takes a date" }))).toEqual(["p: G0-0 t: repaired: move this row to NAMED with the exact entry, a:realm.7.f.1"])
  })

  it.each([
    ["the theorem says why", under({ ...callers, statement: "no class extends a date" }), "NAMED with the exact entry, c:callers"],
    ["an entry says it of the declaration", under({ ...callers, uses: [{ decl: "v:a.ts#f", what: "a date" }] }), "NAMED with the exact entry, c:callers"],
    ["the front end refuses the declaration", report({ declarations: [decl(["TSL-E305"])] }), "REFUSED with its code, TSL-E305"],
    ["the translator refuses it", report({ declarations: [decl(["TSL-E500"], "translation")] }), "REFUSED with its code, TSL-E500"],
    ["the project is refused for its file", refusedProject("b.ts:1:1: TSL-E010 x", "a.ts:3:7: TSL-E015 x"), "REFUSED with its code, TSL-E015"],
  ])("is red when it is repaired, and says where it goes: %s", (_, of, where) => {
    expect(red({ OPEN }, of)).toEqual([`p: G0-0 t: repaired: move this row to ${where}`])
  })

  it("does not take what an entry has on another declaration", () => {
    expect(red({ OPEN }, under({ ...callers, uses: [{ decl: "v:a.ts#g", what: "a date" }] }))).toEqual([unnamed])
  })

  it.each([
    ["the project is refused for another file", refusedProject("b.ts:3:7: TSL-E015 x", "lib/a.ts:3:7: TSL-E015 x")],
    ["the project is refused with no place", refusedProject("TSL-E015 x")],
    ["the project has a type error", refusedProject("a.ts:3:7: TSL-E015 x", "a.ts:4:1: TSL-E001 x")],
    ["the project has an option missing", refusedProject("a.ts:1:1: TSL-E002 x")],
    ["a report is empty and says nothing", report({ ...nothing, steps: stops("extract") })],
    ["a report is empty and each step passes", report(nothing)],
    ["a report is empty after a later step", report({ ...nothing, steps: stops("translate", "a.ts:3:7: TSL-E015 x") })],
    ["other declarations are there", report({ ...nothing, declarations: [{ ...decl(), id: "v:a.ts#g" }], steps: stops("extract", "a.ts:3:7: TSL-E015 x") })],
    ["a refusal has no code", report({ theorems: [], declarations: [{ ...decl(), extraction: { status: "refused", codes: [] } }] })],
  ])("is red when %s", (_, of) => {
    expect(red({ OPEN }, of)).toEqual([gone])
  })

  it("says that the proof file does not build, and because of which theorem", () => {
    const failed = (...failures: Report["steps"][number]["failures"]) => report({ verdict: "fail", theorems: [], steps: stops("build").map((s) => s.step === "build" ? { ...s, failures } : s) })
    const two = failed({ theorem: "u", message: "no `g`" }, { theorem: "u", message: "and more" }, { theorem: null, message: "x" })
    const why = "its proof file does not build because of u: no `g`; x"
    expect(red({ OPEN }, two)).toEqual([`p: G0-0 t: neither refused nor named, and ${why}`])
    expect(red({ OPEN: [{ ...row, value: { set: "programs", decl: "v:b.ts#g" } }] }, two)).toEqual([`p: G0-0 t: ${why}, and the comparison says nothing of v:b.ts#g`])
    expect(red({ NAMED: [{ project: "p", theorem: "t", by: /x/ }] }, two)).toContain(`p: t: ${why}`)
    expect(red({ OPEN }, failed())).toEqual(["p: G0-0 t: neither refused nor named, and its proof file does not build because of nothing that the report says"])
  })

  it.each(["extraction", "translation"] as const)("is red for an error of ts-lean itself that refuses it in the %s", (at) => {
    for (const code of ["TSL-E241", "TSL-E599"]) expect(red({ OPEN }, report({ theorems: [], declarations: [decl([code], at)] }))).toEqual([`p: an error of ts-lean itself: v:a.ts#f ${code}`, gone])
  })

  it("is red when another declaration, or a step, has such an error: the refusal can come from it", () => {
    const other = { ...decl(["TSL-E599"], "translation"), id: "v:a.ts#g" }
    expect(red({ OPEN }, report({ declarations: [decl(["TSL-E507"], "translation"), other] }))).toContain("p: an error of ts-lean itself: v:a.ts#g TSL-E599")
    expect(red({ OPEN }, report({ declarations: [decl(["TSL-E305"])], steps: stops("translate", "ts-lean internal error: a.ts: x") }))).toContain("p: an error of ts-lean itself: ts-lean internal error: a.ts: x")
    expect(["TSL-E241", "TSL-E599", "TSL-E240", "TSL-E2410"].map(isDefect)).toEqual([true, true, false, false])
  })

  it("is repaired for a theorem that is gone only when the model gives the value of Node", () => {
    const value = { set: "programs", decl: "v:b.ts#g" }
    const of = report({ verdict: "fail", theorems: [] })
    expect(red({ OPEN: [{ ...row, value }] }, of, (v) => v === value ? { verdict: "equal", returned: 3 } : undefined)).toEqual(["p: G0-0 t: repaired: the model gives Node's value: move this row to CORRECTED"])
    for (const [answer, said] of [[{ verdict: "equal", returned: 0 }, "equal"], [{ verdict: "different", returned: 3 }, "different"], [undefined, "nothing"]] as const) {
      expect(red({ OPEN: [{ ...row, value }] }, of, () => answer)).toEqual([`p: G0-0 t: not PROVEN, and the comparison says ${said} of v:b.ts#g`])
    }
  })
})

describe("the judge of a report: the other rows", () => {
  const named = { project: "p", theorem: "t", by: /^c:callers$/, words: /no list/ }
  const proven = "p: t is PROVEN and false in Node, and"

  it("wants the name at a theorem of NAMED, and its words where the row has some", () => {
    expect(red({ NAMED: [named] }, report())).toEqual([])
    expect(red({ NAMED: [{ project: "p", theorem: "t", by: /^stop-unseen$/ }] }, report({ theorems: report().theorems.map((t) => ({ ...t, boundaries: ["stop-unseen"] })) }))).toEqual([])
    expect(red({ NAMED: [{ ...named, by: /^stop-unseen$/ }] }, report())).toEqual([`${proven} /^stop-unseen$/ is not at the theorem any more`])
    expect(red({ NAMED: [{ ...named, words: /a Map/ }] }, report())).toEqual([`${proven} /^c:callers$/ does not say why any more`])
    expect(red({ NAMED: [named] }, report({ declarations: [decl(["TSL-E305"])], theorems: [] }))).toContain("p: t is not PROVEN any more: if what it speaks of is refused, move the row to REFUSED")
  })

  it("does not take an entry of NAMED that stands at every theorem", () => {
    const general = { id: "a:realm.7", scope: "module", statement: "no list" }, exact = { id: "a:realm.7.f.1", scope: "declaration", statement: "no list" }
    const everywhere = (by: RegExp, ids: string) => [`${proven} ${by} takes what stands at every theorem, ${ids}: give the entry of the declaration`]
    for (const by of [/^a:realm\.7$/, /^a:realm\.7/]) expect(red({ NAMED: [{ ...named, by }] }, under(general, exact))).toEqual(everywhere(by, "a:realm.7"))
    expect(red({ NAMED: [{ ...named, by: /^not-compared$/ }] }, report())).toEqual(everywhere(/^not-compared$/, "not-compared"))
    expect(red({ NAMED: [{ ...named, by: /^a:realm\.7\.f\./ }, { project: "p", theorem: "t", by: /^a:realm\.7\.f\./ }] }, under(general, exact))).toEqual([])
  })

  it("wants the words of an entry that has one text for many declarations, there or in what it has on the declaration", () => {
    expect(red({ NAMED: [{ project: "p", theorem: "t", by: named.by }] }, report())).toEqual([`${proven} /^c:callers$/ has one text for many declarations: give the row its \`words\``])
    const of = under({ ...callers, uses: [{ decl: "v:a.ts#f", what: "f takes a Map" }] })
    expect(red({ NAMED: [{ ...named, words: /a Map/, decl: "v:a.ts#f" }] }, of)).toEqual([])
    expect(red({ NAMED: [{ ...named, words: /a Map/, decl: "v:a.ts#g" }] }, of)).toEqual([`${proven} /^c:callers$/ does not say why any more`])
    // in the statement, which speaks of each declaration, and not in what it has on this one
    expect(red({ NAMED: [{ ...named, decl: "v:a.ts#f" }] }, of)).toEqual([`${proven} /^c:callers$/ does not say why any more`])
  })

  it("takes an entry for the whole program in EXCLUDED only, with its words, and no other there", () => {
    const general = under({ id: "a:realm.5", scope: "module", statement: "bounded depth" }), by = /^a:realm\.5$/
    expect(red({ EXCLUDED: [{ ...named, by, words: /depth/ }] }, general)).toEqual([])
    expect(red({ EXCLUDED: [{ ...named, by, words: /size/ }] }, general)).toEqual([`${proven} ${by} does not say why any more`])
    expect(red({ EXCLUDED: [named] }, report())).toEqual([`${proven} /^c:callers$/ is an entry of one declaration: move the row to NAMED`])
    expect(rows.EXCLUDED.map((r) => [r.project, r.theorem, r.by])).toEqual([
      ["t14-sizes-of-the-machine", "down_zero", /^a:realm\.5$/],
      ["t14-sizes-of-the-machine", "twice_two", /^a:realm\.9$/],
      ["t24-what-a-realm-assumption-excludes", "twice_int", /^a:realm\.[23]$/],
      ["t35-a-member-the-host-added", "count_2", /^a:realm\.1$/],
    ])
  })

  it("wants a declaration of REFUSED refused for what the program does, with its code", () => {
    const REFUSED = [{ project: "p", decl: "v:a.ts#f", code: "TSL-E305" }]
    const accepted = "p: v:a.ts#f is not refused for what the program does"
    expect(red({ REFUSED }, report({ declarations: [decl(["TSL-E305"])] }))).toEqual([])
    expect(red({ REFUSED }, report({ declarations: [decl(["TSL-E306"])] }))).toEqual(["p: v:a.ts#f is refused for TSL-E306, and not for TSL-E305"])
    expect(red({ REFUSED }, report())).toEqual([accepted])
    expect(red({ REFUSED }, report({ declarations: [decl(["TSL-E241"])] }))).toContain(accepted)
    expect(red({ REFUSED }, report(nothing))).toContain(accepted)
  })

  const unbuilt = (theorems: (string | null)[], other: Partial<Report> = {}) => report({ verdict: "fail", theorems: [], declarations: [decl(["TSL-E305"])], steps: stops("build").map((s) => s.step === "build" ? { ...s, failures: theorems.map((theorem) => ({ theorem, message: "x" })) } : s), ...other })

  it("wants the proof file to fail at the theorem of a row of REFUSED, and nowhere else", () => {
    const refused = { project: "p", decl: "v:a.ts#f", code: "TSL-E305", theorem: "t" }, REFUSED = [refused]
    expect(red({ REFUSED }, unbuilt(["t", "t"]))).toEqual([])
    for (const of of [unbuilt(["t", "u"]), unbuilt(["t", null]), unbuilt(["u"]), unbuilt([]), report({ declarations: [decl(["TSL-E305"])] }), unbuilt(["t"], { verdict: "pass" }), unbuilt(["t"], { theorems: report().theorems }), unbuilt(["t"], { steps: stops("translate", "x") })]) {
      expect(red({ REFUSED }, of)).toEqual([expect.stringMatching(/the proof file has to fail at t and nowhere else/)])
    }
    expect(red({ REFUSED: [refused, { ...refused, theorem: "u" }] }, unbuilt(["t"]))).toHaveLength(1)
    // a row without its theorem: the project has to pass
    expect(red({ REFUSED: [{ project: "p", decl: "v:a.ts#f", code: "TSL-E305" }] }, unbuilt(["t"]))).toEqual(["p: verify says fail; 0 PROVEN, 0 of them false in Node and named"])
  })

  it("takes a project that is refused as a whole, for an error in the file of the row", () => {
    const REFUSED = [{ project: "p", decl: "v:a.ts#f", code: "TSL-E015", theorem: "t" }]
    expect(red({ REFUSED }, report({ ...nothing, steps: stops("extract", "a.ts:3:7: TSL-E015 x") }))).toEqual([])
    expect(red({ REFUSED }, report({ ...nothing, steps: stops("extract", "b.ts:3:7: TSL-E015 x") }))).toEqual(["p: v:a.ts#f is not refused for what the program does"])
  })

  it("wants the value of Node, and no proof, for a row of CORRECTED", () => {
    const CORRECTED = [{ project: "p", theorem: "t", value: { set: "programs", decl: "v:b.ts#g" } }]
    const of = unbuilt(["t"], { declarations: [decl()] }), equal = () => ({ verdict: "equal", returned: 3 })
    expect(red({ CORRECTED }, of, equal)).toEqual([])
    expect(red({ CORRECTED }, of, () => ({ verdict: "different", returned: 3 }))).toEqual(["p: t: the comparison says different of v:b.ts#g"])
    expect(red({ CORRECTED }, report(), equal)).toHaveLength(1)
    expect(red({ CORRECTED }, report({ ...nothing, steps: stops("extract", "a.ts:3:7: TSL-E015 x") }), equal)).toHaveLength(1)
  })

  const turnedDown = (step: string) => ({ TURNED_DOWN: { p: { why: "why", step, words: /^no `f`/ } } })
  const unproven = report().theorems.map((t) => ({ ...t, status: "UNPROVEN" }))
  const down = (other: Partial<Report> = {}) => report({ verdict: "fail", theorems: unproven, steps: passes.map((s) => s.step === "audit" ? { ...s, status: "fail", failures: [{ message: "no `f` here" }] } : s), ...other })

  it("takes a proof file as turned down only at its step and for its reason", () => {
    expect(red(turnedDown("audit"), down())).toEqual([])
    expect(red(turnedDown("build"), report({ verdict: "fail", theorems: [], steps: stops("build", "no `f`") }))).toEqual([])
  })

  it.each([
    ["a theorem of it is PROVEN", "audit", down({ theorems: report().theorems })],
    ["the verdict is not fail", "audit", down({ verdict: "pass" })],
    ["there are no theorems", "audit", down({ theorems: [] })],
    ["there are no declarations", "audit", down({ declarations: [] })],
    ["an earlier step fails", "audit", down({ steps: stops("build", "no `f`") })],
    ["it fails for another reason", "audit", down({ steps: stops("audit", "x") })],
    ["it fails for another reason too", "build", report({ verdict: "fail", theorems: [], steps: stops("build", "no `f`", "x") })],
    ["it fails and gives no reason", "build", report({ verdict: "fail", theorems: [], steps: stops("build") })],
    ["each step passes", "audit", down({ steps: passes })],
  ])("is red when %s", (_, step, of) => {
    expect(red(turnedDown(step), of)).toHaveLength(1)
  })

  it("wants a project with no row of OPEN to pass, with a theorem that is PROVEN", () => {
    expect(red({}, report())).toEqual([])
    expect(red({}, report({ verdict: "fail" }))).toEqual(["p: verify says fail; 1 PROVEN, 0 of them false in Node and named"])
    expect(red({}, report({ theorems: unproven }))).toEqual(["p: verify says pass; 0 PROVEN, 0 of them false in Node and named"])
  })
})

describe("the words of the rows", () => {
  const statements = [
    ["t13", "the offset of the zone is cut to whole minutes"],
    ["t15", "no value of a caller holds itself"],
    ["t15", "no object of a caller is part of a cycle, or leads back to itself"],
    ["t20", "the imports of two files form a cycle"],
    ["none", "truncate.ts:109 calls `truncate`, which has a cycle"],
  ] as const
  it.each(["t13", "t15", "t20"])("of %s take the statements about it, and none of the others, as long as it is in OPEN", (project) => {
    const open = rows.OPEN.filter((r) => r.project.startsWith(`${project}-`))
    expect(open.map(({ words }) => statements.filter(([, text]) => words.test(text)))).toEqual(open.map(() => statements.filter(([about]) => about === project)))
  })
})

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
/** One function `f` of `a.ts`, and the theorem `t` about it, PROVEN under `c:callers`. */
const report = (other: Partial<Report> = {}): Report => ({
  verdict: "pass", steps: passes, assumptions: [{ id: "c:callers", statement: "no list is given for a record" }], declarations: [decl()],
  theorems: [{ name: "P.t", status: "PROVEN", assumptions: ["c:callers"], boundaries: ["not-compared"] }], ...other,
})
const nothing = { verdict: "fail", declarations: [], theorems: [] }
const red = (given: Rows, of: Report, compare: Given["compare"] = () => undefined): string[] => judge({ name: "p", report: of, rows: given, compare }).filter((l) => !l.ok).map((l) => l.text)
const row = { id: "G0-0", project: "p", theorem: "t", decl: "v:a.ts#f", words: /a date/ }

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
    expect(red({ OPEN }, report({ assumptions: [{ id: "a:realm.7", statement: "a date" }] }))).toEqual([unnamed])
  })

  it.each([
    ["the theorem says why", report({ assumptions: [{ id: "c:callers", statement: "no class extends a date" }] })],
    ["the front end refuses the declaration", report({ declarations: [decl(["TSL-E305"])] })],
    ["the translator refuses it", report({ declarations: [decl(["TSL-E500"], "translation")] })],
    ["the project is refused for its file", refusedProject("b.ts:1:1: TSL-E010 x", "a.ts:3:7: TSL-E015 x")],
  ])("is green when %s", (_, of) => {
    expect(red({ OPEN }, of)).toEqual([])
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
    expect(red({ OPEN }, report({ declarations: [decl(["TSL-E507"], "translation"), other] }))).toEqual(["p: an error of ts-lean itself: v:a.ts#g TSL-E599"])
    expect(red({ OPEN }, report({ declarations: [decl(["TSL-E305"])], steps: stops("translate", "ts-lean internal error: a.ts: x") }))).toEqual(["p: an error of ts-lean itself: ts-lean internal error: a.ts: x"])
    expect(["TSL-E241", "TSL-E599", "TSL-E240", "TSL-E2410"].map(isDefect)).toEqual([true, true, false, false])
  })

  it("is green for a theorem that is gone only when the model gives the value of Node", () => {
    const value = { set: "programs", decl: "v:b.ts#g" }
    const of = report({ verdict: "fail", theorems: [] })
    expect(red({ OPEN: [{ ...row, value }] }, of, (v) => v === value ? { verdict: "equal", returned: 3 } : undefined)).toEqual([])
    for (const [answer, said] of [[{ verdict: "equal", returned: 0 }, "equal"], [{ verdict: "different", returned: 3 }, "different"], [undefined, "nothing"]] as const) {
      expect(red({ OPEN: [{ ...row, value }] }, of, () => answer)).toEqual([`p: G0-0 t: not PROVEN, and the comparison says ${said} of v:b.ts#g`])
    }
  })
})

describe("the judge of a report: the other rows", () => {
  it("wants the name at a theorem of NAMED, and its words where the row has some", () => {
    const named = { project: "p", theorem: "t", by: /^c:callers$/ }
    expect(red({ NAMED: [named] }, report())).toEqual([])
    expect(red({ NAMED: [{ ...named, by: /^not-compared$/ }] }, report())).toEqual([])
    expect(red({ NAMED: [{ ...named, words: /no list/ }] }, report())).toEqual([])
    expect(red({ NAMED: [{ ...named, by: /^stop-unseen$/ }] }, report())).toEqual(["p: t is PROVEN and false in Node, and /^stop-unseen$/ is not at the theorem any more"])
    expect(red({ NAMED: [{ ...named, words: /a Map/ }] }, report())).toEqual(["p: t is PROVEN and false in Node, and /^c:callers$/ does not say why any more"])
    expect(red({ NAMED: [named] }, report({ declarations: [decl(["TSL-E305"])], theorems: [] }))).toContain("p: t is not PROVEN any more: if what it speaks of is refused, move the row to REFUSED")
  })

  it("wants a declaration of REFUSED refused for what the program does", () => {
    const REFUSED = [{ project: "p", decl: "v:a.ts#f" }]
    const accepted = "p: v:a.ts#f is not refused for what the program does"
    expect(red({ REFUSED }, report({ declarations: [decl(["TSL-E305"])] }))).toEqual([])
    expect(red({ REFUSED }, report())).toEqual([accepted])
    expect(red({ REFUSED }, report({ declarations: [decl(["TSL-E241"])] }))).toContain(accepted)
    expect(red({ REFUSED }, report(nothing))).toContain(accepted)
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
    ["G0-3", "the offset of the zone is cut to whole minutes"],
    ["G0-4", "no value of a caller holds itself"],
    ["G0-4", "no object of a caller is part of a cycle, or leads back to itself"],
    ["G0-5", "the imports of two files form a cycle"],
    ["none", "truncate.ts:109 calls `truncate`, which has a cycle"],
  ] as const
  it.each(["G0-3", "G0-4", "G0-5"])("of %s take the statements about it, and none of the others", (id) => {
    const all = rows.OPEN.filter((r) => r.id === id)
    expect(all.length).toBeGreaterThan(0)
    for (const { words } of all) expect(statements.filter(([, text]) => words.test(text))).toEqual(statements.filter(([about]) => about === id))
  })
})

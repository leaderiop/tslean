/**
 * A whole project compared with Node (T-P6-314, EL-COMP-009 §8.8): every value that the front end extracts is run in Node and in the Lean
 * that the translator emits for it, on the same generated inputs, and gets one of five verdicts. The generality census runs it over the
 * scored libraries (`scripts/tsl-census-against-node.mjs`) and prints the counts beside the end-to-end number.
 *
 * Node runs a private copy of the project, emitted as CommonJS by the compiler of ts-lean: a foreign project imports without extensions and
 * has enums, which Node's own type stripping does not take. The copy also exports what a module keeps to itself, under names that no
 * source can hold ({@link innerName}), so that a function is compared whether or not its module exports it.
 */
import { execFile } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { lastChanges, runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtReport, DrtZone } from "@ts-lean/drt"
import { AS_COMMONJS, compilerRun, writtenTo } from "@ts-lean/front/compiler-runs.ts"
import type { FormOutcome, TsirType, ValueCodec, ValueForm } from "@ts-lean/tsir"
import { corpusFunctions } from "./drt-corpus.ts"
import { extractTypeValid } from "./extract.ts"
import { processProgramOracleAsync } from "./oracle-build.ts"
import { ownCalls } from "./own-calls.ts"
import type { OwnCalls } from "./own-calls.ts"

/** `equal`: at least one case gave a value on both sides, and no case differs. `threw`: every case inside the model threw the same on both
 * sides, so nothing says what it does when it does not throw. `different`: a case differs. `outside`: it ran, and no case is inside the
 * model. `not-run`: it cannot be run, for the reason given. */
export type NodeVerdict = "equal" | "threw" | "different" | "outside" | "not-run"

/** What the comparison says of one value. */
export interface ComparedWithNode {
  readonly id: string
  readonly kind: "function" | "constant"
  readonly verdict: NodeVerdict
  /** Cases run. A constant, and a function without parameters, has one. */
  readonly cases: number
  /** Of these, the cases with an equal value on both sides, and those where both sides threw the same. */
  readonly returned: number
  readonly threw: number
  /** How many different answers the cases with an equal value gave (the result, and what the call wrote into its arguments); `oneValued`: its result type has one
   * value only, so there can be no second one. */
  readonly answers?: number
  readonly oneValued?: true
  /** Of these, the calls that the project's own tests make of it, and how many of them gave an equal value. `same`: how many more are equal to
   * another case; `inexact`: how many of both were compared on a copy that is not exactly the input; `left`: how many more are no case, by reason. Absent: there was none. */
  readonly own?: { readonly cases: number; readonly returned: number; readonly same?: number; readonly inexact?: number; readonly left?: Readonly<Record<string, number>> }
  /** Of these, the cases outside the model, by reason. */
  readonly outside: Readonly<Record<string, number>>
  /** Of these, the cases that differ. */
  readonly differing: number
  /** Why it was not run; the smallest input found where it differs. */
  readonly reason?: string
}

export interface ProjectAgainstNode {
  readonly seed: number
  readonly casesPerFunction: number
  /** Whether a value of the project reads local time. If none does, its zone cannot matter; if one does, this result holds for the zone of the run. */
  readonly readsLocalTime: boolean
  readonly declarations: readonly ComparedWithNode[]
  /** The test files of the project whose calls were taken, and those that could not be loaded to their end. */
  readonly tests: Pick<OwnCalls, "files" | "unread" | "standIns" | "stopped">
  /** What stands in the way of a result: a failure of the harness, a difference that a second run did not show. Empty in a sound run. */
  readonly trouble: readonly string[]
}

export interface AgainstNodeOptions {
  /** The project's tsconfig. */
  readonly tsconfig: string
  /** This repository: the `TsLean` library that the oracle is built on. */
  readonly repository: string
  /** An empty folder of the caller's, for the JavaScript and the Lean workspace. */
  readonly work: string
  readonly seed: number
  readonly casesPerFunction: number
  /** The zone of the run, on both sides (realm.8); absent: UTC. The process must run with its name in `TZ` and its table in `TSL_ZONE`. */
  readonly zone?: DrtZone
  /** Limit of one call on each side (ms). */
  readonly timeoutMs: number
  /** Builds the oracle; absent: the real toolchain. A test puts a mistake into the emitted Lean here. */
  readonly buildOracle?: typeof processProgramOracleAsync
}

/** The name under which the private copy exports `local` of `module`, which the module keeps to itself. It names the module, for `export *`
 * copies every export of a module into another one, where the same local name can stand for something else. It has no dot: the run takes a name with one for a member of a class. */
export const innerName = (module: string, local: string): string => `tsl:inner:${encodeURIComponent(module).replaceAll(".", "%2E")}:${local}`

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u

/** The project as CommonJS under `out`. The gate config has type-checked, and no type is checked here: an error of this run is one of the emission. */
async function emitJavaScript(options: AgainstNodeOptions, out: string): Promise<void> {
  await new Promise<void>((done, fail) => {
    const { program, args } = compilerRun({ for: "node", tsconfig: options.tsconfig, out, form: AS_COMMONJS })
    execFile(program, args, { cwd: options.repository, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error === null) done()
      else fail(new Error(`the JavaScript of ${options.tsconfig} was not emitted: ${`${stdout}${stderr}`.trim().split("\n")[0] ?? error.message}`))
    })
  })
  // A file outside of the folder of the project lies beside that folder in the copy.
  for (const folder of [out, writtenTo(out, dirname(resolve(options.tsconfig)))]) writeFileSync(join(folder, "package.json"), '{"type":"commonjs"}\n')
}

/** `functions` as the private copy has them: in the emitted files, and with every module-level name exported. A default export gets a name
 * too: Node gives `default` of a CommonJS file another meaning. A class member stays as it is (Node cannot call it as an export). */
export function exportInner(functions: readonly DrtFunction[]): DrtFunction[] {
  const added = new Map<string, Map<string, string>>()
  const add = (file: string, name: string, value: string): void => { added.set(file, (added.get(file) ?? new Map<string, string>()).set(name, value)) }
  const open = functions.map((f): DrtFunction => {
    const modulePath = f.modulePath.replace(/\.ts$/, ".js")
    const local = f.exportName ?? f.name
    const isDefault = f.exported && local === "default"
    // A member runs on its class (T-P6-610): the copy exports the class under an inner name, also one that is a default export or stays in its module.
    const [, owner, member] = /^([^.]+)\.(.+)$/.exec(f.name) ?? []
    if (owner !== undefined && IDENTIFIER.test(owner)) {
      const exportName = innerName(f.module, owner)
      add(modulePath, exportName, owner)
      return { ...f, modulePath, exported: true, exportName: `${exportName}.${member}` }
    }
    if ((f.exported && !isDefault) || !IDENTIFIER.test(local)) return { ...f, modulePath }
    const exportName = innerName(f.module, local)
    add(modulePath, exportName, isDefault ? "exports.default" : local)
    return { ...f, modulePath, exported: true, exportName }
  })
  for (const [file, names] of added) {
    const lines = [...names].map(([name, value]) => `exports[${JSON.stringify(name)}] = ${value};\n`)
    writeFileSync(file, `${readFileSync(file, "utf8")}\n${lines.join("")}`)
  }
  return open
}

/** Whether a type has one value and no second one: `null`, `undefined`, one literal, or a record or a tuple of such parts. */
export function hasOneValue(type: TsirType, codec: ValueCodec): boolean {
  const asked = new Set<string>()
  const one = (outcome: FormOutcome): boolean => "form" in outcome && oneForm(outcome.form)
  const oneForm = (form: ValueForm): boolean => {
    switch (form.k) {
      case "undef": case "void": case "null": case "numLit": case "boolLit": return true
      case "strIn": return new Set(form.members).size === 1
      case "tuple": return form.elems.every(oneForm)
      case "record": {
        // A record that holds itself has no smallest part of one value.
        if (asked.has(form.decl)) return false
        asked.add(form.decl)
        const all = codec.recordForm(form.decl).fields?.every((field) => !field.optional && oneForm(field.form)) ?? false
        asked.delete(form.decl)
        return all
      }
      default: return false
    }
  }
  return one(codec.form(type))
}

/** One verdict per function of `functions`, from the report of the run over them (pure). */
export function verdictsOf(functions: readonly Pick<DrtFunction, "key" | "kind">[], report: Pick<DrtReport, "functions" | "notRun" | "divergences">): ComparedWithNode[] {
  const ran = new Map(report.functions.map((f) => [f.key, f]))
  const reasons = new Map(report.notRun.map((n) => [n.key, n.reason]))
  return functions
    .map(({ key: id, kind }): ComparedWithNode => {
      const f = ran.get(id)
      if (f === undefined) return { id, kind, verdict: "not-run", cases: 0, returned: 0, threw: 0, outside: {}, differing: 0, reason: reasons.get(id) ?? "the run says nothing of it" }
      const counts = { cases: f.cases, returned: f.ok, threw: f.throw, ...(f.given === undefined ? {} : { own: { cases: f.given.cases, returned: f.given.ok, ...(f.given.same === undefined ? {} : { same: f.given.same }), ...(f.given.inexact === undefined ? {} : { inexact: f.given.inexact }), ...(f.given.left === undefined ? {} : { left: f.given.left }) } }), ...(f.answers === undefined ? {} : { answers: f.answers }), outside: Object.fromEntries(Object.entries(f.outside).sort(([a], [b]) => (a < b ? -1 : 1))), differing: f.divergences }
      if (f.divergences > 0) {
        const found = report.divergences.find((d) => d.key === id)
        return { id, kind, verdict: "different", ...counts, reason: `smallest input found: ${JSON.stringify(found?.minimal?.input ?? found?.input ?? null)}` }
      }
      return { id, kind, verdict: f.ok > 0 ? "equal" : f.throw > 0 ? "threw" : "outside", ...counts }
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** What of a run is no verdict on one value (pure): the harness failed, a module failed after its calls had ended, or a difference was not
 * there the second time. A run that failed for a reason that neither this nor a `different` value says gets a line that says so. */
export function troubleOf(report: Pick<DrtReport, "harness" | "totals" | "divergences" | "functions" | "verdict">): string[] {
  const failures = new Map<string, { count: number; readonly detail: string }>()
  for (const h of report.harness) {
    const seen = failures.get(h.key)
    if (seen === undefined) failures.set(h.key, { count: 1, detail: h.detail })
    else seen.count += 1
  }
  const trouble = [
    ...[...failures].map(([key, { count, detail }]) => `${key}: the harness failed in ${count} case(s), first: ${detail}`),
    ...report.divergences.filter((d) => d.kind === "fault").map((d) => `${d.key}: its module failed outside of a call: ${d.detail}`),
    ...(report.totals.flaky > 0 ? [`${report.totals.flaky} difference(s) that a second run did not show`] : []),
  ]
  const told = trouble.length > 0 || report.functions.some((f) => f.divergences > 0)
  return report.verdict === "fail" && !told ? ["the run failed, and says of no value why"] : trouble
}

const CHANGES = 4

/** Compares every value of a project with Node. Without a zone local time is read as UTC on both sides, so the process must run with `TZ=UTC`.
 * In a zone that changes its clock, many dates are drawn near its last {@link CHANGES} changes. Throws when
 * the project is refused, or there is no JavaScript or no oracle: then nothing was compared, and no verdict says otherwise. */
export async function compareProjectWithNode(options: AgainstNodeOptions): Promise<ProjectAgainstNode> {
  const sources = dirname(resolve(options.tsconfig))
  const out = join(options.work, "js")
  const js = writtenTo(out, sources)
  const { program, declaredValues } = await extractTypeValid(options.tsconfig, sources)
  await emitJavaScript(options, out)
  const corpus = corpusFunctions(program.modules, js, { effects: "run", declared: declaredValues })
  const own = join(options.work, "own")
  mkdirSync(own)
  const { calls, inexact, lost, files, unread, standIns, stopped } = await ownCalls({ tsconfig: resolve(options.tsconfig), sources, work: own, functions: corpus.functions })
  const functions = exportInner(corpus.functions)
  const oracle = await (options.buildOracle ?? processProgramOracleAsync)({ modules: program.modules, repository: options.repository }, join(options.work, "lean"))
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const { seed, casesPerFunction, timeoutMs, zone } = options
  const oneValued = new Set(functions.filter((f) => hasOneValue(f.result, corpus.codec)).map((f) => f.key))
  const instants = zone === undefined ? [] : lastChanges(zone.table, CHANGES)
  const literals = new Map([...corpus.literals].map(([module, pools]) => [module, { ...pools, instants }] as const))
  const report = await runDrt({ functions, codec: corpus.codec, literals, given: calls, givenInexact: inexact, notGiven: lost, oracle, countAnswers: true, modules: [], seed, casesPerFunction, timeoutMs, profile: "against-node", ...(zone === undefined ? {} : { zone }) })
  return { seed, casesPerFunction, readsLocalTime: functions.some((f) => f.readsLocalTime === true), declarations: verdictsOf(functions, report).map((d) => (oneValued.has(d.id) ? { ...d, oneValued: true as const } : d)), tests: { files, unread, standIns, stopped }, trouble: troubleOf(report) }
}

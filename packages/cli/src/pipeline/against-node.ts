/**
 * A whole project compared with Node (T-P6-314, EL-COMP-009 §8.8): every value that the front end extracts is run in Node and in the Lean
 * that the translator emits for it, on the same generated inputs, and gets one of five verdicts. The generality census runs it over the
 * scored libraries (`scripts/tsl-census-against-node.mjs`) and prints the counts beside the end-to-end number.
 *
 * Node runs a private copy of the project, emitted as CommonJS by the repository's `tsc`: a foreign project imports without extensions and
 * has enums, which Node's own type stripping does not take. The copy also exports what a module keeps to itself, under names that no
 * source can hold ({@link INNER}), so that a function is compared whether or not its module exports it.
 */
import { execFile } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtReport } from "@ts-lean/drt"
import { corpusFunctions } from "./drt-corpus.ts"
import { extractTypeValid } from "./extract.ts"
import { processProgramOracleAsync } from "./oracle-build.ts"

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
  readonly declarations: readonly ComparedWithNode[]
  /** What stands in the way of a result: a failure of the harness, a difference that a second run did not show. Empty in a sound run. */
  readonly trouble: readonly string[]
}

export interface AgainstNodeOptions {
  /** The project's tsconfig. */
  readonly tsconfig: string
  /** This repository: its `tsc`, and the `TsLean` library that the oracle is built on. */
  readonly repository: string
  /** An empty folder of the caller's, for the JavaScript and the Lean workspace. */
  readonly work: string
  readonly seed: number
  readonly casesPerFunction: number
  /** Limit of one call on each side (ms). */
  readonly timeoutMs: number
  /** Builds the oracle; absent: the real toolchain. A test puts a mistake into the emitted Lean here. */
  readonly buildOracle?: typeof processProgramOracleAsync
}

/** The prefix of the names under which the private copy exports what a module keeps to itself. */
export const INNER = "tsl:inner:"

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u

/** The project as CommonJS under `out`. The gate config has type-checked: an error of this run is one of the emission. */
async function emitJavaScript(options: AgainstNodeOptions, sources: string, out: string): Promise<void> {
  const flags = ["--noEmit", "false", "--outDir", out, "--rootDir", sources, "--module", "commonjs", "--moduleResolution", "bundler", "--rewriteRelativeImportExtensions", "true", "--target", "es2024", "--pretty", "false"]
  await new Promise<void>((done, fail) => {
    execFile(join(options.repository, "node_modules/.bin/tsc"), ["-p", options.tsconfig, ...flags], { cwd: options.repository, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error === null) done()
      else fail(new Error(`the JavaScript of ${options.tsconfig} was not emitted: ${`${stdout}${stderr}`.trim().split("\n")[0] ?? error.message}`))
    })
  })
  writeFileSync(join(out, "package.json"), '{"type":"commonjs"}\n')
}

/** `functions` as the private copy has them: in the emitted files, and with every module-level name exported. A class member stays as it is
 * (Node cannot call it as an export). */
export function exportInner(functions: readonly DrtFunction[]): DrtFunction[] {
  const added = new Map<string, string[]>()
  const open = functions.map((f): DrtFunction => {
    const modulePath = f.modulePath.replace(/\.ts$/, ".js")
    if (f.exported || !IDENTIFIER.test(f.exportName ?? f.name)) return { ...f, modulePath }
    const local = f.exportName ?? f.name
    added.set(modulePath, [...(added.get(modulePath) ?? []), local])
    return { ...f, modulePath, exported: true, exportName: `${INNER}${local}` }
  })
  for (const [file, names] of added) {
    const lines = [...new Set(names)].map((name) => `exports[${JSON.stringify(`${INNER}${name}`)}] = ${name};\n`)
    writeFileSync(file, `${readFileSync(file, "utf8")}\n${lines.join("")}`)
  }
  return open
}

/** One verdict per function of `functions`, from the report of the run over them (pure). */
export function verdictsOf(functions: readonly Pick<DrtFunction, "key" | "kind">[], report: Pick<DrtReport, "functions" | "notRun" | "divergences">): ComparedWithNode[] {
  const ran = new Map(report.functions.map((f) => [f.key, f]))
  const reasons = new Map(report.notRun.map((n) => [n.key, n.reason]))
  return functions
    .map(({ key: id, kind }): ComparedWithNode => {
      const f = ran.get(id)
      if (f === undefined) return { id, kind, verdict: "not-run", cases: 0, returned: 0, threw: 0, outside: {}, differing: 0, reason: reasons.get(id) ?? "the run says nothing of it" }
      const counts = { cases: f.cases, returned: f.ok, threw: f.throw, outside: Object.fromEntries(Object.entries(f.outside).sort(([a], [b]) => (a < b ? -1 : 1))), differing: f.divergences }
      if (f.divergences > 0) {
        const found = report.divergences.find((d) => d.key === id)
        return { id, kind, verdict: "different", ...counts, reason: `smallest input found: ${JSON.stringify(found?.minimal?.input ?? null)}` }
      }
      return { id, kind, verdict: f.ok > 0 ? "equal" : f.throw > 0 ? "threw" : "outside", ...counts }
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** What of a run is no answer of the project: the harness failed, or a difference was not there the second time (pure). */
export const troubleOf = (report: Pick<DrtReport, "harness" | "totals">): string[] => [
  ...report.harness.map((h) => `${h.key}: the harness failed`),
  ...(report.totals.flaky > 0 ? [`${report.totals.flaky} difference(s) that a second run did not show`] : []),
]

/** Compares every value of a project with Node. Local time is read as UTC on both sides, so the process must run with `TZ=UTC`. Throws when
 * the project is refused, or there is no JavaScript or no oracle: then nothing was compared, and no verdict says otherwise. */
export async function compareProjectWithNode(options: AgainstNodeOptions): Promise<ProjectAgainstNode> {
  const sources = dirname(resolve(options.tsconfig))
  const js = join(options.work, "js")
  const { program } = await extractTypeValid(options.tsconfig, sources)
  await emitJavaScript(options, sources, js)
  const corpus = corpusFunctions(program.modules, js, { effects: "run" })
  const functions = exportInner(corpus.functions)
  const oracle = await (options.buildOracle ?? processProgramOracleAsync)({ modules: program.modules, repository: options.repository }, join(options.work, "lean"))
  if ("unavailable" in oracle) throw new Error(oracle.unavailable)
  const { seed, casesPerFunction, timeoutMs } = options
  const report = await runDrt({ functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [], seed, casesPerFunction, timeoutMs, profile: "against-node" })
  return { seed, casesPerFunction, declarations: verdictsOf(functions, report), trouble: troubleOf(report) }
}

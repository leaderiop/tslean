import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import type { TsirModule } from "@ts-lean/tsir"
import { argsFromJson, openDifferentialProbe, runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtOptions, DrtReport, OracleCommand } from "@ts-lean/drt"
import { translate } from "@ts-lean/translate"
import { processToolchain, resolveLake } from "../../src/lean/index.ts"
import type { LeanToolchain } from "../../src/lean/index.ts"
import { leanCorpusFiles, tsirGoldenFiles } from "../../src/corpus.ts"
import { corpusFunctions } from "../../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../../src/pipeline/oracle-build.ts"
import { CORPUS, PROJECT_LEAN_ROOT } from "../../src/pipeline/layout.ts"
import { MODULE, PATH } from "../fixtures/drt-post-state/module.ts"

/* The synthetic backward-mode program (T-RUN-06, ADR-EL-012, ADR-EL-014) and the one way to build it, translate it,
 * build its oracle and run the DRT gate over it. Two clients:
 *
 * - `packages/cli/test/drt-post-state.test.ts` (T-RUN-06): the end-to-end agreement and its two seeded bugs;
 * - `scripts/drt-mutation.mjs` (T-RUN-11): the post-state mutant class, which seeds its bugs into the program's
 *   generated Lean when the corpus has no backward function (the front end admits none yet, T-P3-10, T-P0-48).
 *
 * The TSIR is built by hand (`fixtures/drt-post-state/module.ts`): neither client re-implements it. */

export { MODULE, PATH }

/** The repository root. */
export const REPO = resolve(import.meta.dirname, "../../../..")
/** The fixture directory: the TypeScript source (`backward.ts`) and its hand-built TSIR (`module.ts`). */
export const FIXTURE = resolve(import.meta.dirname, "../fixtures/drt-post-state")
/** The files the program is defined by, relative to the repository root. A change to one is a change to the program. */
export const PROGRAM_SOURCES: readonly string[] = [
  "packages/cli/test/fixtures/drt-post-state/backward.ts",
  "packages/cli/test/fixtures/drt-post-state/module.ts",
  "packages/cli/test/fixtures/drt-post-state/tsconfig.json",
]
export const SEED = 0x5eed4061
export const CASES = 200
const HASH = "0".repeat(64)

/** The generated Lean of the program: the module and its oracle, keyed by the path inside a workspace. */
export interface ProgramFiles {
  /** The module's Lean file, relative to a workspace (`TsLeanProject/Backward.lean`). */
  readonly moduleFile: string
  /** The module's oracle file (`TsLeanProject/Backward/Oracle.lean`). */
  readonly oracleFile: string
  /** Every generated file, by path. */
  readonly files: Readonly<Record<string, string>>
}

/** The program translated as ONE program under {@link PROJECT_LEAN_ROOT} (what `buildProgramOracle` writes). */
export function programFiles(): ProgramFiles {
  const translation = translate([MODULE], { root: PROJECT_LEAN_ROOT })
  const moduleFile = translation.modules.get(PATH)!.file
  const oracleFile = `${moduleFile.replace(/\.lean$/, "")}/Oracle.lean`
  if (translation.files[oracleFile] === undefined) throw new Error(`the translation has no ${oracleFile}`)
  return { moduleFile, oracleFile, files: translation.files }
}

/** The program's generated Lean files that carry its functions and their oracle entries, `[{ file, text }]`, in a
 * fixed order (module first). */
export function programLean(): { readonly file: string; readonly text: string }[] {
  const { moduleFile, oracleFile, files } = programFiles()
  return [moduleFile, oracleFile].map((file) => ({ file, text: files[file]! }))
}

/** The module path of the program as an APP of a corpus (`apps/backward.ts`: under the corpus scope prefix). */
export const APP_PATH = `${CORPUS.scopePrefix}${PATH}`

/** The program as an app of a corpus (T-RUN-12): its TSIR re-pathed under `apps/` (every id and span names the new path),
 * the functions `keep` selects (default: all), translated and written as the TSIR goldens and the Lean corpus a
 * repository would carry. `goldens` are the files of `fixtures/golden/tsir`, `lean` those under `lean/` (including
 * `TsLeanCorpus/Apps/Backward.lean` and its `Backward/Oracle.lean`), `source` the TypeScript file the Node side loads
 * (`fixtures/apps/backward.ts`). Dropping a function drops its shape from the corpus: a corpus with a backward function but
 * none that throws is `keep: (n) => n !== "bumpGuarded"`. */
export function appCorpus(keep: (name: string) => boolean = () => true): {
  readonly goldens: Readonly<Record<string, string>>
  readonly lean: Readonly<Record<string, string>>
  readonly source: string
} {
  const moved = JSON.parse(JSON.stringify(MODULE).replaceAll(PATH, APP_PATH)) as TsirModule
  // A golden is the envelope-less module (`assumptions`, `constants`, `externals`, `functions`, `path`, `types`): the
  // hand-built module's stand-ins for the rest (`contentHash`, `project`, `dependencies`, `diagnostics`) are dropped.
  const module = { assumptions: moved.assumptions, constants: moved.constants, externals: moved.externals, functions: moved.functions.filter((f) => keep(f.name)), path: moved.path, types: moved.types } as TsirModule
  const goldens = tsirGoldenFiles({ program: { modules: [module], diagnostics: [] }, outcomes: [], realmReliances: [] } as never, { prefix: CORPUS.scopePrefix, source: CORPUS.source, scope: CORPUS.scope }).files
  const lean = leanCorpusFiles({ refused: [], typeSpans: [] }, [module], { root: CORPUS.leanRoot })
  return { goldens, lean, source: readFileSync(join(FIXTURE, PATH), "utf8") }
}

/** `from` copied to `to` (an APFS clone where there is one: the Lean tree and its build are large). */
function cloneTree(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true })
  if (process.platform === "darwin" && spawnSync("cp", ["-cR", from, to]).status === 0) return
  cpSync(from, to, { recursive: true })
}

/** A repository-shaped root (a fresh directory of the system temp dir, the caller removes it) whose corpus is
 * {@link appCorpus} `(keep)`: `lean/TsLeanCorpus/**` and the program's source files (what `scripts/drt-mutation.mjs --root`
 * reads). `heavy` also makes it a root a real run can use: the Lean library and its warm build cloned from `repository`
 * (the committed corpus replaced by the program's), the lake files, the TSIR goldens and the TypeScript source of the app.
 * `poison` adds a Lean token `stale_c` to the module, so that the `post-ok-stale` / `post-throw-stale` mutants of the
 * parameter `c` (which bind that name) no longer parse while the unmutated module still builds. */
export function makeAppRoot(options: { readonly keep?: (name: string) => boolean; readonly heavy?: boolean; readonly poison?: boolean; readonly repository?: string } = {}): string {
  const repository = options.repository ?? REPO
  const root = mkdtempSync(join(tmpdir(), "tsl-drt-app-root-"))
  const app = appCorpus(options.keep)
  if (options.heavy === true) {
    for (const entry of ["lean", "lakefile.toml", "lean-toolchain", "lake-manifest.json", ".lake"]) {
      if (existsSync(join(repository, entry))) cloneTree(join(repository, entry), join(root, entry))
    }
    rmSync(join(root, "lean/TsLeanCorpus"), { recursive: true, force: true })
    rmSync(join(root, "lean/TsLeanCorpus.lean"), { force: true })
    for (const [name, text] of Object.entries(app.goldens)) {
      mkdirSync(join(root, CORPUS.goldens), { recursive: true })
      writeFileSync(join(root, CORPUS.goldens, name), text)
    }
    mkdirSync(join(root, CORPUS.sourceRoot, "apps"), { recursive: true })
    writeFileSync(join(root, CORPUS.sourceRoot, APP_PATH), app.source)
  }
  for (const [rel, text] of Object.entries(app.lean)) {
    const file = join(root, CORPUS.leanDir, rel)
    mkdirSync(dirname(file), { recursive: true })
    const poisoned = options.poison === true && rel === "TsLeanCorpus/Apps/Backward.lean" ? text.replace(/^namespace /m, 'syntax "stale_c" : term\n\nnamespace ') : text
    writeFileSync(file, poisoned)
  }
  for (const rel of PROGRAM_SOURCES) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    cpSync(join(repository, rel), join(root, rel))
  }
  return root
}

/** `rewrite` applied to the text of `def <name> ...` (up to the next blank line): it must change it (a seeded bug that
 * edits nothing would prove nothing). */
export function inFunction(text: string, name: string, rewrite: (body: string) => string): string {
  const start = text.indexOf(`\ndef ${name} `)
  if (start < 0) throw new Error(`no generated def ${name}`)
  const end = text.indexOf("\n\n", start + 1)
  const body = text.slice(start, end < 0 ? text.length : end)
  const changed = rewrite(body)
  if (changed === body) throw new Error(`the seeded rewrite of ${name} changed nothing`)
  return text.slice(0, start) + changed + text.slice(start + body.length)
}

/** Translates the program and builds its oracle in the (empty, caller-owned) directory `dir`, against `repository`
 * (default: this repository); `patch` rewrites the generated module between the write and the Lake build. */
export function buildOracleIn(dir: string, patch: ((moduleText: string) => string) | null, repository: string = REPO): OracleCommand {
  const real = processToolchain(resolveLake())
  const moduleFile = programFiles().moduleFile
  const tc: LeanToolchain = patch === null ? real : {
    id: real.id,
    elaborate: (workspace, program) => real.elaborate(workspace, program),
    version: (workspace) => real.version(workspace),
    build: (workspace, targets) => {
      const file = join(workspace, moduleFile)
      writeFileSync(file, patch(readFileSync(file, "utf8")))
      return real.build(workspace, targets)
    },
  }
  const built = buildProgramOracle(tc, { modules: [MODULE], repository }, dir)
  if ("unavailable" in built) throw new Error(built.unavailable)
  return built
}

/** {@link buildOracleIn} in a fresh directory of the system temp dir; the caller removes the returned `dir`. */
export function buildOracleOf(patch: ((moduleText: string) => string) | null, repository: string = REPO): { readonly oracle: OracleCommand; readonly dir: string } {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-post-"))
  return { oracle: buildOracleIn(dir, patch, repository), dir }
}

/** The functions DRT runs over the program, with the codec and literal pools. */
export const corpus = corpusFunctions([MODULE], FIXTURE)
export const fnOf = (name: string): DrtFunction => corpus.functions.find((f) => f.name === name)!

export const options = (oracle: OracleCommand, functions: readonly DrtFunction[], cases: number = CASES, seed: number = SEED): DrtOptions => ({
  functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: PATH, tsirHash: HASH }],
  seed, casesPerFunction: cases, timeoutMs: 8000, profile: "test", maxShrinks: 60,
})

/** The DRT gate over every function of the program against `oracle`. */
export const runProgram = (oracle: OracleCommand, cases: number = CASES, seed: number = SEED): Promise<DrtReport> => runDrt(options(oracle, corpus.functions, cases, seed))

/** Re-run a reported minimal input on fresh processes: it must diverge with the same kind. */
export async function rerunMinimal(report: DrtReport, fn: DrtFunction, oracle: OracleCommand): Promise<string> {
  const d = report.divergences.find((x) => x.key === fn.key)!
  const args = argsFromJson(d.minimal!.input)
  const c = { index: 0, args, request: JSON.stringify({ fn: fn.key, args: d.minimal!.input }), illTyped: false, illTypedReason: null, outside: null }
  const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 8000, oracle }, "per-call")
  try {
    const { verdict } = await probe.runCase(fn, c)
    return verdict!.bucket === "divergence" ? verdict!.kind : verdict!.bucket
  } finally {
    probe.close()
  }
}

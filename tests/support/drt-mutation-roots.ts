import { spawn, spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { APP_PATH, PROGRAM_SOURCES, appCorpus } from "../../packages/cli/test/support/drt-post-state-program.ts"

/* What the tests of the post-state mutants share (T-RUN-11, T-RUN-12): the script as a process, and roots to run it on.
 * `tests/drt-mutation-post-state.test.ts` starts no mutant and is in every check; `tests/drt-mutation-real-runs.test.ts`
 * runs mutants, so only the `local` profile runs it (D-21). */

const REPO = resolve(import.meta.dirname, "../..")

/** The folders to remove at the end of a test file ({@link removeScratch}). */
export const scratch: string[] = []
export function removeScratch(): void {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
}

const CORPUS_GOLDENS = "fixtures/golden/tsir"
const CORPUS_SOURCE_ROOT = "fixtures"
const CORPUS_LEAN_DIR = "lean"

/** `from` copied to `to` (an APFS clone where there is one: the Lean tree and its build are large). */
function cloneTree(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true })
  if (process.platform === "darwin" && spawnSync("cp", ["-cR", from, to], { timeout: 60_000, killSignal: "SIGKILL" }).status === 0) return
  cpSync(from, to, { recursive: true })
}

/** A repository-shaped root (a fresh directory of the system temp dir, the caller removes it) whose corpus is
 * {@link appCorpus} `(keep)`: `lean/TsLeanCorpus/**` and the program's source files (what `scripts/drt-mutation.mjs --root`
 * reads). `heavy` also makes it a root a real run can use: the Lean library and its warm build cloned from `repository`
 * (the committed corpus replaced by the program's), the lake files, the TSIR goldens and the TypeScript source of the app.
 * `poison` adds a Lean token `stale_c` to the module, so that the `post-ok-stale` / `post-throw-stale` mutants of the
 * parameter `c` (which bind that name) no longer parse while the unmutated module still builds. */
function makeAppRoot(options: { readonly keep?: (name: string) => boolean; readonly heavy?: boolean; readonly poison?: boolean; readonly repository?: string } = {}): string {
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
      mkdirSync(join(root, CORPUS_GOLDENS), { recursive: true })
      writeFileSync(join(root, CORPUS_GOLDENS, name), text)
    }
    mkdirSync(join(root, CORPUS_SOURCE_ROOT, "apps"), { recursive: true })
    writeFileSync(join(root, CORPUS_SOURCE_ROOT, APP_PATH), app.source)
  }
  for (const [rel, text] of Object.entries(app.lean)) {
    const file = join(root, CORPUS_LEAN_DIR, rel)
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

/* ------------------------------------------------------------------------------------------------------------------ */
/* T-RUN-12: the script as a process.                                                                                  */
/* ------------------------------------------------------------------------------------------------------------------ */

const SCRIPT = join(REPO, "scripts/drt-mutation.mjs")
const SUPPORT = join(REPO, "packages/cli/test/support/drt-post-state-program.ts")

export interface Ran {
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
}

/** Runs `node <script> <args>` (or, with `program`, a wrapper that calls the script's `main(argv, { program })` with a
 * stub of the synthetic program: `empty` has no function and no source file, `broken` is the real program whose
 * generated module has a Lean error appended, so every mutant of that module fails to compile while the unmutated
 * program, built from the real translation, does not). `tmp` is the child's TMPDIR: whatever the script makes (a
 * scratch tree for a build) lands there. */
export function runScript(args: readonly string[], options: { readonly program?: "empty" | "broken"; readonly tmp?: string } = {}): Promise<Ran> {
  const wrapperDir = options.program === undefined ? null : mkdtempSync(join(tmpdir(), "tsl-drt-mutation-wrapper-"))
  if (wrapperDir !== null) {
    scratch.push(wrapperDir)
    writeFileSync(join(wrapperDir, "run.mjs"), [
      `import { main } from ${JSON.stringify(SCRIPT)}`,
      `import * as real from ${JSON.stringify(SUPPORT)}`,
      "const stub = " + (options.program === "empty"
        ? "{ ...real, PROGRAM_SOURCES: [], programLean: () => [] }"
        : '{ ...real, programLean: () => real.programLean().map((f, i) => (i === 0 ? { ...f, text: `${f.text}\\ndef broken : Nat := "not a number"\\n` } : f)) }'),
      "process.exit(await main(process.argv.slice(2), { program: stub }))",
      "",
    ].join("\n"))
  }
  return new Promise((done) => {
    const child = spawn(process.execPath, [wrapperDir === null ? SCRIPT : join(wrapperDir, "run.mjs"), ...args], { env: { ...process.env, ...(options.tmp === undefined ? {} : { TMPDIR: options.tmp }) }, stdio: ["ignore", "pipe", "pipe"] })
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (c) => { stdout += c })
    child.stderr.on("data", (c) => { stderr += c })
    child.on("close", (code) => done({ code, stdout, stderr }))
  })
}

export const lines = (text: string, re: RegExp): string[] => text.split("\n").filter((l) => re.test(l))
export const privateTmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-tmp-"))
  scratch.push(dir)
  return dir
}
/** A light corpus-shaped root (nothing to build) holding the program's functions `keep` selects as an app. */
export const lightRoot = (keep?: (name: string) => boolean): string => {
  const root = makeAppRoot(keep === undefined ? {} : { keep })
  scratch.push(root)
  return root
}
/** A root a real run can use (the Lean library and its warm build cloned). */
export const heavyRoot = (options: { readonly keep?: (name: string) => boolean; readonly poison?: boolean } = {}): string => {
  const root = makeAppRoot({ ...options, heavy: true })
  scratch.push(root)
  return root
}

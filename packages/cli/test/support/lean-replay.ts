import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach } from "vitest"
import { runCommand } from "../../../../tests/support/run-command.mjs"
import { withLean } from "./fake-lake.ts"

/* What `analyze-lean-replay.test.ts`, `analyze-lean-replay-build.test.ts` and `analyze-lean-replay-real.test.ts` share (one file until T-P6-735). */

export const REPO = resolve(import.meta.dirname, "../../../..")
export const existsSync = (path: string): boolean => {
  try {
    readFileSync(path, "utf8")
    return true
  } catch {
    return false
  }
}
export const CLI = join(import.meta.dirname, "../../src/main.ts")
export const NODE = process.execPath
export const LEAN_REPLAY = join(import.meta.dirname, "../fixtures/analyze-lean-replay")
export const MEMBERS = join(import.meta.dirname, "../fixtures/analyze-members")
export const FAULTS = join(import.meta.dirname, "../fixtures/analyze-faults")
export const FAKE = join(LEAN_REPLAY, "fake-oracle.mjs")

export interface Row {
  module: string
  fn: string
  verdict: string
  query?: string
  reason?: string
  input?: Record<string, unknown>
  made?: readonly { readonly at: string; readonly call?: string }[]
  result?: Record<string, unknown>
  lean?: { k: string; reason?: string; detail?: string; kind?: string; ts?: string; lean?: string }
  findings?: Array<Record<string, unknown>>
  replayStatus?: string
  faults?: Array<{ message: string; afterCall: number }>
}
export interface Report {
  reportVersion: string
  modules: Array<{ path: string; tsirHash: string }>
  summary: Record<string, unknown>
  functions: Row[]
}

const tempDirs: string[] = []
/** Removes after each row what {@link tmp} made for it. */
export const removeTemp = (): void =>
  afterEach(() => {
    for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })
export const tmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-lean-replay-"))
  tempDirs.push(dir)
  return dir
}

export const ENV = (globalThis as unknown as { readonly process: { env: Record<string, string | undefined> } }).process.env

/** For a run that builds an oracle. */
export const BUILDS_MS = 400_000

/** For a run that builds nothing: the dearest here uses 7 s of processor time (T-P6-869). */
export const PROCESSOR_MS = 50_000

/** `limitMs` is by the clock, for a run that builds and may wait for another build. */
export function runCli(args: string[], env: Record<string, string> = {}, limitMs?: number): { code: number; stdout: string; stderr: string } {
  return runCommand(NODE, ["--experimental-strip-types", CLI, ...args], { env: { ...ENV, ...env }, ...(limitMs === undefined ? { processorMs: PROCESSOR_MS } : { limitMs }) })
}

export function analyze(args: string[], env: Record<string, string> = {}, limitMs?: number): { code: number; stdout: string; stderr: string; report: Report; timings: Record<string, unknown> } {
  const out = join(tmp(), "a.json")
  const r = runCli(["analyze", ...args, "--out", out], env, limitMs)
  const read = (path: string): unknown => (r.code === 0 ? JSON.parse(readFileSync(path, "utf8")) : null)
  return { ...r, report: read(out) as Report, timings: read(out.replace(/\.json$/, ".timings.json")) as Record<string, unknown> }
}
/** A run of the command line that several rows look at: the first that asks starts it, so a row alone still has it. A row that compares two runs makes the
 * second one itself. The reports are read, never written. */
export const kept = new Map<string, unknown>()
export const once = <A>(what: string, make: () => A): A => {
  if (!kept.has(what)) kept.set(what, make())
  return kept.get(what) as A
}
export const analyzed = (...args: string[]) => once(args.join(" "), () => analyze(args))
/** The same for a run that builds an oracle. */
export const building = (...args: string[]) => once(args.join(" "), () => analyze(args, {}, BUILDS_MS))
export const rowOf = (report: Report, fn: string, query = "spec"): Row => {
  const row = report.functions.find((r) => r.fn === fn && r.query === query)
  if (row === undefined) throw new Error(`no row ${fn} [${query}] in ${JSON.stringify(report.functions.map((r) => [r.fn, r.query]))}`)
  return row
}

/** Before a build `lake` is asked with `--no-build` what is missing (T-P6-701). This is what Lean 4.34.0 says in a generated workspace of which nothing is built,
 * when the library is: only modules of the workspace are missing, so its build writes nowhere else and takes no lock of the repository. To see the text again:
 * `lake build tsl-oracle` in the repository, `ts-lean analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --keep-workspace`, and, in
 * the workspace that it names, without its `.lake`: `lake build --no-build tsl-oracle`. The name before the dot is the library of the workspace. */
const OWN_MODULES_MISSING = `root=$(sed -n '/^\\[\\[lean_lib\\]\\]$/ { n; s/^name = "\\(.*\\)"$/\\1/p; q; }' lakefile.toml)
cat <<END
✖ [34/75] Building $root.External
error: target is out-of-date and needs to be rebuilt
✖ [35/75] Building $root.Shapes
error: target is out-of-date and needs to be rebuilt
Some required targets logged failures:
- $root.External
- $root.Shapes
END
exit 3`
/** An answer that names nothing, as when a lakefile has an error: then anything may be missing, and the build waits for all its locks. */
export const NAMES_NOTHING = "exit 3"

/** A `lake` stand-in on `TSL_LAKE` (T-RUN-04): `lake env lean --version` reports the pinned version after `versionDelayS`
 * seconds, and `lake build` runs `buildBody` (a shell fragment; `$PWD` is the generated workspace). No Lean runs. The question with `--no-build` gets
 * `missing`, never the body. */
export function fakeLake(dir: string, buildBody: string, versionDelayS = 0, missing = OWN_MODULES_MISSING): string {
  const pinned = /(\d+\.\d+\.\d+)/.exec(readFileSync(join(REPO, "lean-toolchain"), "utf8"))![1]!
  const path = join(dir, "lake")
  writeFileSync(path, `#!/bin/sh\nif [ "$1" = "env" ]; then sleep ${versionDelayS}; echo "Lean (version ${pinned}, aarch64-apple-darwin, commit 0, Release)"; exit 0; fi\ncase " $* " in *" --no-build "*)\n${missing}\n;; esac\n${buildBody}\n`)
  return withLean(path)
}

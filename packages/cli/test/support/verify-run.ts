import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, vi } from "vitest"
import type { ReportStep } from "../../src/commands/verify.ts"
import type { LeanProgram, LeanInspection, LeanToolchain } from "../../src/lean/index.ts"
import { runCommand } from "../../../../tests/support/run-command.mjs"

/** What the `ts-lean verify` tests share: `verify.test.ts` (the corpus, `translate` and the report), `verify-project.test.ts` and
 * `verify-interrupt.test.ts` (one file until T-P6-119). */

/** Does `path` exist (a file or a directory)? */
export function exists(path: string): boolean {
  try {
    readdirSync(join(path, ".."), { withFileTypes: true })
  } catch {
    return false
  }
  return readdirSync(join(path, "..")).includes(path.split("/").pop()!)
}

export const REPO = resolve(import.meta.dirname, "../../../..")
export const CLI = join(REPO, "packages/cli/src/main.ts")
export const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env

export function runCli(args: readonly string[], cwd = REPO, env = ENV): { code: number; stdout: string; stderr: string } {
  // Such a run empties the store of the user, whatever the environment says.
  if (args.includes("--trust-proof-build")) throw new Error("a test starts a run with --trust-proof-build by runTrusting, with a store of its own")
  // A `verify` builds Lean, and the longest rows that call this have 900 s.
  return runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", CLI, ...args], { cwd, env, limitMs: 800_000 })
}

/** The arguments of Node for `ts-lean verify --trust-proof-build` with `store` in place of the store of the user. */
export const trusting = (store: string, args: readonly string[]): readonly string[] => ["--experimental-strip-types", join(import.meta.dirname, "verify-in-store.ts"), store, ...args, "--trust-proof-build"]

export const runTrusting = (store: string, args: readonly string[], env = ENV): { code: number; stdout: string; stderr: string } =>
  runCommand(ENV.NODE_BINARY ?? "node", trusting(store, args), { cwd: REPO, env, limitMs: 800_000 })

/** `ts-lean verify` in a process of its own, with a folder of {@link testStore} in place of the store of the user: what one run builds of a
 * generated library stays there for the next. `vitest.config.ts` turns the store off for every other run. */
export const runInStore = (store: string, args: readonly string[]): { code: number; stdout: string; stderr: string } =>
  runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", join(import.meta.dirname, "verify-in-store.ts"), store, ...args], { cwd: REPO, env: { ...ENV, TSL_BUILD_STORE: "on" }, limitMs: 800_000 })

/** An empty store of builds, as `storeFolder` makes that of the user. */
export function testStore(prefix: string): string {
  const dir = tempDir(prefix)
  mkdirSync(join(dir, ".lake/build"), { recursive: true })
  return dir
}

/** `ts-lean verify` in this process (T-TRK-03), with the given Lean toolchain; the console lines it printed are returned. The command is loaded here and not
 * above: it brings the whole tool, and many test files take only a folder or a project from this module (T-P6-781). */
export async function verifyInProcess(argv: readonly string[], toolchain: LeanToolchain, store: string | null = null): Promise<{ code: number; stdout: string }> {
  const { runVerify } = await import("../../src/commands/verify.ts")
  const lines: string[] = []
  const keep = (...parts: unknown[]): void => {
    lines.push(parts.map(String).join(" "))
  }
  const spies = [vi.spyOn(console, "log").mockImplementation(keep), vi.spyOn(console, "error").mockImplementation(keep)]
  try {
    const code = await runVerify(argv, { toolchain: () => toolchain, store })
    return { code, stdout: lines.join("\n") }
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

/** The real toolchain, wrapped so its `inspect` answers (the kernel audit and the theorem introspection: the
 * ~18 s of a corpus gate that check-steps 49/72/74-78 pay again) are kept; `replay` is the same toolchain whose
 * `inspect` answers from what was kept, in order per program, and fails when a program was never elaborated or
 * a kept answer is left over. `build` and `version` stay real in both. */
export function keptElaborations(real: LeanToolchain): { readonly recording: LeanToolchain; readonly replay: LeanToolchain; readonly unreplayed: () => string[] } {
  const kept = new Map<string, LeanInspection[]>()
  const keyOf = (workspace: string, p: LeanProgram): string => JSON.stringify([workspace, p.name, p.file, p.text])
  return {
    recording: {
      ...real,
      inspect(workspace, program, options) {
        const run = real.inspect(workspace, program, options)
        const key = keyOf(workspace, program)
        kept.set(key, [...(kept.get(key) ?? []), run])
        return run
      },
    },
    replay: {
      ...real,
      inspect(workspace, program) {
        const run = kept.get(keyOf(workspace, program))?.shift()
        if (run === undefined) throw new Error(`replay: ${program.name} (${program.file}) was not elaborated by the first run`)
        return run
      },
    },
    unreplayed: () => [...kept].filter(([, runs]) => runs.length > 0).map(([key]) => (JSON.parse(key) as string[])[1]!),
  }
}

const scratch: string[] = []
export function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(dir)
  return dir
}
/** Removes the directories of `tempDir` when the calling file ends. Each test file calls it: a worker evaluates this module once for
 * all the files it runs (`isolate: false`), so a hook registered here would belong to the first of them only. */
export function removeScratch(): void {
  afterAll(() => {
    for (const d of scratch.splice(0)) rmSync(d, { recursive: true, force: true })
  })
}

export type Report = {
  verdict: string
  steps: ReportStep[]
  theorems: { name: string; status: string; kernelChecked: boolean; axioms: string[]; about: string[]; callers: string[]; assumptions: string[]; equates: boolean; boundaries: string[]; hypotheses: { kind: string; binder: string; type: string; register: string | null; externals: string[] }[] }[]
  declarations: { id: string; extraction: { status: string }; translation: { status: string }; build: string; assumptions: string[]; theorems: { name: string; status: string }[] }[]
  assumptions: { id: string; kind: string; level: string; statement: string; decls: string[]; modules: string[]; inputs?: { decl: string; takes: string[] }[] }[]
  project: { modules: { path: string; tsirHash: string }[]; claimLevels: Record<string, string> }
}

export const PROJECT_TSCONFIG = JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] })

/** A throwaway TypeScript project (outside the repository). */
export function tsProject(files: Readonly<Record<string, string>>): string {
  const dir = tempDir("tsl-verify-project-")
  writeFileSync(join(dir, "tsconfig.json"), PROJECT_TSCONFIG)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

export const DOUBLE = "export function double(n: number): number {\n  return n * 2\n}\n"

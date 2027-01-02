import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { beforeAll } from "vitest"
import { ROW_OF_COMMANDS_MS, runCommand } from "../../../../tests/support/run-command.mjs"

/** T-P6-870: the programs of a test file are compiled by one compiler and run by one Node, in place of one of each for every program.
 *
 * Each program still sees only itself. The compiler builds each `tsconfig.json` as a project of its own (`tsc -b`), and what it says of one is
 * an error of that one only. In Node each run is a thread of its own (`programs-in-node.mjs`): its built-ins, its modules, `require.cache`,
 * `process.argv` and `process.exit` are its own. What a thread shares with the next one is what the system has: files, and the id of the process. */

export interface WrittenProgram {
  /** Its folder, with a `tsconfig.json` that writes to `out`. */
  readonly dir: string
  /** The arguments of each run of `out/run.mjs`. */
  readonly runs: readonly (readonly string[])[]
  /** What is to be written into `out` after the compiler, `run.mjs` among it. */
  readonly out: Readonly<Record<string, string>>
  /** A run is stopped after so much processor time, in ms; not given: 20 s. */
  readonly processorMs?: number
  /** A run is stopped when it has stood still for so long, in ms; not given: 60 s. */
  readonly stillMs?: number
}

export interface RunProgram {
  readonly dir: string
  /** What each run wrote. Throws what the compiler says of the program, or how a run ended that did not end well. */
  outputs(): readonly string[]
}

/** What a run said: its output, or how it failed. */
type Said = { readonly output: string } | { readonly failed: string }

/** The processor time of the compiler and of the Node of all programs: about ten times what the largest list needs. Each run has its own, smaller limit
 * beside that (`programs-in-node.mjs`). */
const COMMAND_MS = 300_000

/** The lines of `tsc -b` about each of the projects `dirs`; it ran in `from`, and writes each path from there. An error without a path, of a type library
 * that is missing for example, can be of any of them: it is an error for all. */
export function errorsOf(text: string, from: string, dirs: readonly string[]): ReadonlyMap<string, string> {
  const errors = new Map<string, string>()
  let of: string | undefined
  for (const line of text.split("\n").filter((one) => one !== "")) {
    // An indented line goes on with the error before it.
    if (!/^\s/.test(line)) {
      const named = /^(.*?)\(\d+,\d+\): error /.exec(line)?.[1]
      of = named === undefined ? undefined : dirs.find((dir) => resolve(from, named).startsWith(`${dir}/`))
    }
    if (of === undefined) throw new Error(`the compiler says what belongs to no program: ${line}\nAll that it said:\n${text}`)
    errors.set(of, `${errors.get(of) ?? ""}${line}\n`)
  }
  return errors
}

/** Compiles and runs them all. */
function runAll(programs: readonly WrittenProgram[]): readonly RunProgram[] {
  const work = mkdtempSync(join(tmpdir(), "tsl-programs-in-node-"))
  try {
    const { code, stdout, stderr } = runCommand(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-b", "--pretty", "false", ...programs.map(({ dir }) => dir)], { cwd: work, processorMs: COMMAND_MS })
    const errors = errorsOf(stdout, work, programs.map(({ dir }) => dir))
    if (code !== 0 && errors.size === 0) throw new Error(`the compiler ended with exit code ${code} and named no program\n${stderr}`)
    const good = programs.filter(({ dir }) => !errors.has(dir))
    for (const { dir, out } of good) for (const [name, text] of Object.entries(out)) writeFileSync(join(dir, "out", name), text)
    const asked = good.flatMap(({ dir, runs, processorMs, stillMs }) => runs.map((args) => ({ file: join(dir, "out", "run.mjs"), args, processorMs, stillMs })))
    writeFileSync(join(work, "asked.json"), JSON.stringify(asked))
    const ran = runCommand(process.execPath, ["--no-warnings", resolve("packages/front/test/support/programs-in-node.mjs"), join(work, "asked.json"), join(work, "said.json")], { cwd: work, processorMs: COMMAND_MS })
    if (ran.code !== 0) throw new Error(`the Node of the programs ended with exit code ${ran.code}\n${ran.stderr}`)
    const said = JSON.parse(readFileSync(join(work, "said.json"), "utf8")) as readonly Said[]
    let next = 0
    return programs.map(({ dir, runs }) => {
      const error = errors.get(dir)
      const own = error === undefined ? said.slice(next, next += runs.length) : []
      return {
        dir,
        outputs: () => {
          if (error !== undefined) throw new Error(`the program does not compile:\n${error}`)
          return own.map((one) => {
            if ("failed" in one) throw new Error(one.failed)
            return one.output
          })
        },
      }
    })
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/** The run of each of `rows`, which `write` writes: made once, before the first test of the file or of the `describe` that this is called in. */
export function programsInNode<Row>(rows: readonly Row[], write: (row: Row) => WrittenProgram): (row: Row) => RunProgram {
  const found = new Map<Row, RunProgram>()
  beforeAll(() => {
    const programs = rows.map(write)
    runAll(programs).forEach((program, i) => found.set(rows[i]!, program))
  }, ROW_OF_COMMANDS_MS)
  return (row) => {
    const program = found.get(row)
    if (program === undefined) throw new Error("this program is not among those that were given to programsInNode")
    return program
  }
}

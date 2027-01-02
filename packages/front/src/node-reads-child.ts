/**
 * Lets the compiler write a project and this Node read what it wrote, for `node-reads.ts`, which starts it (T-P6-860). Nothing of the project runs: Node
 * parses a text when it makes a module or a function of it, every function in it included, and runs it only when it is asked to. (Node 22 finds an `eval` that is
 * written with an escape where it may not stand only when the function is called; `node-syntax.ts` refuses it.)
 *
 * It is a program of its own, which answers one question, or a thread that stays and answers many (T-P6-871). One question leaves nothing for the next one: no text runs, each
 * has a folder of its own, and what Node remembers of a text that it has read is that it reads it. The thread only says whether every file is read, and ends nothing in an error.
 */
import { spawnSync } from "node:child_process"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync } from "node:fs"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { SourceMap } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { SourceTextModule, compileFunction } from "node:vm"
import { isMainThread, workerData } from "node:worker_threads"

import { compilerRun, writtenTo } from "./compiler-runs.ts"
import type { Kept, Question, Unread } from "./node-reads.ts"

/** What Node gives to the function that it makes of a CommonJS file: a `const` at the top of the file cannot have one of these names. */
const WRAPPER = ["exports", "require", "module", "__filename", "__dirname"]

/** In the thread that stays: who waits for its answer does not wait for ever, and a thread does not end while it waits for a program. */
const COMPILER_LIMIT_MS = 30_000
const MAP = "\n//# sourceMappingURL=data:application/json;base64,"

/** The error of Node for a text that it does not read, with the place that it names. */
function errorOf(written: string, isEsModule: boolean): { readonly message: string; readonly line?: number; readonly column?: number } | undefined {
  // Node takes a mark of the order of bytes away from a module, and not from a CommonJS file, where it is a space like another: a `#!` after it is no comment there.
  const text = isEsModule ? written.replace(/^\uFEFF/, "") : written
  try {
    if (isEsModule) new SourceTextModule(text)
    else compileFunction(text, WRAPPER)
    return undefined
  } catch (error) {
    const { name, message: what, stack } = error as Error
    const message = `${name}: ${what}`
    // For a module `SourceTextModule` names no place; `--check`, which only reads too, does.
    const said = isEsModule && isMainThread ? spawnSync(process.execPath, ["--check", "--input-type=module", "-"], { input: text, encoding: "utf8" }).stderr : (stack ?? "")
    const [, line, before] = /^.*:(\d+)\n.*\n(\s*)\^/.exec(said) ?? []
    return line === undefined || before === undefined ? { message } : { message, line: Number(line) - 1, column: before.length }
  }
}

/** Lets the compiler write the files of `tsconfig` below `out`. It gives what the compiler said. */
function write(tsconfig: string, out: string, keepsJsx: boolean): string {
  const { program, args } = compilerRun({ for: "parser", tsconfig, out, keepsJsx })
  const { error, stdout } = spawnSync(program, args, { encoding: "utf8", maxBuffer: 2 ** 28, ...(isMainThread ? {} : { timeout: COMPILER_LIMIT_MS }) })
  if (error !== undefined) throw error
  return stdout
}

function answer({ tsconfigs, files, keepsJsx }: Question, folder: string): ReadonlyArray<Unread> {
  const outs = tsconfigs.map((tsconfig, index) => {
    const out = join(folder, String(index))
    return { out, said: write(tsconfig, out, keepsJsx) }
  })
  const placeOf = (file: string): string | undefined => {
    const name = file.replace(/\.([cm]?)[jt]sx?$/, ".$1js")
    return outs.map(({ out }) => writtenTo(out, name)).find((path) => existsSync(path))
  }
  // A file that the project reaches through `node_modules`, such as the source of a package of the workspace, is written only when the project names it.
  const left = files.filter(({ file }) => placeOf(file) === undefined).map(({ file }) => file)
  if (left.length > 0) {
    const [tsconfig, out] = [join(folder, "tsconfig.json"), join(folder, "left")]
    writeFileSync(tsconfig, JSON.stringify({ extends: tsconfigs[0], files: left, include: [], references: [] }))
    outs.push({ out, said: write(tsconfig, out, keepsJsx) })
  }
  return files.flatMap(({ file, isEsModule, asWritten }): ReadonlyArray<Unread> => {
    const own = asWritten === undefined ? undefined : errorOf(readFileSync(file, "utf8"), asWritten)
    if (own !== undefined) return [{ file, version, isWritten: true, ...own }]
    const at = placeOf(file)
    if (at === undefined) throw new Error(`The compiler wrote no JavaScript for ${file}.\n${outs.map(({ said }) => said.slice(0, 2000)).join("\n")}`)
    const text = readFileSync(at, "utf8")
    const found = errorOf(text, isEsModule)
    if (found === undefined) return []
    // The last one: the program itself can hold such a line.
    const map = Uint8Array.from(atob(text.slice(text.lastIndexOf(MAP) + MAP.length).trim()), (byte) => byte.charCodeAt(0))
    const entry = found.line === undefined ? {} : new SourceMap(JSON.parse(new TextDecoder().decode(map))).findEntry(found.line, found.column ?? 0)
    return [{ file, message: found.message, version, ...(entry.originalLine === undefined || entry.originalColumn === undefined ? {} : { line: entry.originalLine, column: entry.originalColumn }) }]
  })
}

const { version } = process as unknown as { readonly version: string }

function answerOf(question: Question): ReadonlyArray<Unread> {
  const folder = mkdtempSync(join(tmpdir(), "ts-lean-reads-"))
  try {
    return answer(question, folder)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

if (isMainThread) console.log(JSON.stringify(answerOf(JSON.parse(readFileSync(0, "utf8")) as Question)))
else {
  const { port, turn } = workerData as Kept
  const tell = (now: number): void => {
    Atomics.store(turn, 0, now)
    Atomics.notify(turn, 0)
  }
  process.on("exit", () => tell(-1))
  port.on("message", (message) => {
    const { asked, question } = message as { readonly asked: number; readonly question: Question }
    let isRead = false
    try {
      isRead = answerOf(question).length === 0
    } catch {
      // The Node that is asked next says what it is.
    }
    port.postMessage({ asked, isRead })
    tell(asked)
  })
}

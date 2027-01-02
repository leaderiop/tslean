/**
 * Lets the compiler write a project and this Node read what it wrote, for `node-reads.ts`, which starts it (T-P6-860). Nothing of the project runs: Node
 * parses a text when it makes a module or a function of it, every function in it included, and runs it only when it is asked to. (Node 22 finds an `eval` that is
 * written with an escape where it may not stand only when the function is called; `node-syntax.ts` refuses it.)
 *
 * It is a program of its own, because Node gives `SourceTextModule`, its parser for an ES module, only to a process with `--experimental-vm-modules`.
 */
import { spawnSync } from "node:child_process"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync } from "node:fs"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { SourceMap } from "node:module"
import { tmpdir } from "node:os"
import { join, parse } from "node:path"
import { SourceTextModule, compileFunction } from "node:vm"

import { LEFT_OUT_OF_JAVASCRIPT } from "./compiler-options.ts"
import type { Question, Unread } from "./node-reads.ts"

/** What Node gives to the function that it makes of a CommonJS file: a `const` at the top of the file cannot have one of these names. */
const WRAPPER = ["exports", "require", "module", "__filename", "__dirname"]

/** The JavaScript of a project as its own options ask for it, and nothing beside it: each option of the project that is not about JavaScript is taken away
 * (`null`), so none makes the compiler write another file, such as `generateTrace` into the folder of the project. No type decides what is written, so nothing is checked
 * and no library is read. */
const WRITES = Object.entries({
  ...Object.fromEntries(LEFT_OUT_OF_JAVASCRIPT.map((name) => [name, "null"])),
  noEmit: "false", noCheck: "true", noLib: "true", inlineSourceMap: "true",
  // `force` puts an `export {}` into JavaScript that is CommonJS by hand.
  moduleDetection: "auto",
}).flatMap(([name, value]) => [`--${name}`, value])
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
    const said = isEsModule ? spawnSync(process.execPath, ["--check", "--input-type=module", "-"], { input: text, encoding: "utf8" }).stderr : (stack ?? "")
    const [, line, before] = /^.*:(\d+)\n.*\n(\s*)\^/.exec(said) ?? []
    return line === undefined || before === undefined ? { message } : { message, line: Number(line) - 1, column: before.length }
  }
}

/** Lets the compiler write the files of `tsconfig` below `out`. Each goes to its whole path there, so none lands elsewhere. It gives what the compiler said. */
function write(compiler: string, tsconfig: string, out: string, keepsJsx: boolean): string {
  // JSX that is left for a bundler is written as calls: Node is not asked about it.
  const { error, stdout } = spawnSync(compiler, ["-p", tsconfig, ...WRITES, "--rootDir", parse(tsconfig).root, "--outDir", out, ...(keepsJsx ? ["--jsx", "react"] : [])], { encoding: "utf8", maxBuffer: 2 ** 28 })
  if (error !== undefined) throw error
  return stdout
}

function answer({ compiler, tsconfigs, files, keepsJsx }: Question, folder: string): ReadonlyArray<Unread> {
  const outs = tsconfigs.map((tsconfig, index) => {
    const out = join(folder, String(index))
    return { out, said: write(compiler, tsconfig, out, keepsJsx) }
  })
  const placeOf = (file: string): string | undefined => {
    const name = file.slice(parse(file).root.length).replace(/\.([cm]?)[jt]sx?$/, ".$1js")
    return outs.map(({ out }) => join(out, name)).find((path) => existsSync(path))
  }
  // A file that the project reaches through `node_modules`, such as the source of a package of the workspace, is written only when the project names it.
  const left = files.filter(({ file }) => placeOf(file) === undefined).map(({ file }) => file)
  if (left.length > 0) {
    const [tsconfig, out] = [join(folder, "tsconfig.json"), join(folder, "left")]
    writeFileSync(tsconfig, JSON.stringify({ extends: tsconfigs[0], files: left, include: [], references: [] }))
    outs.push({ out, said: write(compiler, tsconfig, out, keepsJsx) })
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
const question = JSON.parse(readFileSync(0, "utf8")) as Question
const folder = mkdtempSync(join(tmpdir(), "ts-lean-reads-"))
try {
  console.log(JSON.stringify(answer(question, folder)))
} finally {
  rmSync(folder, { recursive: true, force: true })
}

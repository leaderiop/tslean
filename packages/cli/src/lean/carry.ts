import { mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { LeanToolchainError, LeanToolchainTimeout } from "./adapter.ts"
import type { OtherProgram, Theirs } from "./adapter.ts"
import { BUILT, alteredIn, alteredLine, isFile } from "./built.ts"
import type { Wall } from "./wall.ts"

/** No program that says something which the report believes opens a compiled file of a proof library (T-P6-474). The code of the library makes these
 * files, and who opens one follows its pointers. So `tsl-carry give` opens them, behind the wall, where it can write into one pipe and nowhere
 * else, and gives their declarations out as plain data. When nothing of it is left, `tsl-carry take` reads that data, strictly, and writes compiled
 * files of its own into a folder that is made only then. The judge (`judge-library.ts`) opens these in the place of the library's, and the kernel
 * checks each declaration in them. Both programs are in `lean/TsLeanCarry`, where the form of the data is described.
 *
 * What the giver says beside the declarations may be wrong: the line of one, its module, what a module imports, how many entries an extension has. None
 * of it makes a theorem hold, and an import can name only a module that was known before. What it leaves out is missing in the report. */

export const CARRIER = "tsl-carry"
/** How long each of the two may take. All of Lean's own library takes them 13 s. */
const LIMIT_MS = 15 * 60_000
/** The most data that is taken: 33 MB for all of Lean's own library. */
const LIMIT_BYTES = 1024 * 1024 * 1024
/** A program of ours that meets a state which cannot be ends there, and does not go on with something else. The program has no copy of Lean in it:
 * the system finds that in `toolchain` by the one name or the other. */
const strict = (toolchain: string): Readonly<Record<string, string>> => ({ LEAN_ABORT_ON_PANIC: "1", LD_LIBRARY_PATH: toolchain, DYLD_LIBRARY_PATH: toolchain })

/** Runs a program and gives what it wrote. */
export type RunProgram = (args: readonly string[], cwd: string, program: OtherProgram) => { readonly exit: number; readonly output: string; readonly bytes: Uint8Array }

export interface CarryRequest {
  readonly theirs: Theirs
  /** The folders of our own compiled modules. No module of a library has the first part of a name there, nor of one in `toolchain`. */
  readonly ours: readonly string[]
  /** The folder of the toolchain's compiled modules and libraries. */
  readonly toolchain: string
  /** `null` where the code of the library ran without one. */
  readonly wall: Wall | null
  readonly env: OtherProgram["env"]
  readonly run: RunProgram
  readonly limitMs?: number
}

/** The compiled files that the judge opens. */
export interface Carried {
  readonly folder: string
  /** What was carried, for the report. */
  readonly said: string
  remove(): void
}

/** The declarations of a proof library could not be had. To ask again gives nothing else, and can take as long. */
export class NotCarried extends LeanToolchainError {
  constructor(why: string) {
    super(`the declarations of the proof library could not be read, so nothing is known of it: ${why}`, [CARRIER])
    this.name = "NotCarried"
  }
}

const pathOf = (module: string): string => module.split(".").join("/")

/** The compiled file of `module`, in exactly one of `folders`. */
function fileOf(module: string, folders: readonly string[]): string {
  const files = folders.map((folder) => join(folder, `${pathOf(module)}.olean`)).filter(isFile)
  if (files.length !== 1) throw new Error(`the compiled file of the module ${module} is ${files.length === 0 ? `in none of ${folders.join(", ")}` : `in more than one place: ${files.join(" and ")}`}`)
  return files[0]!
}

/** The last line that a program wrote, in signs that can be shown. */
const lastLine = (output: string): string => (output.trim().split("\n").at(-1) ?? "").replaceAll(/[^\x20-\x7e]/g, "?").slice(0, 300)

/** Throws a {@link NotCarried} that says what went wrong: where the data cannot be had or is not of its form, nothing is known of the library. */
export function carry({ theirs, ours, toolchain, wall, env, run, limitMs = LIMIT_MS }: CarryRequest): Carried {
  const fail = (why: string): never => {
    throw new NotCarried(why)
  }
  const call = (mode: string, args: readonly string[], cwd: string, program: OtherProgram): ReturnType<RunProgram> => {
    try {
      const r = run(args, cwd, { ...program, shown: [CARRIER, mode], limit: { timeoutMs: limitMs, maxBuffer: LIMIT_BYTES } })
      return r.exit === 0 ? r : fail(`${CARRIER} ${mode} ended with code ${r.exit}: ${lastLine(r.output)}`)
    } catch (error) {
      if (error instanceof LeanToolchainTimeout) return fail(`${CARRIER} ${mode} did not end within ${limitMs} ms`)
      if (error instanceof LeanToolchainError && !(error instanceof NotCarried)) return fail(lastLine(error.message))
      throw error
    }
  }
  const altered = alteredLine(alteredIn(theirs.packages, theirs.modules), "nothing is known of it")
  if (altered !== null) fail(altered)
  const folders = theirs.packages.map((dir) => join(dir, BUILT))
  for (const root of new Set(theirs.modules.map((module) => module.split(".")[0]!))) {
    const taken = [...ours, toolchain].filter((folder) => !folders.includes(folder)).find((folder) => isFile(join(folder, `${root}.olean`)) || statSync(join(folder, root), { throwIfNoEntry: false })?.isDirectory() === true)
    if (taken !== undefined) fail(`its modules are named ${root}…, as those in ${taken}`)
  }
  let files: readonly (readonly [string, string])[] = []
  try {
    files = theirs.modules.map((module) => [module, fileOf(module, folders)])
  } catch (error) {
    fail((error as Error).message)
  }
  const asked = mkdtempSync(join(tmpdir(), "tsl-give-"))
  let data: Uint8Array
  try {
    const list = join(asked, "modules")
    writeFileSync(list, files.map(([module, file]) => `${module}\t${file}\n`).join(""), "utf8")
    const args = ["give", list]
    if (wall === null) data = call("give", args, asked, { path: theirs.program, env: { ...env, ...strict(toolchain) } }).bytes
    else {
      // Only the folders with the compiled files: the giver has no use for a source, and nobody would see that it read one.
      const walled = wall.start(theirs.program, args, { cwd: asked, reads: [asked, theirs.program, ...folders.filter((folder) => statSync(folder, { throwIfNoEntry: false }) !== undefined)], env: strict(toolchain) })
      data = call("give", walled.args, asked, { path: walled.path, env: walled.env }).bytes
    }
  } finally {
    rmSync(asked, { recursive: true, force: true })
  }
  // Made now, when no process of the giver is left: nobody could name it before.
  const own = realpathSync(mkdtempSync(join(tmpdir(), "tsl-carried-")))
  const remove = (): void => rmSync(own, { recursive: true, force: true })
  try {
    const [from, request, folder] = [join(own, "data"), join(own, "request"), join(own, "lean")]
    writeFileSync(from, data)
    writeFileSync(request, [...theirs.modules.map((module) => `module\t${module}\n`), ...theirs.known.map((module) => `known\t${module}\n`), ...theirs.counted.map((name) => `count\t${name}\n`)].join(""), "utf8")
    const r = call("take", ["take", from, request, folder], own, { path: theirs.program, env: { ...env, ...strict(toolchain) } })
    rmSync(from)
    const { declarations, left, others } = JSON.parse(new TextDecoder().decode(r.bytes)) as { readonly declarations: number; readonly left: readonly string[]; readonly others: readonly string[] }
    // An import says which file the judge opens next.
    const strange = others.find((module) => !/^\w+(?:\.\w+)*$/.test(module) || !isFile(join(toolchain, `${pathOf(module)}.olean`)))
    if (strange !== undefined) fail(`a module of it imports ${lastLine(strange)}, which is no module of the library or of Lean, and none that its sources lead to`)
    return { folder, said: `${declarations} declarations of ${theirs.modules.length} modules read as plain data, without what ${left.length} extensions say there for tactics, the compiler and the printer`, remove }
  } catch (error) {
    remove()
    throw error
  }
}

/** The folder of the toolchain's own compiled modules, from the path of its `lean`. */
export const toolchainModules = (lean: string): string => join(dirname(dirname(lean)), "lib/lean")

import { createHash } from "node:crypto"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { auditPackages, readLakefile } from "./lakefile.ts"
import { sourceFiles } from "./source-scan.ts"

/** What lies in a workspace, before and after the build of a proof library (T-P6-465). That build runs the library's code
 * while the generated library is already there, and a theorem about `f` is about the `f` of the file that Lean then reads.
 * So the files are marked before, and compared once everything that `verify` says has been read.
 *
 * A change that is undone is seen too: no program sets the time of a file's last change. What cannot be seen is a file that
 * was altered before the run, by a build outside `verify`. */

interface FileMark {
  /** Its SHA-256, its inode, its size and the time of its last change, in nanoseconds. */
  readonly mark: string
  readonly kind: "compiled" | "source" | "setting"
  /** The Lean module that the file is of; `null` for a setting. */
  readonly module: string | null
}

/** Each file by its path. */
export type FileMarks = ReadonlyMap<string, FileMark>

/** The mark of a file. Any one of the four that differs is a change. */
export const markOf = (bytes: Uint8Array, stat: { readonly ino: bigint; readonly size: bigint; readonly ctimeNs: bigint }): string =>
  `${createHash("sha256").update(bytes).digest("hex")} ${stat.ino} ${stat.size} ${stat.ctimeNs}`

const COMPILED = /\.olean(?:\.server|\.private)?$/
/** What says which toolchain and which packages a workspace has. */
const SETTINGS = ["lean-toolchain", "lakefile.toml", "lakefile.lean", "lake-manifest.json"]

/** Where Lake puts the compiled modules of a package. */
const BUILT = [".lake", "build", "lib", "lean"]

const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true
const moduleOf = (parts: readonly string[], ending: RegExp): string => parts.join(".").replace(ending, "")

/** The compiled modules, the sources and the settings of the package at `workspace` and of all that it requires. A folder that
 * is a link is not entered; {@link changedFiles} names a module whose compiled file was not found. */
export function workspaceMarks(workspace: string): FileMarks {
  const marks = new Map<string, FileMark>()
  const add = (path: string, kind: FileMark["kind"], module: string | null): void => {
    marks.set(path, { mark: markOf(readFileSync(path), statSync(path, { bigint: true })), kind, module })
  }
  const visit = (dir: string, inside: readonly string[]): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const parts = [...inside, entry.name]
      if (entry.isDirectory()) visit(join(dir, entry.name), parts)
      else if (COMPILED.test(entry.name)) add(join(dir, entry.name), "compiled", moduleOf(parts, COMPILED))
    }
  }
  for (const name of auditPackages(workspace).packages) {
    const dir = resolve(workspace, name)
    for (const file of SETTINGS) if (isFile(join(dir, file))) add(join(dir, file), "setting", null)
    if (statSync(join(dir, ...BUILT), { throwIfNoEntry: false }) !== undefined) visit(join(dir, ...BUILT), [])
    if (!isFile(join(dir, "lakefile.toml"))) continue
    for (const library of readLakefile(dir).libraries) {
      const root = join(library.srcDir).replace(/\/$/, "")
      for (const file of sourceFiles(library, dir)) add(join(dir, file), "source", moduleOf((root === "." ? file : file.slice(root.length + 1)).split("/"), /\.lean$/))
    }
  }
  return marks
}

export interface Changes {
  /** Paths that are not in `after` as they were in `before`, sorted: settings, sources that are not of the proof library, and
   * the compiled files of `modules`. */
  readonly files: readonly string[]
  /** Those of `modules` whose compiled file was not found in `before`, so that nobody can say whether it changed. */
  readonly unmarked: readonly string[]
}

/** What changed while the library `proofs` was built and read. `modules` are the generated library and all that it imports. A
 * compiled file of any other module may have been built in between, and is not named. */
export function changedFiles(before: FileMarks, after: FileMarks, { modules, proofs }: { readonly modules: readonly string[]; readonly proofs: string | null }): Changes {
  const generated = new Set(modules)
  const concerns = ({ kind, module }: FileMark): boolean =>
    module === null || (kind === "compiled" ? generated.has(module) : proofs === null || (module !== proofs && !module.startsWith(`${proofs}.`)))
  const files = [...new Set([...before.keys(), ...after.keys()])].filter((path) => {
    const [was, is] = [before.get(path), after.get(path)]
    return was?.mark !== is?.mark && concerns((was ?? is)!)
  })
  const found = new Set([...before].flatMap(([path, { kind, module }]) => (kind === "compiled" && path.endsWith(".olean") ? [module] : [])))
  return { files: files.sort(), unmarked: modules.filter((name) => !found.has(name)).sort() }
}

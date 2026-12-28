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

/** Each file by its real path: its SHA-256, its inode, its size and the time of its last change, in nanoseconds. */
export type FileMarks = ReadonlyMap<string, string>

/** The mark of a file. Any one of the four that differs is a change. */
export const markOf = (bytes: Uint8Array, stat: { readonly ino: bigint; readonly size: bigint; readonly ctimeNs: bigint }): string =>
  `${createHash("sha256").update(bytes).digest("hex")} ${stat.ino} ${stat.size} ${stat.ctimeNs}`
const mark = (path: string): string => markOf(readFileSync(path), statSync(path, { bigint: true }))

const COMPILED = /\.olean(?:\.server|\.private)?$/
/** What says which toolchain and which packages a workspace has. */
const SETTINGS = ["lean-toolchain", "lakefile.toml", "lakefile.lean", "lake-manifest.json"]

/** Where Lake puts the compiled modules of a package. */
const BUILT = [".lake", "build", "lib", "lean"]

const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true

/** The compiled modules, the sources and the settings of the package at `workspace` and of all that it requires. */
export function workspaceMarks(workspace: string): FileMarks {
  const marks = new Map<string, string>()
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) visit(path)
      else if (COMPILED.test(entry.name)) marks.set(path, mark(path))
    }
  }
  for (const name of auditPackages(workspace).packages) {
    const dir = resolve(workspace, name)
    for (const file of SETTINGS) if (isFile(join(dir, file))) marks.set(join(dir, file), mark(join(dir, file)))
    if (statSync(join(dir, ...BUILT), { throwIfNoEntry: false }) !== undefined) visit(join(dir, ...BUILT))
    if (!isFile(join(dir, "lakefile.toml"))) continue
    for (const library of readLakefile(dir).libraries) for (const file of sourceFiles(library, dir)) marks.set(join(dir, file), mark(join(dir, file)))
  }
  return marks
}

/** The files of `modules`, and the settings, that are not in `after` as they were in `before`; sorted. Another module may
 * have been built between the two, and is not named. */
export function changedFiles(before: FileMarks, after: FileMarks, modules: readonly string[]): readonly string[] {
  const ends = new Set(modules.map((name) => name.split(".").join("/")))
  const settings = new Set(SETTINGS)
  const concerns = (path: string): boolean => {
    const parts = path.split("/")
    if (settings.has(parts.at(-1)!)) return true
    const stem = path.replace(COMPILED, "").replace(/\.lean$/, "").split("/")
    return stem.some((_, i) => ends.has(stem.slice(i).join("/")))
  }
  return [...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path) !== after.get(path) && concerns(path)).sort()
}

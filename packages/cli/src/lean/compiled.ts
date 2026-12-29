import { createHash } from "node:crypto"
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { auditPackages, readLakefile } from "./lakefile.ts"
import { moduleSources, sourceFiles } from "./source-scan.ts"

/** What lies in a workspace, before and after the build of a proof library (T-P6-465). That build runs the library's code
 * while the generated library is already there, and a theorem about `f` is about the `f` of the file that Lean then reads.
 * So the files are marked before, and compared once everything that `verify` says has been read.
 *
 * A change that is undone is seen too: no program sets the time of a file's last change. A file that was altered before the run
 * is held against the trace of its build ({@link alteredModules}). */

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
const BUILD = ".lake/build"
const BUILT = `${BUILD}/lib/lean`

const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true
const moduleOf = (parts: readonly string[], ending: RegExp): string => parts.join(".").replace(ending, "")

/** The compiled modules, the sources and the settings of the package at `workspace` and of all that it requires. A folder that
 * is a link is not entered, and what is no regular file is not read; {@link changedFiles} names a module whose compiled file was not
 * found. */
export function workspaceMarks(workspace: string): FileMarks {
  const marks = new Map<string, FileMark>()
  const add = (path: string, kind: FileMark["kind"], module: string | null): void => {
    marks.set(path, { mark: markOf(readFileSync(path), statSync(path, { bigint: true })), kind, module })
  }
  const visit = (dir: string, inside: readonly string[]): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const parts = [...inside, entry.name]
      if (entry.isDirectory()) visit(join(dir, entry.name), parts)
      // Never opened if it is no file: the code of a library can put a pipe there, and to read it would take for ever.
      else if (entry.isFile() && COMPILED.test(entry.name)) add(join(dir, entry.name), "compiled", moduleOf(parts, COMPILED))
    }
  }
  for (const name of auditPackages(workspace).packages) {
    const dir = resolve(workspace, name)
    for (const file of SETTINGS) if (isFile(join(dir, file))) add(join(dir, file), "setting", null)
    if (statSync(join(dir, BUILT), { throwIfNoEntry: false }) !== undefined) visit(join(dir, BUILT), [])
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

/** Why the compiled file of each of `modules`, which Lean loaded in `workspace`, is not known to be that of its source; `folders` is where
 * Lean looks for modules. Exactly one of them has the file, whatever the order of the search, and it is the build folder of a package
 * that has the source. */
export function misplacedModules(workspace: string, modules: readonly string[], folders: readonly string[]): readonly string[] {
  const real = (path: string): string => (statSync(path, { throwIfNoEntry: false }) === undefined ? path : realpathSync(path))
  const searched = [...new Set(folders.map((folder) => real(resolve(workspace, folder))))]
  const packages = auditPackages(workspace).packages
  return modules.flatMap((name) => {
    const path = name.split(".").join("/")
    const found = searched.filter((folder) => isFile(join(folder, `${path}.olean`)))
    const built = new Set(packages.filter((each) => moduleSources([name], [each], workspace).files.length > 0).map((each) => real(resolve(workspace, each, BUILT))))
    if (found.length === 1 && built.has(found[0]!)) return []
    const where = found.length === 0 ? "in none of the folders where Lean looks" : `in ${found.join(" and ")}`
    return [`the compiled file of the module ${name} is ${where}, and its source is ${built.size === 0 ? "in no package" : `in the package built in ${[...built].join(" or ")}`}: what Lean read is not known to be made from that source`]
  })
}

const MASK = (1n << 64n) - 1n
const FACTOR = 0xc6a4a7935bd1e995n
const times = (a: bigint): bigint => (a * FACTOR) & MASK
const turned = (a: bigint): bigint => a ^ (a >> 47n)

/** What Lake calls a file of these bytes in the trace of the build that made it (`Lake.Hash.ofByteArray`): MurmurHash64A with the
 * seed 11, mixed with 1723. It finds damage and stray changes. Whoever wants another file with the same hash can make one. */
export function lakeHash(bytes: Uint8Array): string {
  const whole = bytes.length - (bytes.length % 8)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let h = 11n ^ times(BigInt(bytes.length))
  for (let i = 0; i < whole; i += 8) h = times(h ^ times(turned(times(view.getBigUint64(i, true)))))
  if (whole < bytes.length) {
    let rest = 0n
    for (let i = whole; i < bytes.length; i++) rest |= BigInt(bytes[i]!) << BigInt(8 * (i - whole))
    h = times(h ^ rest)
  }
  h = turned(times(turned(h)))
  return times(1723n ^ turned(times(h)) ^ FACTOR).toString(16).padStart(16, "0")
}

/** What the build of a module wrote down that it made for Lean to load, or `null`: also where none of it is the `.olean` itself. */
function madeBy(trace: string): readonly string[] | null {
  try {
    const { outputs } = JSON.parse(readFileSync(trace, "utf8")) as { readonly outputs?: { readonly o?: unknown } | null }
    const made = outputs?.o
    return Array.isArray(made) && made.every((each) => typeof each === "string") && made.some((each) => /^[^.]+\.olean$/.test(each)) ? made : null
  } catch {
    return null
  }
}

export interface Altered {
  readonly module: string
  /** The compiled file, and the folder of the build that it lies in. */
  readonly file: string
  readonly folder: string
}

/** The compiled files of `modules`, which Lean loaded in `workspace`, that are not what their build made. Lake never looks at the bytes
 * again: with one of them changed, `lake build` says that all is well, also with `--rehash` (T-P6-615). A module that no package has
 * is for {@link misplacedModules}. */
export function alteredModules(workspace: string, modules: readonly string[]): readonly Altered[] {
  const packages = auditPackages(workspace).packages.map((each) => resolve(workspace, each))
  return modules.flatMap((module) => packages.flatMap((dir) => {
    const path = join(dir, BUILT, module.split(".").join("/"))
    if (!isFile(`${path}.olean`)) return []
    const altered = (ending: string): Altered => ({ module, file: `${path}${ending}`, folder: join(dir, BUILD) })
    const made = madeBy(`${path}.trace`)
    if (made === null) return [altered(".olean")]
    // `<hash>.olean`, and of a file that is a `module` two more: `<hash>.olean.server`, `<hash>.olean.private`.
    return made.flatMap((name) => {
      const ending = name.slice(name.indexOf("."))
      return isFile(`${path}${ending}`) && name === `${lakeHash(readFileSync(`${path}${ending}`))}${ending}` ? [] : [altered(ending)]
    })
  }))
}

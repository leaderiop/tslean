import { copyFileSync, lstatSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { packageLakefile, readLakefile, relativePath, unreadPlace } from "./lakefile.ts"
import type { Lakefile } from "./lakefile.ts"
import { NO_ARTIFACT_CACHE } from "./workspace.ts"
import type { WorkspaceProblem } from "./workspace.ts"

/** The workspace of `ts-lean verify --lake-root` (T-P6-515): a copy of the sources of the user's package and of every package it
 * requires, in a folder of the run. Lake takes a compiled file for that of the source when the trace beside it says so, whoever made
 * both, so none of the user's is there to be taken. The folders of the user are only read.
 *
 * The lakefiles of the copies are written here, from what {@link readLakefile} understood: the name, the libraries and the required
 * packages. A key that it does not know (`buildDir` can name a folder of compiled files) has no effect. */

/** What Lake and Lean make: under any name a library may not hold it. */
const MADE = /\.(?:olean(?:\.server|\.private)?|ilean|ir|trace|hash|c|bc|o|a|so|dylib|dll)$/i

/** A name that is a folder of its own below the workspace. */
const PLAIN = /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u

/** A part of the name of a module. Lean writes any other in «», and our reader of the environment does not find its source. */
const PART = /^[\p{L}_][\p{L}\p{N}_]*$/u

interface Package {
  readonly name: string
  readonly from: string
  readonly to: string
  readonly lakefile: Lakefile
  readonly requires: { readonly name: string; readonly path: string }[]
}

class Refused extends Error {}
const no = (problem: string): never => {
  throw new Refused(problem)
}

/** `path` without a link; itself where nothing is. */
const realOf = (path: string): string => (entry(path) === null ? path : realpathSync(path))

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
/** Do the libraries `a` and `b` share a module name, in whatever case? A library has the module of its name and all below it. */
const overlap = (a: string, b: string): boolean => same(a, b) || a.toLowerCase().startsWith(`${b.toLowerCase()}.`) || b.toLowerCase().startsWith(`${a.toLowerCase()}.`)

const entry = (path: string): ReturnType<typeof lstatSync> | null => {
  try {
    return lstatSync(path)
  } catch {
    return null
  }
}

/** Every regular file at `file` and below `folder`, from `dir`. Anything else, and what Lake or Lean made, is refused by name. */
function libraryFiles(dir: string, srcDir: string, library: string): string[] {
  const files: string[] = []
  const take = (path: string): void => {
    const info = entry(join(dir, path))
    if (info === null) return
    // `dir` has no link in it, so a path that is another one in truth is a link, or lies behind one.
    if (realOf(join(dir, path)) !== join(dir, path)) no(`${join(dir, path)} is a link or lies behind one: the library ${library} is copied, and a link may lead to what nobody looked at. Put the file or the folder itself there`)
    if (info.isDirectory()) {
      for (const { name } of readdirSync(join(dir, path), { withFileTypes: true })) take(join(path, name))
      return
    }
    if (!info.isFile()) no(`${join(dir, path)} is no regular file. Take it out of the folder of the library ${library}`)
    if (MADE.test(path)) no(`${join(dir, path)} is a file that Lake or Lean makes: the library ${library} is built from its sources only. Remove it (what Lake itself keeps in .lake is no trouble)`)
    files.push(path)
  }
  const module = library.split(".").join("/")
  take(join(srcDir, `${module}.lean`))
  take(join(srcDir, module))
  return files
}

/** The packages of the workspace at `from`, itself first, in the folders below `to` that they are copied to. The repository, which
 * provides TsLean and the generated corpus, is used where it is. */
function packagesOf(from: string, repository: string, to: string): Package[] {
  const found: Package[] = []
  const root = realpathSync(from)
  /** The repository, by the name it is required with. */
  const ours: { readonly name: string; readonly from: string; readonly to: string }[] = []
  const overrides = join(root, ".lake/package-overrides.json")
  if (entry(overrides) !== null) no(`${overrides} gives packages other folders than ${join(root, "lakefile.toml")} says. Remove it, or require the packages by these paths`)
  const visit = (dir: string, name: string): Package => {
    const { findings, lakefile } = packageLakefile(dir, (file) => join(dir, file))
    if (lakefile === null || findings.length > 0) return no(findings.map((f) => `${f.file}: ${f.detail}`).join("; "))
    const unread = unreadPlace(dir)
    if (unread !== null) no(`${join(dir, "lakefile.toml")} says where a source is in a way that verify does not read: ${unread}. Write each library as a [[lean_lib]] table with name = "…" and srcDir = "…" (from the folder of the package), and each package as a [[require]] table with name = "…" and path = "…", every one on a line of its own`)
    const made: Package = { name, from: dir, to: found.length === 0 ? join(to, "workspace") : join(to, name), lakefile, requires: [] }
    found.push(made)
    for (const each of lakefile.requires) {
      const required = each.name ?? no(`${join(dir, "lakefile.toml")} requires a package whose name verify cannot read. Write name = "…" on a line of its own in each [[require]] table`)
      if (!PLAIN.test(required) || same(required, "workspace")) no(`${join(dir, "lakefile.toml")} requires a package with the name ${JSON.stringify(required)}, which can be no folder of this run. Give it a name of letters, digits, _, - and points`)
      // Lake puts what it fetched beside the package that is built, whoever requires it.
      const place = each.path !== null ? resolve(dir, each.path) : join(root, ".lake/packages", required)
      if (entry(place) === null) no(`the package ${required}, which ${join(dir, "lakefile.toml")} requires, is not at ${place}: verify fetches nothing (run \`lake update\` in ${from}; it runs the code of the packages with your rights)`)
      const real = realpathSync(place)
      const known = [...found, ...ours].find((p) => p.from === real || same(p.name, required))
      if (known !== undefined && (known.from !== real || known.name !== required)) no(`two packages of one name, or one with two names: ${known.name} at ${known.from}, ${required} at ${real}. Require one folder by one name everywhere`)
      if (real === realpathSync(repository)) {
        if (known === undefined) ours.push({ name: required, from: real, to: real })
        made.requires.push({ name: required, path: real })
        continue
      }
      made.requires.push({ name: required, path: (known ?? visit(real, required)).to })
    }
    return made
  }
  // A lakefile that cannot be read is said by `visit`.
  visit(root, packageLakefile(root, (file) => file).lakefile?.name ?? "workspace")
  return found
}

/** The folder of the sources of a library, from its package at `from` and without a link (`""`: the package itself). */
function sourceDir(from: string, { name, srcDir }: Lakefile["libraries"][number]): string {
  const dir = relativePath(from, realOf(resolve(from, srcDir)))
  return dir === ".." || dir.startsWith("../") ? no(`srcDir ${JSON.stringify(srcDir)} of the library ${name} leads out of its package ${from}. Move the sources into the package, or make the other folder a package and require it`) : dir
}

const lakefileOf = ({ name, from, lakefile, requires }: Package): string =>
  [
    "# Written by `ts-lean verify --lake-root` (T-P6-515) for this run.",
    `name = ${JSON.stringify(name)}`,
    NO_ARTIFACT_CACHE,
    ...requires.flatMap((r) => ["", "[[require]]", `name = ${JSON.stringify(r.name)}`, `path = ${JSON.stringify(r.path)}`]),
    ...lakefile.libraries.flatMap((l) => ["", "[[lean_lib]]", `name = ${JSON.stringify(l.name)}`, `srcDir = ${JSON.stringify(sourceDir(from, l) || ".")}`]),
    "",
  ].join("\n")

/** A name as Lake writes it: one that is no Lean identifier is in quotes. */
const quoted = (name: string): string => (/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(name) ? name : `«${name}»`)

/** The manifest of the workspace, as Lake would write it: every package, by its folder. With it Lake looks for none, and it writes no
 * file that the audit then takes for one that was changed during the build. */
function manifestOf(packages: readonly Package[]): string {
  const direct = new Set(packages[0]!.requires.map((r) => r.name))
  const folders = new Map(packages.flatMap((p) => p.requires.map((r) => [r.name, r.path] as const)))
  return `${JSON.stringify({
    version: "1.2.0",
    packagesDir: ".lake/packages",
    packages: [...folders].map(([name, dir]) => ({ type: "path", scope: "", name: quoted(name), manifestFile: "lake-manifest.json", inherited: !direct.has(name), dir, configFile: "lakefile.toml" })),
    name: quoted(packages[0]!.name),
    lakeDir: ".lake",
    fixedToolchain: false,
  }, null, 1)}\n`
}

/** What to say when a build of the copies failed for something that is not there, or `null`. Lean and Lake only say that it is missing. */
export const notCopied = (messages: readonly string[]): string | null =>
  messages.some((text) => /no such file or directory|unknown module prefix|unknown target|bad import|does not exist/i.test(text))
    ? "something that the build needs was not there. With --lake-root it has only the root file and the folder of each library (A.lean and A/ for the library A): put a file that Lean reads during the build (include_str) into that folder. Of a lakefile it has the name, the libraries with their srcDir and the required packages: a module that belongs to no [[lean_lib]] is not there, and other keys have no effect"
    : null

/** The folder of the workspace that {@link copyPackages} makes in `to`. */
export const copiedWorkspace = (to: string): string => join(to, "workspace")

/** Copies the package at `from` and all that it requires into `to`, a new folder of this run, or says why not. */
export function copyPackages(from: string, repository: string, to: string): WorkspaceProblem | null {
  const refuse = (problem: string): WorkspaceProblem => ({ problem: `--lake-root ${from}: ${problem}` })
  try {
    const packages = packagesOf(from, repository, to)
    const ours = readLakefile(repository).libraries
    const modules = new Map<string, string>()
    const copies: { readonly from: string; readonly to: string }[] = []
    for (const p of packages) {
      for (const library of p.lakefile.libraries) {
        // `A/B` would be the files of the module `A.B` under a name that the next check does not know.
        if (!library.name.split(".").every((part) => PART.test(part))) no(`the library ${JSON.stringify(library.name)} of ${p.from} has a name that is no module name. Name it with letters, digits and _, a digit not first, in parts with a point between them`)
        const taken = ours.find((l) => overlap(l.name, library.name))
        if (taken !== undefined) no(`the library ${library.name} of ${p.from} has modules with the names of the library ${taken.name} of ${repository}: a theorem would be about another program than the one that was translated. Give the library another name`)
        const base = sourceDir(p.from, library)
        for (const file of libraryFiles(p.from, base, library.name)) {
          const path = join(p.from, file)
          if (file.endsWith(".lean")) {
            const module = (base === "" ? file : file.slice(base.length + 1)).slice(0, -".lean".length).split("/").join(".").toLowerCase()
            const other = modules.get(module)
            if (other !== undefined && other !== path) no(`the module ${module} has two sources: ${other} and ${path}. Rename one of them`)
            modules.set(module, path)
          }
          copies.push({ from: path, to: join(p.to, file) })
        }
      }
    }
    for (const p of packages) {
      mkdirSync(p.to, { recursive: true })
      writeFileSync(join(p.to, "lakefile.toml"), lakefileOf(p), "utf8")
      copyFileSync(join(repository, "lean-toolchain"), join(p.to, "lean-toolchain"))
    }
    writeFileSync(join(packages[0]!.to, "lake-manifest.json"), manifestOf(packages), "utf8")
    for (const c of copies) {
      mkdirSync(dirname(c.to), { recursive: true })
      copyFileSync(c.from, c.to)
      if (!lstatSync(c.to).isFile()) no(`${c.from} changed while it was copied`)
    }
    return null
  } catch (error) {
    // An error of the file system names its file; any other is one of ours.
    if (error instanceof Refused || (error instanceof Error && (error as { readonly code?: string }).code !== undefined)) return refuse(error.message)
    throw error
  }
}

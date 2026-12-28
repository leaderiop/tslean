import { mkdirSync, readFileSync, realpathSync } from "node:fs"
import { join, resolve } from "node:path"
import { auditPackages, exists, readLakefile, relativePath } from "./lakefile.ts"
import type { Lakefile } from "./lakefile.ts"

/** How the proofs of others are built (T-P6-472): package by package, each with all the others read-only, so that the code of
 * one cannot change a compiled file of another. Which modules are needed is read from the `import` lines of the sources, as
 * Lake does before it builds; a module that this misses is not built, and then the next package, which may not write there,
 * fails. */

/** One `lake build`, in the folder of the workspace. */
export interface PackageBuild {
  /** The package, as its lakefile names it. */
  readonly package: string
  readonly targets: readonly string[]
  /** What it writes: the `.lake` of its own package. */
  readonly writes: readonly string[]
}

export interface ProofBuild {
  /** Modules of the repository that the proofs need and the generated library does not: ours to build, before and outside. */
  readonly ours: readonly string[]
  readonly builds: readonly PackageBuild[]
  /** All that Lake and Lean read of the packages: settings, sources and compiled files, and nothing beside them. */
  readonly reads: readonly string[]
  /** Where Lean looks for the compiled modules of the packages. */
  readonly folders: readonly string[]
}

const SETTINGS = ["lakefile.toml", "lean-toolchain", "lake-manifest.json"]
const BUILT = ".lake/build/lib/lean"

/** The modules that a Lean source names in its header. The header is what comes before the first other word: comments, `module`,
 * `prelude` and imports. */
export function importsOf(text: string): readonly string[] {
  const out: string[] = []
  let at = 0
  /** The next word, without blanks and comments before it; `""` at the end. */
  const word = (): string => {
    for (;;) {
      const blank = /^(?:\s+|--[^\n]*(?:\n|$))/.exec(text.slice(at, at + 4096))
      if (blank !== null) {
        at += blank[0].length
        // A comment that is longer than the piece goes to the end of its line.
        if (blank[0].startsWith("--") && !blank[0].endsWith("\n")) at = text.indexOf("\n", at) < 0 ? text.length : text.indexOf("\n", at)
        continue
      }
      if (!text.startsWith("/-", at)) break
      let depth = 0
      do {
        if (text.startsWith("/-", at)) [depth, at] = [depth + 1, at + 2]
        else if (text.startsWith("-/", at)) [depth, at] = [depth - 1, at + 2]
        else at += 1
      } while (depth > 0 && at < text.length)
    }
    const found = /^[^\s/-]+/.exec(text.slice(at, at + 4096))?.[0] ?? ""
    at += found.length
    return found
  }
  const before = new Set(["module", "prelude", "public", "meta"])
  for (let next = word(); ; next = word()) {
    if (before.has(next)) continue
    if (!/^import$/.test(next)) return out
    const name = word()
    out.push(name === "all" ? word() : name)
  }
}

/** Whether `path` under `base` is reached without a link: what a link leads to is not of the library, and is not opened for it. */
const isOwn = (base: string, path: string): boolean => exists(path) && realpathSync(path) === join(realpathSync(base), relativePath(base, path))

interface Package {
  readonly dir: string
  readonly lakefile: Lakefile
}

/** The build of the library `proofs` in `workspace`, a folder that we wrote. `repository` and `generated` are the packages of ours,
 * and `root` is the generated library, which is built already. */
export function proofBuild(workspace: string, { proofs, repository, generated, root }: { readonly proofs: string; readonly repository: string; readonly generated: string; readonly root: string }): ProofBuild {
  const packages: readonly Package[] = auditPackages(workspace).packages.map((name) => {
    const dir = realpathSync(resolve(workspace, name))
    return { dir, lakefile: readLakefile(dir) }
  })
  const mine = new Set([repository, generated].map((dir) => realpathSync(dir)))
  const holds = (library: string, module: string): boolean => module === library || module.startsWith(`${library}.`)
  const sourceOf = (module: string): { readonly of: Package; readonly file: string } | null => {
    for (const of of packages) for (const library of of.lakefile.libraries) {
      const file = join(of.dir, library.srcDir, `${module.split(".").join("/")}.lean`)
      if (holds(library.name, module) && exists(file)) return { of, file }
    }
    return null
  }
  /** `module` and all that it imports, each with its package. What has no source here is the toolchain's, or Lake says that it is missing. */
  const closure = (module: string, into = new Map<string, Package>()): ReadonlyMap<string, Package> => {
    const open = [module]
    for (let next = open.pop(); next !== undefined; next = open.pop()) {
      if (into.has(next)) continue
      const source = sourceOf(next)
      if (source === null) continue
      into.set(next, source.of)
      for (const name of importsOf(readFileSync(source.file, "utf8"))) open.push(name)
    }
    return into
  }
  const needed = closure(proofs)
  const built = closure(root)
  const modulesOf = (dir: string): readonly string[] => [...needed].filter(([, of]) => of.dir === dir).map(([module]) => module).sort()
  /** The packages, each after those that it requires. */
  const ordered: Package[] = []
  const visited = new Set<string>()
  const visit = (each: Package): void => {
    if (visited.has(each.dir)) return
    visited.add(each.dir)
    for (const { path } of each.lakefile.requires) {
      const required = path === null ? undefined : packages.find((p) => p.dir === realpathSync(resolve(each.dir, path)))
      if (required !== undefined) visit(required)
    }
    ordered.push(each)
  }
  if (packages[0] !== undefined) visit(packages[0])
  const theirs = ordered.filter((each) => !mine.has(each.dir))
  const own = packages[0]?.dir
  for (const { dir } of theirs) mkdirSync(join(dir, ".lake"), { recursive: true })
  return {
    ours: [...needed].filter(([module, of]) => mine.has(of.dir) && !built.has(module)).map(([module]) => module).sort(),
    builds: theirs.flatMap(({ dir, lakefile }) => {
      const targets = dir === own ? [proofs] : modulesOf(dir).map((module) => `+${module}`)
      return targets.length === 0 ? [] : [{ package: lakefile.name ?? dir, targets, writes: [join(dir, ".lake")] }]
    }),
    reads: packages.flatMap(({ dir, lakefile }) => [
      ...[...SETTINGS, ".lake"].map((name) => join(dir, name)),
      ...lakefile.libraries.flatMap(({ name, srcDir }) => {
        const at = join(dir, srcDir, name.replaceAll(".", "/"))
        return [`${at}.lean`, at].filter((path) => mine.has(dir) || isOwn(join(dir, srcDir), path))
      }),
    ]).filter(exists),
    folders: packages.map(({ dir }) => join(dir, BUILT)),
  }
}

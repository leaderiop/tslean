import { mkdirSync, readFileSync, realpathSync } from "node:fs"
import { join, resolve } from "node:path"
import { auditPackages, exists, readLakefile, relativePath } from "./lakefile.ts"
import type { Lakefile } from "./lakefile.ts"

/** How the proofs of others are built (T-P6-472): package by package, each with all the others read-only, so that the code of
 * one cannot change a compiled file of another. Which modules are needed is read from the `import` lines of the sources, as
 * Lake does before it builds; a module that this misses is not built, and then the next package, which may not write there,
 * fails. */

/** One `lake build`, of a package that is not of the repository. */
export interface PackageBuild {
  /** The package, as its lakefile names it. */
  readonly package: string
  readonly dir: string
  readonly targets: readonly string[]
  /** The packages that it requires, directly or not, by their folders, each after those that it requires itself; without the repository. */
  readonly sees: readonly string[]
  /** The modules of the repository that it needs, directly or not. */
  readonly ours: readonly string[]
}

export interface ProofBuild {
  /** Modules of the repository that these builds need and nobody built yet: ours to build, before and outside. */
  readonly ours: readonly string[]
  readonly builds: readonly PackageBuild[]
  /** All that Lake and Lean read of the packages: settings, sources and compiled files, and nothing beside them. */
  readonly reads: readonly string[]
  /** Where Lean looks for the compiled modules of the packages. */
  readonly folders: readonly string[]
  /** The folders of those with the modules of ours. */
  readonly ownFolders: readonly string[]
  /** The modules of the proof library and of the packages that are not ours, with these packages: what no program opens that is believed (`carry.ts`). */
  readonly theirs: {
    readonly modules: readonly string[]
    readonly packages: readonly string[]
    /** The other modules, without the toolchain's, that the sources lead to: of ours, a compiled module of theirs can import these and no more. */
    readonly known: readonly string[]
  }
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
 * and `root` is the generated library, which is built already; for the build of that one itself it is `null`. */
export function proofBuild(workspace: string, { proofs, repository, generated, root }: { readonly proofs: string; readonly repository: string; readonly generated: string; readonly root: string | null }): ProofBuild {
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
  const built = root === null ? new Map<string, Package>() : closure(root)
  const modulesOf = (dir: string): readonly string[] => [...needed].filter(([, of]) => of.dir === dir).map(([module]) => module).sort()
  /** `each` after all that it requires, directly or not. */
  const orderedFrom = (each: Package, ordered: Package[] = [], visited = new Set<string>()): readonly Package[] => {
    if (visited.has(each.dir)) return ordered
    visited.add(each.dir)
    for (const { path } of each.lakefile.requires) {
      const required = path === null ? undefined : packages.find((p) => p.dir === realpathSync(resolve(each.dir, path)))
      if (required !== undefined) orderedFrom(required, ordered, visited)
    }
    ordered.push(each)
    return ordered
  }
  const ordered = packages[0] === undefined ? [] : orderedFrom(packages[0])
  const home = realpathSync(repository)
  const theirs = ordered.filter((each) => !mine.has(each.dir))
  const own = packages[0]?.dir
  // Our own proofs are such a library too, in a package of ours.
  const isTheirs = ([module, of]: readonly [string, Package]): boolean => !mine.has(of.dir) || (root !== null && holds(proofs, module))
  // What is read later is named now, and only what is there.
  for (const { dir } of theirs) mkdirSync(join(dir, ".lake"), { recursive: true })
  return {
    ours: [...needed].filter(([module, of]) => mine.has(of.dir) && !built.has(module)).map(([module]) => module).sort(),
    builds: theirs.flatMap((each) => {
      const { dir, lakefile } = each
      const modules = dir === own ? [proofs] : modulesOf(dir)
      if (modules.length === 0) return []
      const uses = new Map<string, Package>()
      for (const module of modules) closure(module, uses)
      return [{
        package: lakefile.name ?? dir,
        dir,
        targets: dir === own ? [proofs] : modules.map((module) => `+${module}`),
        sees: orderedFrom(each).map((p) => p.dir).filter((path) => path !== dir && path !== home),
        ours: [...uses].filter(([, of]) => of.dir === home).map(([module]) => module).sort(),
      }]
    }),
    reads: packages.flatMap(({ dir, lakefile }) => [
      ...[...SETTINGS, ".lake"].map((name) => join(dir, name)),
      ...lakefile.libraries.flatMap(({ name, srcDir }) => {
        const at = join(dir, srcDir, name.replaceAll(".", "/"))
        return [`${at}.lean`, at].filter((path) => mine.has(dir) || isOwn(join(dir, srcDir), path))
      }),
    ]).filter(exists),
    folders: packages.map(({ dir }) => join(dir, BUILT)),
    ownFolders: packages.filter(({ dir }) => mine.has(dir)).map(({ dir }) => join(dir, BUILT)),
    theirs: {
      modules: [...needed].filter(isTheirs).map(([module]) => module).sort(),
      known: [...needed].filter((each) => !isTheirs(each)).map(([module]) => module).sort(),
      packages: packages.filter(({ dir }) => !mine.has(dir) || dir === own).map(({ dir }) => dir),
    },
  }
}

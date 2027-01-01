// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readFileSync, realpathSync } from "node:fs"
import { dirname, join } from "node:path"

import { pushAll } from "@ts-lean/tsir"
import { filesFor, isNoCode, loadsOf } from "../lower/loads-the-project.ts"
import { sourcesOf } from "../imported-files.ts"
import { filesOfNode } from "../node-file.ts"
import { isEsLibraryPath } from "../origin.ts"
import type { SourceFile } from "../tsapi.ts"

/**
 * Which copies of `effect` can run in a program (T-P6-859)?
 *
 * TypeScript reads one copy of a package for all that have its name and its version, and nothing in the program tells of the others. So this asks the
 * disk, and no name of a folder: an import is a file, as Node finds it, and the file lies in a package, whose package.json has the name.
 *
 * The imports are those of every loaded file, the declarations of packages too. A declaration can name one copy where the code beside it loads another, so
 * the code is read as well: of each package whose declarations lead to `effect`, and of all that this code loads.
 */

/** The files of a program, as `LoadedProject` has them. */
export interface ProgramFiles {
  readonly program: { readonly getSourceFileNames: () => readonly string[]; readonly getSourceFile: (name: string) => SourceFile | undefined }
}

interface Package {
  /** Its folder, behind every link. */
  readonly root: string
  readonly name: string | undefined
  readonly version: string
}

/** The package that a text of an import names: `effect` of `effect/Option`, `@s/pkg` of `@s/pkg/sub`. */
const packageNamed = (text: string): string | undefined => /^(?:@[^/]+\/)?[^./@#][^/]*(?=\/|$)/.exec(text)?.[0]

const realOf = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** The packages that files lie in, each package.json read once. */
class Packages {
  readonly #named = new Map<string, Package | undefined>()
  readonly #of = new Map<string, Package>()

  /** The package.json in `folder`, if it has a name. */
  #at(folder: string): Package | undefined {
    if (this.#named.has(folder)) return this.#named.get(folder)
    let found: Package | undefined
    try {
      const { name, version } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { readonly name?: unknown; readonly version?: unknown }
      if (typeof name === "string") found = { root: folder, name, version: String(version) }
    } catch {
      // None, or one that Node cannot read either.
    }
    this.#named.set(folder, found)
    return found
  }

  /** `folder` is behind every link. A package.json inside an installed copy does not make it another package. */
  of(folder: string): Package {
    const known = this.#of.get(folder)
    if (known !== undefined) return known
    const above = dirname(folder)
    const own = this.#at(folder)
    const outer = above === folder ? undefined : this.of(above)
    const found = outer?.name === "effect" && isBelowModules(outer.root) ? outer : (own ?? outer ?? { root: folder, name: undefined, version: "" })
    this.#of.set(folder, found)
    return found
  }
}
const isBelowModules = (root: string): boolean => /[\\/]node_modules[\\/]/.test(root)

/** By folder, the version of each copy of `effect` that a loaded file imports, in one of the `versions`, and of each that the code of a package loads which
 * hands on `effect`, in any. */
export function copiesThatRun({ program }: ProgramFiles, versions: ReadonlySet<string>): ReadonlyMap<string, string> {
  const ask = filesOfNode()
  const packages = new Packages()
  const copies = new Map<string, string>()
  const installed = new Map<string, string | undefined>()
  /** The folder of `name` for a file in `dir`. An import that only the type checker can follow has no file for Node, and names a package all the same. */
  const folderOf = (name: string, dir: string): string | undefined => {
    const key = `${name}\0${dir}`
    if (installed.has(key)) return installed.get(key)
    const here = join(dir, "node_modules", name)
    const above = dirname(dir)
    const root = existsSync(here) ? realOf(here) : above === dir ? undefined : folderOf(name, above)
    installed.set(key, root)
    return root
  }

  /** The code that the imports of a package's users start with, by the folder of the package; and the packages that each package imports. */
  const entries = new Map<string, Set<string>>()
  const importing = new Map<string, Set<string>>()
  const handing = new Set<string>()
  const loaded = new Map(program.getSourceFileNames().filter((name) => !isEsLibraryPath(name)).map((name) => [realOf(name), name]))
  for (const [file, name] of loaded) {
    const own = packages.of(dirname(file))
    if (own.name === "effect" && isBelowModules(own.root)) continue
    for (const node of program.getSourceFile(name)?.imports ?? []) {
      const { text } = node as unknown as { readonly text: string }
      const named = packageNamed(text)
      const folder = named === undefined ? undefined : folderOf(named, dirname(file))
      const files = filesFor(ask, file, text).map(realOf)
      for (const { root, name: of, version } of new Set([...files.map((each) => packages.of(dirname(each))), ...(folder === undefined ? [] : [packages.of(folder)])])) {
        if (root === own.root) continue
        if (of === "effect") {
          if (versions.has(version)) copies.set(root, version)
          handing.add(own.root)
        } else importing.set(root, (importing.get(root) ?? new Set()).add(own.root))
      }
      for (const each of files) {
        const { root } = packages.of(dirname(each))
        entries.set(root, (entries.get(root) ?? new Set()).add(each))
      }
    }
  }
  for (const root of handing) for (const user of importing.get(root) ?? []) handing.add(user)

  const open = [...handing].flatMap((root) => [...(entries.get(root) ?? [])])
  const seen = new Set<string>()
  for (let file = open.pop(); file !== undefined; file = open.pop()) {
    // What the compiler makes of a source of the program loads what the source imports.
    if (seen.has(file) || [file, ...sourcesOf(file)].some((each) => loaded.has(each))) continue
    seen.add(file)
    const { root, name, version } = packages.of(dirname(file))
    if (name === "effect") copies.set(root, version)
    else if (!isNoCode(file)) for (const load of loadsOf(readFileSync(file, "utf8"))) if (load.name !== undefined) pushAll(open, filesFor(ask, file, load.name).map(realOf))
  }
  return copies
}

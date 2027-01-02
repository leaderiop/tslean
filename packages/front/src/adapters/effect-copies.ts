import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pushAll } from "@ts-lean/tsir"
import { filesFor, isNoCode, saidIn } from "../lower/loads-the-project.ts"
import { children, isModule, textOf } from "../lower/syntax-shape.ts"
import { sourcesOf } from "../imported-files.ts"
import { Disk, filesOfNode } from "../node-file.ts"
import { isEsLibraryPath } from "../origin.ts"
import { SyntaxKind, type CheckerAdapter, type Node, type SourceFile } from "../tsapi.ts"

/**
 * Which copies of `effect` can run in a program (T-P6-859)?
 *
 * TypeScript reads one copy of a package for all that have its name and its version, and nothing in the program tells of the others. So this asks the
 * disk, and no name of a folder: an import is a file, as Node finds it, and the file lies in a package, whose package.json has the name.
 *
 * The imports are those of every loaded file, the declarations of packages too. The declarations that the checker reads for an import can name one copy where
 * the code that Node loads for it takes another. So where they lead to `effect`, that code is read, and all that it loads. The two are asked apart, for they
 * need not lie in one package: `@types/kit` declares `kit`, and so can a `declare module` of the program, or a file that `paths` names.
 *
 * Declarations lead to `effect` by their imports, or by a name that every file sees. No import tells who uses such a name, so where a package that leads there
 * declares one, the code of all imports is read.
 */

/** The files of a program, as `LoadedProject` has them. */
export interface ProgramFiles {
  readonly adapter: Pick<CheckerAdapter, "symbolsAt" | "declarationPaths">
  readonly program: { readonly getSourceFileNames: () => readonly string[]; readonly getSourceFile: (name: string) => SourceFile | undefined }
}

interface Package {
  /** Its folder, behind every link. */
  readonly root: string
  readonly name: string | undefined
  readonly version: string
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

/** Does a file declare what other files see without an import of it: as a file that is no module, by `declare global`, by `declare module "…"`, or by
 * `export as namespace`? */
const declaresForAll = (file: SourceFile): boolean =>
  !isModule(file) || children(file).some((statement) => {
    if (statement.kind === SyntaxKind.NamespaceExportDeclaration) return true
    if (statement.kind !== SyntaxKind.ModuleDeclaration) return false
    const { name } = statement as Node & { readonly name: Node }
    return name.kind === SyntaxKind.StringLiteral || textOf(name) === "global"
  })

/** By folder, the version of each copy of `effect` that a loaded file imports, in one of the `versions`, and of each that code loads whose declarations lead to
 * `effect`, in any. */
export function copiesThatRun({ adapter, program }: ProgramFiles, versions: ReadonlySet<string>): ReadonlyMap<string, string> {
  const disk = new Disk()
  const ask = filesOfNode(disk)
  const realOf = (path: string): string => {
    try {
      return disk.real(path)
    } catch {
      return path
    }
  }
  const filesBehind = (importer: string, name: string): readonly string[] => filesFor(ask, importer, name, (path) => disk.isFile(path)).files.map(realOf)
  const packages = new Packages()
  const copies = new Map<string, string>()
  /** By the folder of the package that declares it, the code that Node loads for an import; and the packages that import what a package declares. */
  const code = new Map<string, Set<string>>()
  const importing = new Map<string, Set<string>>()
  const handing = new Set<string>()
  const open: string[] = []
  const loaded = new Map(program.getSourceFileNames().filter((name) => !isEsLibraryPath(name)).map((name) => [realOf(name), name]))
  const imports = [...loaded].flatMap(([file, name]) => {
    const own = packages.of(dirname(file))
    // Effect's own files import themselves and what they need: a matter of time, and of a copy that is of none of the `versions`, which no result uses.
    return own.name === "effect" && isBelowModules(own.root) ? [] : (program.getSourceFile(name)?.imports ?? []).map((node) => ({ file, own, node }))
  })
  adapter.symbolsAt(imports.map(({ node }) => node)).forEach((module, index) => {
    const { file, own, node } = imports[index]!
    const files = filesBehind(file, (node as unknown as { readonly text: string }).text)
    const others: string[] = []
    for (const each of files) {
      const { root, name, version } = packages.of(dirname(each))
      if (root === own.root || name !== "effect") others.push(each)
      else if (versions.has(version)) copies.set(root, version)
    }
    // With no answer of the checker nobody knows what the import is taken for.
    if (module === undefined) pushAll(open, others)
    else for (const path of adapter.declarationPaths(module)) {
      const { root, name } = packages.of(dirname(realOf(path)))
      if (name === "effect") {
        handing.add(own.root)
        pushAll(open, others)
      } else {
        code.set(root, new Set([...(code.get(root) ?? []), ...others]))
        importing.set(root, (importing.get(root) ?? new Set()).add(own.root))
      }
    }
  })
  for (const root of handing) for (const user of importing.get(root) ?? []) handing.add(user)
  const isForAll = [...loaded].some(([file, name]) => {
    const source = handing.has(packages.of(dirname(file)).root) ? program.getSourceFile(name) : undefined
    return source !== undefined && declaresForAll(source)
  })
  for (const root of isForAll ? code.keys() : handing) pushAll(open, [...(code.get(root) ?? [])])

  const seen = new Set<string>()
  for (let file = open.pop(); file !== undefined; file = open.pop()) {
    // What the compiler makes of a source of the program loads what the source imports.
    if (seen.has(file) || [file, ...sourcesOf(file)].some((each) => loaded.has(each))) continue
    seen.add(file)
    const { root, name, version } = packages.of(dirname(file))
    if (name === "effect") copies.set(root, version)
    else if (!isNoCode(file)) for (const load of saidIn(file, readFileSync(file, "utf8")).loads) if (load.name !== undefined) pushAll(open, filesBehind(file, load.name))
  }
  return copies
}

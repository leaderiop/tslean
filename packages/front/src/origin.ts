// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readFileSync } from "node:fs"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { basename, dirname, relative, resolve, sep } from "node:path"
import type { Origin } from "@ts-lean/tsir"

import {
  SyntaxKind,
  certain,
  isEsLibraryPath,
  type CheckerAdapter,
  type Node,
  type Program,
  type SymbolRef,
} from "./tsapi.ts"

export { isEsLibraryPath }

type PropertyAccess = Node & { readonly expression: Node; readonly name: Node }

interface PackageMetadata {
  readonly root: string
  readonly name: string
  readonly version?: string
}

const packageDirectoriesByProgram = new WeakMap<Program | CheckerAdapter, Map<string, PackageMetadata | null>>()
const programPaths = new WeakMap<Program, ReadonlyMap<string, string>>()
const programRoots = new WeakMap<Program, string>()

function slash(value: string): string {
  return value.replaceAll("\\", "/")
}

function canonical(value: string): string {
  return slash(value).toLocaleLowerCase("en-US")
}

function sourcePathMap(program: Program): ReadonlyMap<string, string> {
  const cached = programPaths.get(program)
  if (cached !== undefined) return cached
  const paths = new Map(program.getSourceFileNames().map((file) => [canonical(file), file]))
  programPaths.set(program, paths)
  return paths
}

function actualPath(program: Program, declarationPath: string): string {
  return sourcePathMap(program).get(canonical(declarationPath)) ?? declarationPath
}

function isPropertyAccess(node: Node): node is PropertyAccess {
  return node.kind === SyntaxKind.PropertyAccessExpression
}

function symbolFor(adapter: CheckerAdapter, node: Node): SymbolRef | undefined {
  const target = isPropertyAccess(node) ? node.name : node
  const symbol = certain(() => adapter.symbolAt(target))
  return symbol === undefined ? undefined : certain(() => adapter.canonicalSymbol(symbol))
}

function propertyAccessOf(node: Node): PropertyAccess | undefined {
  if (isPropertyAccess(node)) return node
  return isPropertyAccess(node.parent) && node.parent.name === node ? node.parent : undefined
}

/** A symbol the TypeScript ES library declares (a built-in). */
export function isEsDeclaration(adapter: CheckerAdapter, symbol: SymbolRef): boolean {
  return adapter.declarationPaths(symbol).some(isEsLibraryPath)
}

function esOrigin(adapter: CheckerAdapter, symbol: SymbolRef, node: Node): Origin | undefined {
  const owner = certain(() => adapter.parentSymbol(symbol))
  if (owner === undefined) return undefined

  const access = propertyAccessOf(node)
  const receiverSymbol = access === undefined ? undefined : certain(() => adapter.symbolAt(access.expression))
  const staticMember = receiverSymbol !== undefined && isEsDeclaration(adapter, certain(() => adapter.canonicalSymbol(receiverSymbol)))
  const name = adapter.symbolName(symbol)
  const member = staticMember ? name : `prototype.${name}`
  return { k: "lib", name: `es/${adapter.symbolName(owner)}#${member}` }
}

function readPackage(packageDirectories: Map<string, PackageMetadata | null>, directory: string): PackageMetadata | null {
  const key = canonical(directory)
  if (packageDirectories.has(key)) return packageDirectories.get(key) ?? null

  const packageJson = resolve(directory, "package.json")
  if (!existsSync(packageJson)) {
    packageDirectories.set(key, null)
    return null
  }
  try {
    const parsed = JSON.parse(readFileSync(packageJson, "utf8")) as { name?: unknown; version?: unknown }
    if (typeof parsed.name !== "string") {
      packageDirectories.set(key, null)
      return null
    }
    const metadata: PackageMetadata = {
      root: directory,
      name: parsed.name,
      ...(typeof parsed.version === "string" ? { version: parsed.version } : {}),
    }
    packageDirectories.set(key, metadata)
    return metadata
  } catch {
    packageDirectories.set(key, null)
    return null
  }
}

function nearestPackage(packageDirectories: Map<string, PackageMetadata | null>, file: string): PackageMetadata | undefined {
  let directory = dirname(file)
  const visited: Array<string> = []
  for (;;) {
    const key = canonical(directory)
    const cached = packageDirectories.get(key)
    if (cached !== undefined) {
      for (const item of visited) packageDirectories.set(item, cached)
      return cached ?? undefined
    }
    visited.push(key)

    const metadata = readPackage(packageDirectories, directory)
    if (metadata !== null) {
      for (const item of visited) packageDirectories.set(item, metadata)
      return metadata
    }
    const parent = dirname(directory)
    if (parent === directory) {
      for (const item of visited) packageDirectories.set(item, null)
      return undefined
    }
    directory = parent
  }
}

function packageModule(metadata: PackageMetadata, file: string): string {
  const path = slash(relative(metadata.root, file))
    .replace(/^dist\//i, "")
    .replace(/(?:\.d)?\.[cm]?tsx?$/i, "")
  return path === "index" ? metadata.name : path
}

function commonDirectory(files: ReadonlyArray<string>): string {
  if (files.length === 0) return "."
  let parts = resolve(dirname(files[0]!)).split(sep)
  for (const file of files.slice(1)) {
    const next = resolve(dirname(file)).split(sep)
    let length = 0
    while (length < parts.length && canonical(parts[length]!) === canonical(next[length] ?? "")) length += 1
    parts = parts.slice(0, length)
  }
  return parts.join(sep) || sep
}

/** The directory that holds all files of the program, found once: each name of the program's own asks for it, and it reads every file name (T-P6-531). */
function rootOf(program: Program): string {
  let root = programRoots.get(program)
  if (root === undefined) {
    root = commonDirectory(program.getSourceFileNames().filter((source) => !source.endsWith(".d.ts")))
    programRoots.set(program, root)
  }
  return root
}

function localModule(program: Program, file: string): string {
  const path = slash(relative(rootOf(program), file))
  return path.length === 0 || path.startsWith("../") ? basename(file) : path
}

/** Classify a reference solely from its resolved declaration origin. */
/** Whether the value an identifier names is the ES library's own global (its
 * declaration is in a bundled `lib.*.d.ts`), by the checker's symbol: never by
 * the identifier's spelling, which a local, a parameter or an import can
 * shadow (T-P0-54). `undefined` is the checker's built-in symbol, which has no
 * declaration at all. */
export function isEsGlobalAt(adapter: CheckerAdapter, node: Node): boolean {
  const symbol = certain(() => adapter.symbolAt(node))
  if (symbol === undefined) return false
  const target = certain(() => adapter.canonicalSymbol(symbol))
  if (adapter.declarationPaths(target).length === 0) {
    return adapter.symbolName(target) === "undefined" && !adapter.symbolFacts(target).has("alias")
  }
  return isEsDeclaration(adapter, target)
}

/** The origin of what `node` names; `member`: the symbol of a member that `node` reads by a key (`xs["length"]`), which the checker
 * has no symbol at the node for (T-P6-235). Such a member is one of a value. */
export function resolveOrigin(adapter: CheckerAdapter, program: Program, node: Node, member?: SymbolRef): Origin | undefined {
  const symbol = member ?? symbolFor(adapter, node)
  if (symbol === undefined) return undefined
  const declarationPath = adapter.declarationPaths(symbol)[0]
  if (declarationPath === undefined) return undefined

  if (isEsLibraryPath(declarationPath)) return esOrigin(adapter, symbol, node)

  const file = actualPath(program, declarationPath)
  const metadata = nearestPackage(packageDirectoriesOf(program), file)
  if (metadata !== undefined && canonical(file).includes("/node_modules/")) {
    return {
      k: "package",
      pkg: metadata.name,
      module: packageModule(metadata, file),
      export: adapter.symbolName(symbol),
    }
  }
  return { k: "local", module: localModule(program, file), name: adapter.symbolName(symbol) }
}

/** The package metadata read so far for one program, by canonical directory (T-P2-144). Scoped to the program, like
 * `programPaths`, never to the module: a module-level map outlived every extraction, so in one process only the first
 * extraction that resolved a library origin under a directory read its `package.json` (and a test run credited
 * `readPackage` to whichever test came first in file order, or kept a stale name after the file changed). Each
 * extraction now re-reads the package files it resolves through, once per directory. */
function packageDirectoriesOf(scope: Program | CheckerAdapter): Map<string, PackageMetadata | null> {
  let directories = packageDirectoriesByProgram.get(scope)
  if (directories === undefined) {
    directories = new Map()
    packageDirectoriesByProgram.set(scope, directories)
  }
  return directories
}

/** The installed package a declaration file lies in (T-P5-15), or `undefined` for a file under no `node_modules`. `directory`
 * is the innermost `node_modules/<name>` (or `node_modules/@scope/<name>`) directory of its path, `installedAs` that
 * `<name>`; `manifest` is the nearest `package.json` that names a package, searched from the file's directory up to
 * `directory` and no further (the package root `resolveOrigin` attributes the file to; an enclosing project's
 * `package.json` is never the installed package's), with its `version` (absent when it records none), or `undefined`
 * when none names a package. Every file under the package root is in the package, whatever its layout (`dist/`,
 * `dist/dts/`, the root): the Effect adapter governs the version of the `effect` package a declaration lies in by it
 * (EL-COMP-001, EL-COMP-011 §1). Read once per directory for one checker session (scoped to the adapter, never to the
 * module, for the reason `packageDirectoriesOf` gives). */
export function declarationPackage(adapter: CheckerAdapter, path: string): DeclarationPackage | undefined {
  const file = slash(path)
  const at = file.lastIndexOf("/node_modules/")
  if (at < 0) return undefined
  const rest = file.slice(at + "/node_modules/".length).split("/")
  const scoped = rest[0]!.startsWith("@")
  const segments = scoped ? 2 : 1
  if (rest.length <= segments) return undefined
  const installedAs = rest.slice(0, segments).join("/")
  const directory = file.slice(0, at + "/node_modules/".length + installedAs.length)
  const directories = packageDirectoriesOf(adapter)
  let manifest: PackageMetadata | null = null
  for (let dir = dirname(file); manifest === null; dir = dirname(dir)) {
    manifest = readPackage(directories, dir)
    if (canonical(dir) === canonical(directory) || dirname(dir) === dir) break
  }
  return {
    directory,
    installedAs,
    manifest: manifest === null ? undefined : { root: slash(manifest.root), name: manifest.name, ...(manifest.version === undefined ? {} : { version: manifest.version }) },
  }
}

/** See {@link declarationPackage}. */
export interface DeclarationPackage {
  readonly directory: string
  readonly installedAs: string
  readonly manifest: { readonly root: string; readonly name: string; readonly version?: string } | undefined
}

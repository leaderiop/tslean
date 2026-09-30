// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readFileSync } from "node:fs"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { basename, dirname, relative, resolve, sep } from "node:path"
import type { Origin } from "@ts-lean/tsir"

import {
  SymbolFlags,
  SyntaxKind,
  type Checker,
  type Node,
  type Program,
} from "./tsapi.ts"

type TypeScriptSymbol = Parameters<Checker["getAliasedSymbol"]>[0]
type PropertyAccess = Node & { readonly expression: Node; readonly name: Node }

interface PackageMetadata {
  readonly root: string
  readonly name: string
  readonly version?: string
}

const packageDirectories = new Map<string, PackageMetadata | null>()
const programPaths = new WeakMap<Program, ReadonlyMap<string, string>>()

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

export function unalias(checker: Checker, initial: TypeScriptSymbol): TypeScriptSymbol {
  let symbol = initial
  const visited = new Set<number>()
  while ((symbol.flags & SymbolFlags.Alias) !== 0 && !visited.has(symbol.id)) {
    visited.add(symbol.id)
    const next = checker.getAliasedSymbol(symbol)
    if (next.id === symbol.id) break
    symbol = next
  }
  return symbol
}

function isPropertyAccess(node: Node): node is PropertyAccess {
  return node.kind === SyntaxKind.PropertyAccessExpression
}

function symbolFor(checker: Checker, node: Node): TypeScriptSymbol | undefined {
  const target = isPropertyAccess(node) ? node.name : node
  const symbol = checker.getSymbolAtLocation(target)
  return symbol === undefined ? undefined : unalias(checker, symbol)
}

function propertyAccessOf(node: Node): PropertyAccess | undefined {
  if (isPropertyAccess(node)) return node
  return isPropertyAccess(node.parent) && node.parent.name === node ? node.parent : undefined
}

export function isEsLibraryPath(value: string): boolean {
  const path = canonical(value)
  if (path.startsWith("bundled:///libs/lib.")) return true
  return /\/(?:@typescript\/typescript-[^/]+|typescript)\/lib\/lib\.[^/]+\.d\.ts$/.test(path)
}

/** A symbol the TypeScript ES library declares (a built-in). */
export function isEsDeclaration(symbol: TypeScriptSymbol): boolean {
  return symbol.declarations.some((declaration) => isEsLibraryPath(declaration.path))
}

function esOrigin(checker: Checker, symbol: TypeScriptSymbol, node: Node): Origin | undefined {
  const owner = symbol.getParent()
  if (owner === undefined) return undefined

  const access = propertyAccessOf(node)
  const receiverSymbol = access === undefined ? undefined : checker.getSymbolAtLocation(access.expression)
  const staticMember = receiverSymbol !== undefined && isEsDeclaration(unalias(checker, receiverSymbol))
  const member = staticMember ? symbol.name : `prototype.${symbol.name}`
  return { k: "lib", name: `es/${owner.name}#${member}` }
}

function readPackage(directory: string): PackageMetadata | null {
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

function nearestPackage(file: string): PackageMetadata | undefined {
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

    const metadata = readPackage(directory)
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

function localModule(program: Program, file: string): string {
  const localFiles = program.getSourceFileNames().filter((source) => !source.endsWith(".d.ts"))
  const root = commonDirectory(localFiles)
  const path = slash(relative(root, file))
  return path.length === 0 || path.startsWith("../") ? basename(file) : path
}

/** Classify a reference solely from its resolved declaration origin. */
/** Whether the value an identifier names is the ES library's own global (its
 * declaration is in a bundled `lib.*.d.ts`), by the checker's symbol: never by
 * the identifier's spelling, which a local, a parameter or an import can
 * shadow (T-P0-54). `undefined` is the checker's built-in symbol, which has no
 * declaration at all. */
export function isEsGlobalAt(checker: Checker, node: Node): boolean {
  const symbol = checker.getSymbolAtLocation(node)
  if (symbol === undefined) return false
  const target = unalias(checker, symbol)
  if (target.declarations.length === 0) return target.name === "undefined" && (target.flags & SymbolFlags.Alias) === 0
  return isEsDeclaration(target)
}

export function resolveOrigin(checker: Checker, program: Program, node: Node): Origin | undefined {
  const symbol = symbolFor(checker, node)
  if (symbol === undefined) return undefined
  const declaration = symbol.declarations[0] ?? symbol.valueDeclaration
  if (declaration === undefined) return undefined

  if (isEsLibraryPath(declaration.path)) return esOrigin(checker, symbol, node)

  const file = actualPath(program, declaration.path)
  const metadata = nearestPackage(file)
  if (metadata !== undefined && canonical(file).includes("/node_modules/")) {
    return {
      k: "package",
      pkg: metadata.name,
      module: packageModule(metadata, file),
      export: symbol.name,
    }
  }
  return { k: "local", module: localModule(program, file), name: symbol.name }
}

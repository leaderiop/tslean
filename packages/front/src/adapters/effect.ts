/** The Effect adapter, front-end half (T-P5-02; EL-COMP-011, ADR-EL-016).
 *
 * Effect is a library adapter: everything here is keyed on DECLARATION
 * ORIGIN (a symbol declared in `node_modules/effect/dist/<Module>.d.ts`, plus
 * its export name), never on import text or property-name shape (§1). The
 * adapter owns four things:
 *
 * - **types** (§2, §4, §10): `Effect<A, E, R>` ↦ `lib pkg:effect/Effect#Effect
 *   [A, E, R]`, where a `never` channel is `lib:ts/never#type` and `R` is the
 *   services record, a synthesized record with one field per port KEY (the
 *   runtime identity of a `Context.Service`, EL-COMP-011 §5); `Result.Result`,
 *   `Option.Option` and `Layer.Layer` map to their `lib` types; the tagged data
 *   classes (`Data.TaggedError`/`TaggedClass`/`Class`, `Schema.TaggedError`)
 *   map as the interface of their declared data fields plus `_tag` (§6);
 * - **ports** (§5): the project's `Context.Service` declarations (const and
 *   class form), their static accessors, and the reads/operations on them;
 * - **expressions** (§3, §4, §7): `Effect.gen` blocks, `yield*`, and the
 *   admitted rows in their data-first form, lowered to the encoding of §10;
 * - **refusals** (§9): every other Effect form is a located diagnostic of the
 *   adapter block (TSL-E401…E405), never an opaque external or an
 *   approximation.
 *
 * Lean emission of an Effect computation is the translator's
 * (`packages/translate/src/effect.ts`, EL-COMP-011 §10). Since T-P5-03b no
 * declaration is withheld for using the adapter's runtime surface: the TSL-E400
 * gate is gone, and the translator emits each lowered computation or refuses
 * it, located (TSL-E500), never as something else. */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Assumption, Diagnostic, LibModelId, SourceSpan, TsirConst, TsirExpr, TsirField, TsirFunction, TsirModule, TsirType, TypeId } from "@ts-lean/tsir"
import { allFields, isPrimitiveType, findNode, typeKey } from "@ts-lean/tsir"
import { CheckerPanicError, certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { refuse, type DiagnosticCode } from "../diagnostics.ts"
import { spanOf } from "../span.ts"
import { declarations, mapType, recordClassOf, registerAnonymousRecord, typeArgumentsOf, type CheckerType, type TypeMapContext } from "../types.ts"
import type { LowerContext } from "../lower/context.ts"
import type { LibraryApplications } from "../external-reads.ts"
import { freshAssumption, localOf, refuseExpr, valueDeclId } from "../lower/context.ts"
import { lowerExpr, qualifiedText, type Lowered } from "../lower/expr.ts"
import { lowerOpaqueCall } from "../lower/call-flows.ts"
import { areaEntries, EFFECT_ROWS, effectModelLabel, portContractNote } from "../registry/effect.ts"
import { admitsPackageVersion, packageRangeOf } from "../registry/index.ts"
import { declarationPackage } from "../origin.ts"
import { fileNodeLoads } from "./node-resolve.ts"
import { exactLiteralText, staticPropertyKey } from "../lower/literal-text.ts"

// --- model ids (EL-COMP-011 §10) --------------------------------------------

export const EFFECT_TYPE: LibModelId = "pkg:effect/Effect#Effect"
export const RESULT_TYPE: LibModelId = "pkg:effect/Result#Result"
export const OPTION_TYPE: LibModelId = "pkg:effect/Option#Option"
export const LAYER_TYPE: LibModelId = "pkg:effect/Layer#Layer"
export const NEVER_TYPE_MODEL: LibModelId = "lib:ts/never#type"
export const PORT_READ: LibModelId = "pkg:effect/Context#Service"
export const PORT_OP: LibModelId = "pkg:effect/Context#Service.op"
export const GEN: LibModelId = "pkg:effect/Effect#gen"

export const NEVER: TsirType = { k: "lib", model: NEVER_TYPE_MODEL, args: [] }

/** Effect modules whose TYPES are runtime Effect machinery: a type from one of
 * these the adapter does not map is outside the admitted surface (TSL-E401).
 * `Schema`, `Brand`, `Data`, `Types` stay with the type mapper's own rules. */
const RUNTIME_MODULES = new Set([
  "effect", "exit", "cause", "fiber", "fiberid", "stream", "scope", "context", "layer", "queue", "ref",
  "deferred", "schedule", "runtime", "managedruntime", "result", "option", "pubsub", "sink", "channel",
])

// --- declaration origin -----------------------------------------------------

interface EffectName {
  /** Lower-cased module file name (`effect`, `context`, `data`, `schema`…). */
  readonly module: string
  readonly name: string
}

/** The governed range of the `effect` package, read from its registry entries (the one place it lives, ADR-EL-016;
 * `packageRangeOf` refuses entries that disagree), never from a constant of its own (T-P5-15). */
const EFFECT_RANGE: string = (() => {
  const range = packageRangeOf(areaEntries, "effect")
  if (range === undefined) throw new Error("the effect registry entries carry no governed range (EL-COMP-001)")
  return range
})()

/** A module file of the governed package, relative to its root: `dist/<Module>.d.ts` (the major-4 layout) or
 * `<Module>.d.ts`. A declaration in a nested directory (`dist/internal/…`, `dist/unstable/…`) is no Effect module's. */
const EFFECT_MODULE_FILE = /^(?:dist\/)?([^/]+)\.d\.ts$/i

/** A declaration of the `effect` package: the module file it is declared in, and the package's version verdict. */
interface EffectDeclaration {
  /** Lower-cased module file name (`effect`, `context`…); `undefined` for a file of the package that is no module file
   * ({@link EFFECT_MODULE_FILE}). */
  readonly module: string | undefined
  /** `undefined` when the package's version is inside the governed range ({@link EFFECT_RANGE}); otherwise the version
   * found, spelled for the refusal (`effect@3.10.0`, or an `effect` package that records no version). */
  readonly ungoverned: string | undefined
}

/** Whether a declaration file lies in the `effect` package, and if so whether that package is governed (ADR-EL-016,
 * EL-COMP-001 pin policy 1, EL-COMP-011 §1; T-P5-15). Membership is decided by the package root, never by a layout:
 * every file under an installed package whose `package.json` names `effect` (`origin.ts#declarationPackage`, the root
 * `resolveOrigin` attributes it to), or under a `node_modules/effect` directory, is the package's, whether it ships
 * `dist/<Module>.d.ts` (major 4), `dist/dts/<Module>.d.ts` (major 3) or `<Module>.d.ts`. The version is the one that
 * `package.json` records, compared with the registry entries' range (`admitsPackageVersion`); a `node_modules/effect`
 * directory with no `package.json`, one that names another package, or a package that records no version is not
 * governed. */
function effectDeclarationAt(adapter: CheckerAdapter, path: string): EffectDeclaration | undefined {
  const installed = declarationPackage(adapter, path)
  if (installed === undefined) return undefined
  const manifest = installed.manifest
  const named = manifest?.name === "effect"
  if (!named && installed.installedAs !== "effect") return undefined
  const version = named ? manifest.version : undefined
  const ungoverned = admitsPackageVersion(EFFECT_RANGE, version)
    ? undefined
    : manifest === undefined
      ? "an `effect` package directory with no package.json"
      : !named
        ? `a package named ${JSON.stringify(manifest.name)} in an \`effect\` directory`
        : version === undefined
          ? "an `effect` package that records no version"
          : `effect@${version}`
  const root = named ? manifest.root : installed.directory
  const file = path.replaceAll("\\", "/")
  const m = EFFECT_MODULE_FILE.exec(file.slice(root.length + 1))
  return { module: m === null ? undefined : m[1]!.toLowerCase(), ungoverned }
}

/** The Effect declaration of a symbol, recognised only inside the governed version range: a declaration of an
 * un-governed `effect` package is never an Effect name (no row, type or port matches it; {@link ungovernedEffectAt}
 * refuses it, TSL-E408). */
function effectNameOfSymbol(adapter: CheckerAdapter, symbol: SymbolRef | undefined): EffectName | undefined {
  if (symbol === undefined) return undefined
  const path = adapter.declarationPaths(symbol)[0]
  if (typeof path !== "string") return undefined
  const declared = effectDeclarationAt(adapter, path)
  return declared?.module === undefined || declared.ungoverned !== undefined ? undefined : { module: declared.module, name: adapter.symbolName(symbol) }
}

/** The functions of Effect whose code was read (T-P6-467), by the module they are in: each reads its argument, keeps no reference to it and
 * gives it to nobody. `functions`: what each calls, which was read too. `sha256`: the file, by version. Any other version or file is code
 * nobody has read. */
const READ_FILES: ReadonlyMap<string, { readonly functions: ReadonlyMap<string, string>; readonly sha256: ReadonlyMap<string, string> }> = new Map([
  ["Record", {
    functions: new Map([
      ["keys", "`Object.keys`"],
      ["size", "`Record.keys`, which calls `Object.keys`"],
    ]),
    sha256: new Map([
      ["4.0.0-rc.117", "c5e031b0b29b02fd1760da23843d04c3d288809c56af47e4443a4b567fc2154d"],
      ["4.1.2", "a696412bf2fe9bd785f5454caa4be6325d0fd927e6b8df86bccc6b21a611ae8b"],
    ]),
  }],
])

/** The file behind `import … from "effect"`, by version: it gives each module of {@link READ_FILES} under its own name, from the file beside it. */
const READ_INDEX: ReadonlyMap<string, string> = new Map([
  ["4.0.0-rc.117", "4829ecf5d351de9fff1a87d71d4a333d9f42489164098a114377b65ac91520a9"],
  ["4.1.2", "656bed08750f75b3a36dcf47b4d25e23ebf4c4a5b250e7ca472e2ae4b1bc3c76"],
])

/** A function of a package that is on the list of read ones. */
export interface ReadFunction {
  /** The function with its package, version, file and what it calls, in words. */
  readonly what: string
  /** Why the code that runs is not the one that was read, or `undefined`: it is. */
  readonly differs: string | undefined
}

/** The function `names` (`["Record", "keys"]`) that the module `from` imports from `specifier`, if it is one of {@link READ_FILES}, judged by
 * the files that Node loads for that import. What the type checker calls it says nothing here: a declaration can name another file. */
export function readFunctionAt(from: string, specifier: string, names: readonly string[]): ReadFunction | undefined {
  const [module, name, more] = specifier === "effect" ? names : specifier.startsWith("effect/") ? [specifier.slice("effect/".length), ...names] : []
  const row = module === undefined || more !== undefined ? undefined : READ_FILES.get(module)
  const calls = row?.functions.get(name ?? "")
  if (row === undefined || calls === undefined) return undefined
  const loaded = fileNodeLoads(from, "effect", specifier === "effect" ? "." : `./${module}`)
  const said = `\`${module}.${name}\` of effect`
  if (loaded === undefined) return { what: said, differs: "which file runs cannot be decided" }
  const { version } = loaded
  const [path, file] = specifier === "effect" ? [loaded.path, loaded.file].map((index) => join(dirname(index), `${module}.js`)) as [string, string] : [loaded.path, loaded.file]
  const hash = (file: string): string | undefined => {
    try {
      return createHash("sha256").update(readFileSync(file, "utf8")).digest("hex")
    } catch {
      return undefined
    }
  }
  const label = `${said}@${version} (${file}`
  const read = row.sha256.get(version ?? "")
  if (read === undefined) return { what: `${label})`, differs: `it was read in ${[...row.sha256.keys()].join(" and ")}` }
  if (specifier === "effect" && hash(loaded.path) !== READ_INDEX.get(version ?? "")) return { what: `${label})`, differs: "the file behind `effect` is another one" }
  const found = hash(path)
  return found === read
    ? { what: `${label}, SHA-256 ${read}; it calls ${calls})`, differs: undefined }
    : { what: `${label})`, differs: found === undefined ? "the file cannot be read" : `the file has the SHA-256 ${found}` }
}

/** The found version of an un-governed `effect` package a symbol is declared in, `undefined` for every other symbol
 * (a governed Effect declaration included). */
function ungovernedEffectOfSymbol(adapter: CheckerAdapter, symbol: SymbolRef | undefined): string | undefined {
  if (symbol === undefined) return undefined
  const path = adapter.declarationPaths(symbol)[0]
  return typeof path === "string" ? effectDeclarationAt(adapter, path)?.ungoverned : undefined
}

/** A type symbol of an un-governed `effect` package: its name and the found version. */
function ungovernedTypeSymbol(adapter: CheckerAdapter, symbol: SymbolRef | undefined): { readonly name: string; readonly found: string } | undefined {
  const found = ungovernedEffectOfSymbol(adapter, symbol)
  return found === undefined || symbol === undefined ? undefined : { name: adapter.symbolName(symbol), found }
}

/** The refusal detail of a reference (a name node, or a property access by its name) to a declaration of an un-governed
 * `effect` package (T-P5-15), resolved through import aliases like {@link effectNameAt}; `undefined` otherwise. */
function ungovernedEffectAt(adapter: CheckerAdapter, node: Node): string | undefined {
  const target = node.kind === SyntaxKind.PropertyAccessExpression ? (node as unknown as { name: Node }).name : node
  const symbol = certain(() => adapter.symbolAt(target))
  return symbol === undefined ? undefined : ungovernedEffectOfSymbol(adapter, certain(() => adapter.canonicalSymbol(symbol)))
}

/** The TSL-E408 detail: the declaration, the version found and the governed range. */
const ungovernedDetail = (what: string, found: string): string =>
  `${what} is declared in ${found}, outside the governed Effect range ${EFFECT_RANGE} (EL-COMP-001): only that range is recognised`

/** The Effect export a name node (an identifier, or the name of a property
 * access) refers to, through import aliases. The NAME is the export's (the
 * symbol before unaliasing): `Effect.catch` is declared `catch_` and exported
 * `as catch`, `Effect.void` likewise (§1: origin plus EXPORT name). */
function effectNameAt(adapter: CheckerAdapter, node: Node): EffectName | undefined {
  const target = node.kind === SyntaxKind.PropertyAccessExpression ? (node as unknown as { name: Node }).name : node
  const symbol = certain(() => adapter.symbolAt(target))
  if (symbol === undefined) return undefined
  const declared = effectNameOfSymbol(adapter, certain(() => adapter.canonicalSymbol(symbol)))
  if (declared === undefined) return undefined
  return adapter.symbolName(symbol).startsWith("__") ? declared : { module: declared.module, name: adapter.symbolName(symbol) }
}

/** The Effect declaration a checker type names: its alias symbol first
 * (`Result`, `Option` are aliases of a union), then its own symbol. */
function effectTypeName(adapter: CheckerAdapter, type: CheckerType): (EffectName & { readonly alias: boolean }) | undefined {
  const alias = effectNameOfSymbol(adapter, certain(() => adapter.aliasSymbol(type)))
  if (alias !== undefined) return { ...alias, alias: true }
  const own = effectNameOfSymbol(adapter, certain(() => adapter.typeSymbol(type)))
  return own === undefined ? undefined : { ...own, alias: false }
}

/** A stable identity for the NAMED declaration a type names:
 * `<decl path>#<name>`. Anonymous types (`__type`, `__object`) have none: two
 * type literals of one file would otherwise share it. */
function identityOfType(adapter: CheckerAdapter, type: CheckerType): string | undefined {
  const symbol = certain(() => adapter.typeSymbol(type))
  if (symbol === undefined) return undefined
  const path = adapter.declarationPaths(symbol)[0]
  const name = adapter.symbolName(symbol)
  if (typeof path !== "string" || name.startsWith("__")) return undefined
  return `${path}#${name}`
}

const isNever = (adapter: CheckerAdapter, type: CheckerType): boolean => adapter.typeFacts(type).has("never")

/** The members of a union type; undefined when the type is not a union. */
function unionMembers(adapter: CheckerAdapter, type: CheckerType): readonly CheckerType[] | undefined {
  return adapter.typeFacts(type).has("union") ? certain(() => adapter.unionParts(type)) : undefined
}

// --- small AST helpers ------------------------------------------------------

type AnyNode = Node & Record<string, unknown>
const n = (node: Node): AnyNode => node as AnyNode
const textOf = (node: Node | undefined): string | undefined =>
  node === undefined ? undefined : ((node as unknown as { text?: string }).text)

/** A string literal's exact value, cooked from its source (T-P2-47): the
 * API's `text` drops a leading U+FEFF, so a service key or a tag `"\uFEFFE"`
 * would read as `"E"` while an expression literal compares the exact units
 * (T-P2-50). No source file → not a literal the adapter reads. */
function stringLiteral(adapter: CheckerAdapter, node: Node | undefined): string | undefined {
  if (node === undefined) return undefined
  if (node.kind !== SyntaxKind.StringLiteral && node.kind !== SyntaxKind.NoSubstitutionTemplateLiteral) return undefined
  const sf = certain(() => adapter.sourceFileOf(node))
  return sf === undefined ? undefined : exactLiteralText(sf, node)
}

/** A member or property name's JavaScript key (`staticPropertyKey`), or
 * `undefined` for a computed name (T-P2-50). */
function memberKey(adapter: CheckerAdapter, name: Node | undefined): string | undefined {
  if (name === undefined) return undefined
  const sf = certain(() => adapter.sourceFileOf(name))
  return sf === undefined ? undefined : staticPropertyKey(sf, name)
}

function hasModifier(node: Node, kind: number): boolean {
  const modifiers = (node as unknown as { modifiers?: readonly Node[] }).modifiers ?? []
  return modifiers.some((m) => m.kind === kind)
}

// --- services (EL-COMP-011 §5) ----------------------------------------------

export interface ServicePort {
  /** The runtime identity of the port (`Context.Service(key)`). */
  readonly key: string
  readonly form: "const" | "class"
  /** Identity of the requirement type (`identityOfType`): the identifier type
   * argument of the const form, the class itself for the class form. */
  readonly identity: string
  /** Identity of the port's operations record (the Shape). */
  readonly shapeIdentity: string | undefined
  readonly shapeType: CheckerType
  /** The symbol id of the tag value (the const, or the class). */
  readonly tagSymbol: number
  readonly declaration: Node
  readonly file: SourceFile
  /** Class form: the tag's name, and its `static readonly op = (…) => …`
   * accessors (member name → arrow function node). */
  readonly className?: string | undefined
  readonly accessors: ReadonlyMap<string, Node>
  /** Class-form members that are not accessors: each refuses on its own
   * (TSL-E402 when it is a Layer, TSL-E403 otherwise); the port stands. */
  readonly strayMembers: readonly Node[]
}

export interface ServiceTable {
  readonly ports: readonly ServicePort[]
  readonly byIdentity: ReadonlyMap<string, readonly ServicePort[]>
  readonly byTagSymbol: ReadonlyMap<number, ServicePort>
  readonly byShapeIdentity: ReadonlyMap<string, readonly ServicePort[]>
  /** The port a declaration is. For a declaration whose port could not be read (a contained checker panic while reading its
   * type arguments or tag: `Context.Service<1e999>("k")`, `Context.Service<typeof K>` with `K = 1e999`), `get` and `has` throw
   * the `CheckerPanicError`, so the one that asks about THAT declaration refuses it (`TSL-E218` / `TSL-E241`) and no other
   * declaration of the project is touched (T-CHK-13). */
  readonly byDeclaration: ReadonlyMap<Node, ServicePort>
}

/** The ports by declaration, throwing for a declaration whose port the checker could not answer for. */
class PortsByDeclaration extends Map<Node, ServicePort> {
  readonly unreadable = new Map<Node, CheckerPanicError>()
  override get(declaration: Node): ServicePort | undefined {
    const panic = this.unreadable.get(declaration)
    if (panic !== undefined) throw panic
    return super.get(declaration)
  }
  override has(declaration: Node): boolean {
    const panic = this.unreadable.get(declaration)
    if (panic !== undefined) throw panic
    return super.has(declaration)
  }
}

const tables = new WeakMap<CheckerAdapter, ServiceTable>()

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key)
  if (list === undefined) map.set(key, [value])
  else list.push(value)
}

/** The project's `Context.Service` ports, collected once per checker session. */
export function serviceTable(adapter: CheckerAdapter, sourceFiles: readonly SourceFile[]): ServiceTable {
  const cached = tables.get(adapter)
  if (cached !== undefined) return cached
  const ports: ServicePort[] = []
  const byDeclaration = new PortsByDeclaration()
  // One declaration the checker cannot answer for must not end the project: its panic is kept against that declaration
  // (`PortsByDeclaration`) and the scan goes on (T-CHK-13, C09.37; before, the throw left every declaration that asked the
  // table, and the collection's set-aside of an unrelated one, lost).
  const collect = (declaration: Node, read: () => ServicePort | undefined): void => {
    try {
      const port = read()
      if (port !== undefined) ports.push(port)
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      byDeclaration.unreadable.set(declaration, error)
    }
  }
  for (const file of sourceFiles) {
    if (file.isDeclarationFile) continue
    for (const statement of file.statements ?? []) {
      if (statement.kind === SyntaxKind.VariableStatement) {
        const list = n(statement)["declarationList"] as { declarations?: readonly Node[] } | undefined
        for (const declaration of list?.declarations ?? []) collect(declaration, () => constFormPort(adapter, file, declaration))
      } else if (statement.kind === SyntaxKind.ClassDeclaration) {
        collect(statement, () => classFormPort(adapter, file, statement))
      }
    }
  }
  const byIdentity = new Map<string, ServicePort[]>()
  const byShapeIdentity = new Map<string, ServicePort[]>()
  const byTagSymbol = new Map<number, ServicePort>()
  for (const port of ports) {
    push(byIdentity, port.identity, port)
    if (port.shapeIdentity !== undefined) push(byShapeIdentity, port.shapeIdentity, port)
    byTagSymbol.set(port.tagSymbol, port)
    byDeclaration.set(port.declaration, port)
  }
  const table: ServiceTable = { ports, byIdentity, byTagSymbol, byShapeIdentity, byDeclaration }
  tables.set(adapter, table)
  return table
}

/** `const Tag = Context.Service<Identifier, Shape = Identifier>("key")`. */
function constFormPort(adapter: CheckerAdapter, file: SourceFile, declaration: Node): ServicePort | undefined {
  const init = n(declaration)["initializer"] as Node | undefined
  if (init === undefined || init.kind !== SyntaxKind.CallExpression) return undefined
  const call = n(init)
  const callee = call["expression"] as Node
  const name = effectNameAt(adapter, callee)
  if (name?.module !== "context" || name.name !== "Service") return undefined
  const args = (call["arguments"] as readonly Node[] | undefined) ?? []
  const key = stringLiteral(adapter, args[0])
  const typeArgs = (call["typeArguments"] as readonly Node[] | undefined) ?? []
  const nameNode = n(declaration)["name"] as Node
  const tag = certain(() => adapter.symbolAt(nameNode))
  if (key === undefined || typeArgs.length === 0 || tag === undefined) return undefined
  const identifierType = certain(() => adapter.typeAt(typeArgs[0]!))
  const shapeType = certain(() => adapter.typeAt(typeArgs[1] ?? typeArgs[0]!))
  if (identifierType === undefined || shapeType === undefined) return undefined
  const identity = identityOfType(adapter, identifierType)
  if (identity === undefined) return undefined
  return {
    key,
    form: "const",
    identity,
    shapeIdentity: identityOfType(adapter, shapeType),
    shapeType,
    tagSymbol: adapter.symbolId(tag),
    declaration,
    file,
    accessors: new Map(),
    strayMembers: [],
  }
}

/** `class Tag extends Context.Service<Tag, Shape>()("key") { static readonly
 * op = (…) => Tag.use(…) }`. */
function classFormPort(adapter: CheckerAdapter, file: SourceFile, declaration: Node): ServicePort | undefined {
  const heritage = heritageExpression(declaration)
  if (heritage === undefined || heritage.expression.kind !== SyntaxKind.CallExpression) return undefined
  const outer = n(heritage.expression)
  const inner = outer["expression"] as Node
  if (inner.kind !== SyntaxKind.CallExpression) return undefined
  const innerCall = n(inner)
  const name = effectNameAt(adapter, innerCall["expression"] as Node)
  if (name?.module !== "context" || name.name !== "Service") return undefined
  const typeArgs = (innerCall["typeArguments"] as readonly Node[] | undefined) ?? []
  const key = stringLiteral(adapter, ((outer["arguments"] as readonly Node[] | undefined) ?? [])[0])
  const nameNode = n(declaration)["name"] as Node | undefined
  if (key === undefined || typeArgs.length < 2 || nameNode === undefined) return undefined
  const tag = certain(() => adapter.symbolAt(nameNode))
  const selfType = certain(() => adapter.typeAt(nameNode))
  const shapeType = certain(() => adapter.typeAt(typeArgs[1]!))
  if (tag === undefined || selfType === undefined || shapeType === undefined) return undefined
  const identity = identityOfType(adapter, selfType)
  if (identity === undefined) return undefined
  const accessors = new Map<string, Node>()
  const strayMembers: Node[] = []
  for (const member of (n(declaration)["members"] as readonly Node[] | undefined) ?? []) {
    const init = n(member)["initializer"] as Node | undefined
    const memberName = memberKey(adapter, n(member)["name"] as Node | undefined)
    const isAccessor =
      member.kind === SyntaxKind.PropertyDeclaration &&
      hasModifier(member, SyntaxKind.StaticKeyword) &&
      hasModifier(member, SyntaxKind.ReadonlyKeyword) &&
      memberName !== undefined &&
      init !== undefined &&
      (init.kind === SyntaxKind.ArrowFunction || init.kind === SyntaxKind.FunctionExpression)
    if (isAccessor) accessors.set(memberName!, init!)
    else strayMembers.push(member)
  }
  return {
    key,
    form: "class",
    identity,
    shapeIdentity: identityOfType(adapter, shapeType),
    shapeType,
    tagSymbol: adapter.symbolId(tag),
    declaration,
    file,
    className: textOf(nameNode),
    accessors,
    strayMembers,
  }
}

function heritageExpression(declaration: Node): { readonly expression: Node; readonly typeArguments: readonly Node[] } | undefined {
  const clauses = (n(declaration)["heritageClauses"] as readonly Node[] | undefined) ?? []
  if (clauses.length !== 1) return undefined
  const clause = n(clauses[0]!)
  if (clause["token"] !== SyntaxKind.ExtendsKeyword) return undefined
  const types = (clause["types"] as readonly Node[] | undefined) ?? []
  if (types.length !== 1) return undefined
  const expression = n(types[0]!)["expression"] as Node | undefined
  if (expression === undefined) return undefined
  return { expression, typeArguments: (n(types[0]!)["typeArguments"] as readonly Node[] | undefined) ?? [] }
}

/** The port a tag reference names (an identifier bound to a const-form tag or
 * naming a class-form tag), or undefined. */
export function portOfTagReference(adapter: CheckerAdapter, table: ServiceTable, node: Node): ServicePort | undefined {
  if (table.ports.length === 0 || node.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => adapter.symbolAt(node))
  if (symbol === undefined) return undefined
  return table.byTagSymbol.get(adapter.symbolId(certain(() => adapter.canonicalSymbol(symbol))))
}

// --- tagged data classes (EL-COMP-011 §6) -----------------------------------

export interface DataClass {
  readonly kind: "Data.TaggedError" | "Data.TaggedClass" | "Data.Class" | "Schema.TaggedError"
  /** The `_tag` value (tagged forms). */
  readonly tag: string | undefined
  /** The declared data fields, `_tag` included for tagged forms. */
  readonly fields: ReadonlySet<string>
  /** Whether the class body declares members (refused: TSL-E401). */
  readonly hasMembers: boolean
}

const dataClasses = new WeakMap<Node, DataClass | null>()

/** A class declaration extending one of the tagged data constructors. */
export function dataClassOf(adapter: CheckerAdapter, declaration: Node): DataClass | undefined {
  if (declaration.kind !== SyntaxKind.ClassDeclaration) return undefined
  const cached = dataClasses.get(declaration)
  if (cached !== undefined) return cached ?? undefined
  const found = computeDataClass(adapter, declaration)
  dataClasses.set(declaration, found ?? null)
  return found
}

function computeDataClass(adapter: CheckerAdapter, declaration: Node): DataClass | undefined {
  const heritage = heritageExpression(declaration)
  if (heritage === undefined) return undefined
  const hasMembers = ((n(declaration)["members"] as readonly Node[] | undefined) ?? []).length > 0
  // No type argument: the constructors' fields parameter defaults to `{}`.
  const propsOf = (typeNode: Node | undefined): string[] | undefined => {
    if (typeNode === undefined) return []
    const type = certain(() => adapter.typeAt(typeNode))
    return type === undefined ? undefined : certain(() => adapter.properties(type)).map((p) => adapter.symbolName(p))
  }
  const expression = heritage.expression
  if (expression.kind === SyntaxKind.CallExpression) {
    const call = n(expression)
    const callee = call["expression"] as Node
    const args = (call["arguments"] as readonly Node[] | undefined) ?? []
    if (callee.kind === SyntaxKind.CallExpression) {
      // Schema.TaggedError<Self>()("Tag", { fields })
      const name = effectNameAt(adapter, n(callee)["expression"] as Node)
      if (name?.module !== "schema" || name.name !== "TaggedError") return undefined
      const tag = stringLiteral(adapter, args[0])
      const object = args[1]
      if (tag === undefined || object === undefined || object.kind !== SyntaxKind.ObjectLiteralExpression) return undefined
      const names: string[] = ["_tag"]
      for (const property of (n(object)["properties"] as readonly Node[] | undefined) ?? []) {
        if (property.kind !== SyntaxKind.PropertyAssignment && property.kind !== SyntaxKind.ShorthandPropertyAssignment) return undefined
        const key = memberKey(adapter, n(property)["name"] as Node | undefined)
        if (key === undefined) return undefined
        names.push(key)
      }
      return { kind: "Schema.TaggedError", tag, fields: new Set(names), hasMembers }
    }
    const name = effectNameAt(adapter, callee)
    if (name?.module !== "data" || (name.name !== "TaggedError" && name.name !== "TaggedClass")) return undefined
    const tag = stringLiteral(adapter, args[0])
    const props = propsOf(heritage.typeArguments[0])
    if (tag === undefined || props === undefined || heritage.typeArguments.length > 1) return undefined
    return { kind: name.name === "TaggedError" ? "Data.TaggedError" : "Data.TaggedClass", tag, fields: new Set(["_tag", ...props]), hasMembers }
  }
  const name = effectNameAt(adapter, expression)
  if (name?.module !== "data" || name.name !== "Class" || heritage.typeArguments.length > 1) return undefined
  const props = propsOf(heritage.typeArguments[0])
  return props === undefined ? undefined : { kind: "Data.Class", tag: undefined, fields: new Set(props), hasMembers }
}

/** The record declarations the type mapper produced for data classes, per
 * checker-adapter session and program-wide (a data class is also mapped in the
 * modules that import it), so a lowered member read can be checked by the
 * record its receiver has. */
const dataClassRecords = new WeakMap<CheckerAdapter, Map<string, DataClass>>()

export function registerDataClassRecord(ctx: TypeMapContext, id: TypeId, data: DataClass): void {
  let map = dataClassRecords.get(ctx.adapter)
  if (map === undefined) {
    map = new Map()
    dataClassRecords.set(ctx.adapter, map)
  }
  map.set(id, data)
}

/** The data class a checker type is an instance of (by its declaration). */
export function dataClassOfType(adapter: CheckerAdapter, type: CheckerType): DataClass | undefined {
  const symbol = certain(() => adapter.typeSymbol(type))
  if (symbol === undefined || !adapter.symbolFacts(symbol).has("class")) return undefined
  const declaration = certain(() => adapter.primaryDeclaration(symbol))
  return declaration === undefined ? undefined : dataClassOf(adapter, declaration)
}

// --- type mapping (EL-COMP-011 §2, §4, §10) ---------------------------------

function typeRefusal(ctx: TypeMapContext, code: DiagnosticCode, at: Node, detail: string): Diagnostic {
  return refuse(code, at, ctx.sourceFile, detail, ctx.repoRoot)
}

const isDiagnostic = (value: TsirType | Diagnostic): value is Diagnostic => (value as Diagnostic).code !== undefined

/** One Effect channel: `never` is the uninhabited `lib:ts/never#type`. */
function mapChannel(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  return isNever(ctx.adapter, type) ? NEVER : mapType(ctx, type, at, depth + 1)
}

const sanitize = (key: string): string => key.replace(/[^A-Za-z0-9]+/g, "_")
const capitalize = (s: string): string => (s === "" ? s : s.charAt(0).toUpperCase() + s.slice(1))

/** The services record for a set of ports: one field per port KEY (the
 * runtime identity; two tags with one key share the slot), sorted, each typed
 * by the port's operations record. */
export function servicesRecord(ctx: TypeMapContext, ports: readonly ServicePort[], at: Node, depth: number): TsirType | Diagnostic {
  const byKey = new Map<string, ServicePort>()
  for (const port of ports) {
    const seen = byKey.get(port.key)
    if (seen !== undefined && seen.shapeIdentity !== port.shapeIdentity) {
      return typeRefusal(ctx, "TSL-E403", at, `two services share the key "${port.key}" with different operation records`)
    }
    byKey.set(port.key, port)
  }
  const keys = [...byKey.keys()].sort()
  const fields: TsirField[] = []
  for (const key of keys) {
    const shape = mapType(ctx, byKey.get(key)!.shapeType, at, depth + 1)
    if (isDiagnostic(shape)) return shape
    fields.push({ name: key, type: shape, optional: false })
  }
  // Identity is the structural key (port keys with their operations records), like any anonymous record:
  // two ports with one key and different shapes get two declarations, never one.
  const registered = registerAnonymousRecord(ctx, "Services", keys.map(sanitize), fields, at)
  if ("code" in registered) return registered
  const id: TypeId = registered.id
  return { k: "ref", decl: id }
}

/** The requirement channel `R`: `never` is `lib:ts/never#type` (Lean `Unit`);
 * otherwise every member of the union must be a recognized port. */
function mapRequirements(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  if (isNever(ctx.adapter, type)) return NEVER
  const table = serviceTable(ctx.adapter, ctx.sourceFiles)
  const parts = unionMembers(ctx.adapter, type) ?? [type]
  const ports: ServicePort[] = []
  for (const part of parts) {
    const identity = identityOfType(ctx.adapter, part)
    const found = identity === undefined ? undefined : table.byIdentity.get(identity)
    if (found === undefined || found.length === 0) {
      return typeRefusal(ctx, "TSL-E403", at, `the requirement ${certain(() => ctx.adapter.typeText(part))} is not a Context.Service port of the project`)
    }
    const keys = new Set(found.map((p) => p.key))
    if (keys.size > 1) {
      return typeRefusal(ctx, "TSL-E403", at, `the requirement ${certain(() => ctx.adapter.typeText(part))} names several ports (${[...keys].sort().join(", ")}): the key, not the type, is the runtime identity`)
    }
    ports.push(found[0]!)
  }
  return servicesRecord(ctx, ports, at, depth)
}

interface TypeFacts {
  readonly name: (EffectName & { readonly alias: boolean }) | undefined
  readonly identity: string | undefined
  /** The declared name and the found version when the type names a declaration of an un-governed `effect` package
   * (T-P5-15): its alias symbol's, else its own symbol's, like {@link effectTypeName}. */
  readonly ungoverned: { readonly name: string; readonly found: string } | undefined
}

/** Per checker session, the adapter-relevant facts of a type handle by id: the
 * type mapper consults the adapter on every type, so the symbol round trips
 * happen once per type. */
const typeFacts = new WeakMap<CheckerAdapter, Map<number, TypeFacts>>()

function factsOf(adapter: CheckerAdapter, type: CheckerType): TypeFacts {
  const id = adapter.typeId(type)
  let cache = typeFacts.get(adapter)
  if (cache === undefined) {
    cache = new Map()
    typeFacts.set(adapter, cache)
  }
  const hit = cache.get(id)
  if (hit !== undefined) return hit
  const name = effectTypeName(adapter, type)
  const ungoverned = name === undefined ? (ungovernedTypeSymbol(adapter, certain(() => adapter.aliasSymbol(type))) ?? ungovernedTypeSymbol(adapter, certain(() => adapter.typeSymbol(type)))) : undefined
  const facts: TypeFacts = { name, identity: identityOfType(adapter, type), ungoverned }
  cache.set(id, facts)
  return facts
}

/** The two types `effect` declares as a union, by the declarations of their members: the model, the member whose type arguments are
 * the channels, and the other one. */
const EFFECT_UNIONS: readonly { readonly model: LibModelId; readonly module: string; readonly members: readonly [string, string] }[] = [
  { model: RESULT_TYPE, module: "result", members: ["Success", "Failure"] },
  { model: OPTION_TYPE, module: "option", members: ["Some", "None"] },
]

/** The `Result` or the `Option` a union is, given by its members without the nils: exactly the two members `effect` declares for it,
 * of the same channels. The members decide it, never the name the type is reached by: the checker gives the union the alias
 * that named it last (`type OS = Option.Option<string>` is `OS`, and `OS | undefined` is no alias). */
export function effectUnionOf(ctx: TypeMapContext, members: readonly CheckerType[]): { readonly model: LibModelId; readonly channels: readonly CheckerType[] } | undefined {
  if (members.length !== 2) return undefined
  const names = members.map((member) => factsOf(ctx.adapter, member).name)
  for (const union of EFFECT_UNIONS) {
    const [holder, other] = union.members.map((member) => members[names.findIndex((name) => name?.module === union.module && name.name === member)])
    if (holder === undefined || other === undefined) continue
    const channels = typeArgumentsOf(ctx, holder)
    const same = typeArgumentsOf(ctx, other)
    if (channels === undefined || same === undefined) return undefined
    return channels.every((channel, i) => ctx.adapter.typeId(channel) === ctx.adapter.typeId(same[i]!)) ? { model: union.model, channels } : undefined
  }
  return undefined
}

/** The mapping of a union that is a `Result` or an `Option` of `effect` ({@link effectUnionOf}); undefined for any other. */
export function mapEffectUnion(ctx: TypeMapContext, members: readonly CheckerType[], at: Node, depth: number): TsirType | Diagnostic | undefined {
  const union = effectUnionOf(ctx, members)
  if (union === undefined) return undefined
  const args: TsirType[] = []
  for (const channel of union.channels) {
    const mapped = mapChannel(ctx, channel, at, depth)
    if (isDiagnostic(mapped)) return mapped
    args.push(mapped)
  }
  return { k: "lib", model: union.model, args }
}

/** The adapter's type mapping, consulted first by `mapType`: undefined when
 * the type is not the adapter's (the ordinary mapping applies). */
export function mapEffectType(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic | undefined {
  const { name, identity, ungoverned } = factsOf(ctx.adapter, type)
  if (ungoverned !== undefined) return typeRefusal(ctx, "TSL-E408", at, ungovernedDetail(`the type ${ungoverned.name}`, ungoverned.found))
  const union = mapEffectUnion(ctx, unionMembers(ctx.adapter, type) ?? [], at, depth)
  if (union !== undefined) return union
  if (name === undefined) {
    // A class-form service tag used as a value TYPE (its instance type).
    if (identity !== undefined) {
      const table = serviceTable(ctx.adapter, ctx.sourceFiles)
      if (table.ports.length > 0 && (table.byIdentity.get(identity) ?? []).some((p) => p.form === "class")) {
        return typeRefusal(ctx, "TSL-E403", at, `the service class ${certain(() => ctx.adapter.typeText(type))} is a port, not a value type`)
      }
    }
    return undefined
  }
  if (name.module === "effect" && name.name === "Effect" && !name.alias) {
    const args = typeArgumentsOf(ctx, type)
    if (args === undefined || args.length !== 3) return typeRefusal(ctx, "TSL-E401", at, "an Effect type without its three channels")
    const a = mapChannel(ctx, args[0]!, at, depth)
    if (isDiagnostic(a)) return a
    const e = mapChannel(ctx, args[1]!, at, depth)
    if (isDiagnostic(e)) return e
    const r = mapRequirements(ctx, args[2]!, at, depth)
    if (isDiagnostic(r)) return r
    return { k: "lib", model: EFFECT_TYPE, args: [a, e, r] }
  }
  if (name.module === "layer" && name.name === "Layer") return { k: "lib", model: LAYER_TYPE, args: [] }
  if (name.module === "context") {
    return typeRefusal(ctx, "TSL-E403", at, `the Context type ${name.name} is a port or a context, not a value type`)
  }
  if (RUNTIME_MODULES.has(name.module)) {
    return typeRefusal(ctx, "TSL-E401", at, `the Effect type ${name.module}.${name.name} (${certain(() => ctx.adapter.typeText(type))})`)
  }
  return undefined
}

// --- channel embedding (EL-COMP-011 §4 "Composition widens the channels") ---

const shapeKey = (type: TsirType): string => typeKey(type, true)
const sameType = (a: TsirType, b: TsirType): boolean => shapeKey(a) === shapeKey(b)
const isNeverType = (type: TsirType): boolean => type.k === "lib" && type.model === NEVER_TYPE_MODEL

/** Whether an error type `sub` embeds into `sup` by a union injection: `never`,
 * the same type, a string literal or enum inside a wider enum or `string`, a
 * number literal inside `number`, a variant (or a named record equal to one)
 * of a `_tag` union, or a sub-union of it. */
export function embedsError(ctx: TypeMapContext, sub: TsirType, sup: TsirType): boolean {
  if (isNeverType(sub) || sameType(sub, sup)) return true
  const members = (type: TsirType): readonly string[] | undefined => {
    if (type.k === "lit" && typeof type.value === "string") return [type.value]
    if (type.k !== "ref") return undefined
    const decl = declarations(ctx).get(type.decl)
    return decl?.k === "enum" ? decl.members : undefined
  }
  const subMembers = members(sub)
  if (subMembers !== undefined) {
    if (sup.k === "str") return true
    const supMembers = members(sup)
    return supMembers !== undefined && subMembers.every((m) => supMembers.includes(m))
  }
  if (sub.k === "lit" && typeof sub.value === "number") return sup.k === "num"
  if (sup.k !== "ref" || sub.k !== "ref") return false
  const union = declarations(ctx).get(sup.decl)
  if (union?.k !== "union") return false
  const variantOf = (record: TypeId): boolean => {
    if (union.variants.some((v) => v.record === record)) return true
    const decl = declarations(ctx).get(record)
    if (decl?.k !== "record") return false
    const tag = allFields(decl).find((f) => f.name === union.tagField)
    const tagType = tag?.type
    if (tagType === undefined || tagType.k !== "lit" || typeof tagType.value !== "string") return false
    const tagValue = tagType.value
    const variant = union.variants.find((v) => v.tag === tagValue)
    const own = variant === undefined ? undefined : declarations(ctx).get(variant.record)
    if (own?.k !== "record") return false
    const besideTag = (record: typeof decl): readonly TsirField[] => allFields(record).filter((f) => f.name !== union.tagField)
    const [rest, wanted] = [besideTag(decl), besideTag(own)]
    return rest.length === wanted.length && wanted.every((f) => rest.some((g) => g.name === f.name && g.optional === f.optional && sameType(g.type, f.type)))
  }
  const subDecl = declarations(ctx).get(sub.decl)
  if (subDecl?.k === "union") return subDecl.tagField === union.tagField && subDecl.variants.every((v) => union.variants.some((w) => w.tag === v.tag))
  return variantOf(sub.decl)
}

/** Whether a requirement channel `sub` embeds into `sup` by record projection. */
export function embedsRequirements(ctx: TypeMapContext, sub: TsirType, sup: TsirType): boolean {
  if (isNeverType(sub) || sameType(sub, sup)) return true
  if (sub.k !== "ref" || sup.k !== "ref") return false
  const a = declarations(ctx).get(sub.decl)
  const b = declarations(ctx).get(sup.decl)
  if (a?.k !== "record" || b?.k !== "record") return false
  return a.fields.every((f) => b.fields.some((g) => g.name === f.name && sameType(g.type, f.type)))
}

/** The `[A, E, R]` channels of an Effect-typed TSIR type. */
export function effectChannels(type: TsirType): readonly [TsirType, TsirType, TsirType] | undefined {
  if (type.k !== "lib" || type.model !== EFFECT_TYPE || type.args.length !== 3) return undefined
  return [type.args[0]!, type.args[1]!, type.args[2]!]
}

export function spanIn(node: Node, sf: SourceFile, repoRoot: string): SourceSpan {
  return spanOf(node, sf, repoRoot)
}

// --- what the adapter's calls apply (EL-COMP-013 §3) -----------------------

/** The calls that neither call nor run what they are handed. */
const HOLDING_CALLS: ReadonlySet<LibModelId> = new Set(["pkg:effect/Effect#succeed", "pkg:effect/Effect#fail", GEN])

/** What the adapter's calls apply (T-P6-91), read by `external-reads.ts#functionInputAssumptions`. An Effect is a
 * function of its services in the model (EL-COMP-011 §2). A port operation is the handler a Layer binds, whatever its
 * arguments. A row calls its function operands and runs its Effect operands (`Effect.all`'s are the items of its tuple
 * literal) and the Effect a function operand answers; `succeed` and `fail` only hold theirs, and a generator block's body is
 * the program's own, whose `yield*`s are judged one by one. */
export const EFFECT_APPLICATIONS: LibraryApplications = {
  noun: "Effect",
  computation: (model) => model === EFFECT_TYPE,
  applied: (call) => {
    if (!call.model.startsWith("pkg:effect/")) return undefined
    if (call.model === PORT_OP) return { handler: call.receiver?.k === "field" ? call.receiver.name : "op" }
    const by = `\`${effectModelLabel(call.model)}\``
    if (HOLDING_CALLS.has(call.model)) return { operands: [], by }
    return { operands: call.args.flatMap((arg) => (arg.k === "array" ? arg.items.map((item) => item.value) : [arg])), by }
  },
}

// --- the sequential-only assumption (EL-COMP-011 §7) ------------------------

/** The id prefix of the per-declaration sequential-only assumption (EL-COMP-011 §7), located at the declaration:
 * `a:effect.sequential.<name>`, kind `realm` (a fact of the execution the model assumes, like the async adapter's
 * `a:realm.4.<name>`, EL-COMP-011 §11). */
export const EFFECT_SEQUENTIAL_PREFIX = "a:effect.sequential."

/** The note of {@link effectAssumptions}: EL-COMP-011 §7's statement, verbatim. */
export const EFFECT_SEQUENTIAL_NOTE =
  "sequential semantics only: no fibers, no concurrency, no `Scope`/resource lifetimes, no `Stream`s — a verified function runs its `EffM` to completion on one logical thread."

/** Whether a TSIR value (a type, an expression, a body) holds the Effect carrier type anywhere: an Effect computation
 * is built, returned, taken or bound there. Spans and other strings never match: only a `lib` node of `EFFECT_TYPE`. */
const holdsEffect = (value: unknown): boolean => findNode(value, (node) => node["k"] === "lib" && node["model"] === EFFECT_TYPE) !== undefined

/** The located sequential-only assumption of every declaration of a module that survived extraction and builds or
 * returns an Effect computation (its type, a parameter or a node of its body holds the carrier type): one per
 * declaration, at its span, whose note is EL-COMP-011 §7's statement verbatim, so every report of a module using the
 * adapter states it through the assumption register (T-P5-17). Functions first, then constants, each in module order. */
export function effectAssumptions(module: TsirModule): Assumption[] {
  const decls = [
    ...module.functions.filter((fn: TsirFunction) => holdsEffect([fn.result, fn.params, fn.body])),
    ...module.constants.filter((c: TsirConst) => holdsEffect([c.type, c.value])),
  ]
  return decls.map((d) => ({
    id: `${EFFECT_SEQUENTIAL_PREFIX}${d.name}` as Assumption["id"],
    k: "realm" as const,
    span: d.span,
    note: EFFECT_SEQUENTIAL_NOTE,
  }))
}

// --- expressions (EL-COMP-011 §3, §4, §5, §7, §10) --------------------------


const isLowerRefusal = (value: Lowered | Diagnostic | TsirType): value is Diagnostic => (value as Diagnostic).code !== undefined

function typeAtNode(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`ts-lean internal error: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type, node, 0)
}

/** The callee's name in a relation refusal for an adapter call. */
function adapterCalleeName(callee: Node): string {
  return qualifiedText(callee) ?? "an adapter call"
}

function spanAt(ctx: LowerContext, node: Node): SourceSpan {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

/** The enclosing `Effect.gen` blocks' effect types, innermost last: a `yield*`
 * operand's channels must embed into the block's (composition widening). */
const genStacks = new WeakMap<LowerContext, TsirType[]>()

export function enterGenBlock(ctx: LowerContext, effect: TsirType): void {
  const stack = genStacks.get(ctx) ?? []
  stack.push(effect)
  genStacks.set(ctx, stack)
}

export function leaveGenBlock(ctx: LowerContext): void {
  genStacks.get(ctx)?.pop()
}

/** A port read: the tag evaluated as an effect (`yield* Tag`), typed
 * `Effect<Shape, never, Services{key}>`. */
function portRead(ctx: LowerContext, port: ServicePort, at: Node): Lowered {
  const shape = mapType(ctx.types, port.shapeType, at, 0)
  if (isLowerRefusal(shape)) return shape
  const services = servicesRecord(ctx.types, [port], at, 0)
  if (isLowerRefusal(services)) return services
  const span = spanAt(ctx, at)
  return lowerOpaqueCall(
    ctx,
    { synthesized: "yield* Tag port read" },
    {
      libCall: {
        model: PORT_READ,
        form: null,
        receiver: null,
        args: [{ k: "lit", value: port.key, type: { k: "lit", value: port.key }, span }],
        type: { k: "lib", model: EFFECT_TYPE, args: [shape, NEVER, services] },
      },
    },
    at,
    "a port read",
  )
}

/** A reference to a service tag: legal only as the operand of `yield*` (a port
 * read). Undefined when the identifier is not a tag. */
export function lowerTagReference(ctx: LowerContext, node: Node): Lowered | undefined {
  const table = serviceTable(ctx.adapter, ctx.sourceFiles)
  const port = portOfTagReference(ctx.adapter, table, node)
  if (port === undefined) return undefined
  const parent = node.parent as Node | undefined
  if (parent !== undefined && parent.kind === SyntaxKind.YieldExpression && n(parent)["asteriskToken"] !== undefined) {
    return portRead(ctx, port, node)
  }
  return refuseExpr(ctx, "TSL-E403", node, `the service tag ${textOf(node) ?? port.key} is used as a value outside \`yield*\`, a static accessor or Tag.use/useSync`)
}

/** Calls the adapter owns: members of a service tag (`Tag.use(f)`,
 * `Tag.useSync(f)`, a class-form static accessor), the operations of a port
 * value (`db.findUser(id)`), and every call whose callee is an Effect export
 * other than `Effect.gen` (the block owner, `lower/gen.ts`) and `Schema.*`
 * (§6, the type mapper's). Undefined when the call is none of these. */
export function lowerEffectCall(ctx: LowerContext, node: Node): Lowered | undefined {
  if (node.kind !== SyntaxKind.CallExpression) return undefined
  const call = n(node)
  const callee = call["expression"] as Node
  const args = (call["arguments"] as readonly Node[] | undefined) ?? []
  // A call of an un-governed `effect` package's export (T-P5-15): refused before any row, the block owner `gen` included
  // (`lowerCall` asks the adapter before the registry), never lowered by the major-4 rows nor an opaque external.
  const ungoverned = ungovernedEffectAt(ctx.adapter, callee)
  if (ungoverned !== undefined) return refuseExpr(ctx, "TSL-E408", callee, ungovernedDetail(adapterCalleeName(callee), ungoverned))
  const table = serviceTable(ctx.adapter, ctx.sourceFiles)
  if (callee.kind === SyntaxKind.PropertyAccessExpression && table.ports.length > 0) {
    const receiver = n(callee)["expression"] as Node
    const member = textOf(n(callee)["name"] as Node) ?? ""
    const port = portOfTagReference(ctx.adapter, table, receiver)
    if (port !== undefined) return lowerTagMember(ctx, node, callee, port, member, args)
    const operation = lowerPortOperation(ctx, node, callee, receiver, args, table)
    if (operation !== undefined) return operation
  }
  const name = effectNameAt(ctx.adapter, callee)
  if (name === undefined || name.module === "schema") return undefined
  // `pipe` and the other members every Effect value inherits: on a Schema
  // value they are §6's (the type mapper's and its refusals), not the
  // runtime surface's.
  if ((name.module === "pipeable" || name.module === "inspectable") && callee.kind === SyntaxKind.PropertyAccessExpression) {
    const receiverType = certain(() => ctx.adapter.typeAt(n(callee)["expression"] as Node))
    if (receiverType !== undefined && factsOf(ctx.adapter, receiverType).name?.module === "schema") return undefined
  }
  if (name.module === "effect" && name.name === "gen") return undefined
  if (name.module === "effect" && Object.hasOwn(EFFECT_ROWS, name.name)) return lowerRow(ctx, node, name.name, args)
  if (name.module === "layer") {
    return refuseExpr(ctx, "TSL-E402", node, `Layer.${name.name}(…) binds a concrete value to a port (EL-COMP-011 §5)`)
  }
  if (name.module === "context") {
    return refuseExpr(ctx, "TSL-E403", node, `Context.${name.name}(…) outside a module-level service declaration`)
  }
  return refuseExpr(ctx, "TSL-E401", callee, `${effectLabel(name)} is not a row of EL-COMP-011 §4`)
}

function effectLabel(name: EffectName): string {
  return name.module === "effect" ? `Effect.${name.name}` : `${capitalize(name.module)}.${name.name}`
}

function lowerArgs(ctx: LowerContext, args: readonly Node[]): TsirExpr[] | Diagnostic {
  const out: TsirExpr[] = []
  for (const arg of args) {
    const lowered = lowerExpr(ctx, arg)
    if (isLowerRefusal(lowered)) return lowered
    out.push(lowered)
  }
  return out
}

function lowerTagMember(ctx: LowerContext, node: Node, callee: Node, port: ServicePort, member: string, args: readonly Node[]): Lowered {
  if (member === "use" || member === "useSync") {
    // Context.js: `use(f) = withFiber(fiber => f(get(fiber.context, this)))` —
    // the port read followed by `f` (a flatMap); `useSync` wraps `f`'s value
    // (a map). A JavaScript exception inside `f` is a defect either way.
    if (args.length !== 1) return refuseExpr(ctx, "TSL-E403", node, `Tag.${member} takes exactly one function`)
    const read = portRead(ctx, port, n(callee)["expression"] as Node)
    if (isLowerRefusal(read)) return read
    const f = lowerExpr(ctx, args[0]!)
    if (isLowerRefusal(f)) return f
    const type = typeAtNode(ctx, node)
    if (isLowerRefusal(type)) return type
    const model: LibModelId = member === "use" ? "pkg:effect/Effect#flatMap" : "pkg:effect/Effect#map"
    return lowerOpaqueCall(ctx, { call: node }, { libCall: { model, form: null, receiver: null, args: [read, f], type } }, node, adapterCalleeName(callee))
  }
  if (port.form === "class" && port.accessors.has(member) && port.className !== undefined) {
    const lowered = lowerArgs(ctx, args)
    if (!Array.isArray(lowered)) return lowered as Diagnostic
    const type = typeAtNode(ctx, node)
    if (isLowerRefusal(type)) return type
    return { k: "call", callee: valueDeclId(ctx.repoRoot, port.file.fileName, `${port.className}.${member}`), args: lowered, type, span: spanAt(ctx, node) }
  }
  return refuseExpr(ctx, "TSL-E403", callee, `${textOf(n(callee)["expression"] as Node) ?? port.key}.${member} is neither Tag.use/useSync nor a static accessor of the service class`)
}

/** `port.op(args)` on a value whose type is a port's operations record. */
function lowerPortOperation(ctx: LowerContext, node: Node, callee: Node, receiver: Node, args: readonly Node[], table: ServiceTable): Lowered | undefined {
  const receiverType = certain(() => ctx.adapter.typeAt(receiver))
  const identity = receiverType === undefined ? undefined : identityOfType(ctx.adapter, receiverType)
  if (identity === undefined || (table.byShapeIdentity.get(identity) ?? []).length === 0) return undefined
  if (n(callee)["questionDotToken"] !== undefined || n(node)["questionDotToken"] !== undefined) {
    return refuseExpr(ctx, "TSL-E403", callee, "an optional-chained port operation")
  }
  const member = textOf(n(callee)["name"] as Node) ?? ""
  const obj = lowerExpr(ctx, receiver)
  if (isLowerRefusal(obj)) return obj
  const fnType = typeAtNode(ctx, callee)
  if (isLowerRefusal(fnType)) return fnType
  if (fnType.k !== "fn") return refuseExpr(ctx, "TSL-E403", callee, `${member} is not an operation (a function-typed member) of the port`)
  const lowered = lowerArgs(ctx, args)
  if (!Array.isArray(lowered)) return lowered as Diagnostic
  const type = typeAtNode(ctx, node)
  if (isLowerRefusal(type)) return type
  const field: TsirExpr = { k: "field", obj, name: member, optionalChain: false, type: fnType, span: spanAt(ctx, callee) }
  // The port operation's contract (`PORT_OPERATION_CONTRACT`, EL-COMP-011 §5; T-P6-72) is the Layer binding's ASSUMED one:
  // recorded here, at the call's own span, whenever an operand could hold a slot the handler might write, so it reaches
  // the assumption register; R-External applies the contract only to a call that carries this record. Like a cast's, the
  // record stays when the call is refused below (`TSL-E305`): its declaration is refused with it, and an assumption of a
  // refused declaration supports no claim.
  if (lowered.some((arg) => mayHoldSlot(arg.type))) freshAssumption(ctx, node, "external", portContractNote([...new Set((table.byShapeIdentity.get(identity) ?? []).map((port) => `${port.key}.${member}`))].sort()))
  return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: PORT_OP, form: null, receiver: field, args: lowered, type } }, node, adapterCalleeName(callee))
}

/** Whether a value of this type might hold a slot a callee could write: a superset of R-External's own test
 * (`ownership/external.ts#holdsWritable`, which also resolves references), so a port operation call R-External would
 * judge always carries its assumption. A primitive, an option of one and a function hold none. */
function mayHoldSlot(type: TsirType): boolean {
  if (type.k === "option") return mayHoldSlot(type.some)
  return type.k !== "fn" && !isPrimitiveType(type)
}

function lowerRow(ctx: LowerContext, node: Node, name: string, args: readonly Node[]): Lowered {
  const { arity, dataFirst } = EFFECT_ROWS[name]!
  if (args.length < arity) {
    return refuseExpr(ctx, "TSL-E401", node, `Effect.${name} in its data-last (curried) form: v0 admits the data-first call ${dataFirst}`)
  }
  if (args.length > arity) {
    return refuseExpr(ctx, "TSL-E401", node, `Effect.${name} with ${args.length} arguments: v0 admits ${dataFirst} only (no options, no array of tags, no fallback handler)`)
  }
  if (name === "catchTag" && stringLiteral(ctx.adapter, args[1]) === undefined) {
    return refuseExpr(ctx, "TSL-E401", args[1]!, "Effect.catchTag with a tag that is not one string literal (an array of tags, or a computed tag)")
  }
  if (name === "all") {
    const list = args[0]!
    const elements = list.kind === SyntaxKind.ArrayLiteralExpression ? ((n(list)["elements"] as readonly Node[] | undefined) ?? []) : undefined
    if (elements === undefined || elements.some((e) => e.kind === SyntaxKind.SpreadElement)) {
      return refuseExpr(ctx, "TSL-E401", list, "Effect.all over something other than a tuple literal of effects (a record, an iterable, a spread)")
    }
  }
  const lowered = name === "all" ? lowerTuple(ctx, args[0]!) : lowerArgs(ctx, args)
  if (!Array.isArray(lowered)) return lowered as Diagnostic
  const type = name === "all" ? allResultType(ctx, node, lowered[0]!) : typeAtNode(ctx, node)
  if (isLowerRefusal(type)) return type
  const channels = effectChannels(type)
  if (channels === undefined) return refuseExpr(ctx, "TSL-E401", node, `Effect.${name} whose result is not an Effect`)
  const effectArg = (i: number): readonly [TsirType, TsirType, TsirType] | undefined => effectChannels(lowered[i]!.type)
  switch (name) {
    case "sync": {
      const thunk = lowered[0]!
      if (thunk.type.k !== "fn" || thunk.type.params.length !== 0) {
        return refuseExpr(ctx, "TSL-E401", args[0]!, "Effect.sync takes a zero-argument thunk")
      }
      break
    }
    case "map":
    case "flatMap":
    case "result":
    case "option":
    case "catch":
    case "catchTag": {
      const protectedEffect = effectArg(0)
      if (protectedEffect === undefined) return refuseExpr(ctx, "TSL-E401", args[0]!, `the first argument of Effect.${name} is not an Effect`)
      if (name === "catchTag" || name === "catch") {
        const handler = lowered[name === "catchTag" ? 2 : 1]!
        const handled = handler.type.k === "fn" ? effectChannels(handler.type.result) : undefined
        if (handled === undefined) return refuseExpr(ctx, "TSL-E401", args[name === "catchTag" ? 2 : 1]!, `the handler of Effect.${name} does not return an Effect`)
        const [a] = protectedEffect
        if (!isNeverType(handled[0]) && !sameType(handled[0], a)) {
          return refuseExpr(ctx, "TSL-E405", node, `the handler of Effect.${name} succeeds with another type than the protected effect (the model keeps one success type A)`)
        }
        if (!embedsRequirements(ctx.types, handled[2], channels[2]) || !embedsRequirements(ctx.types, protectedEffect[2], channels[2])) {
          return refuseExpr(ctx, "TSL-E405", node, `the requirements of Effect.${name}'s operands do not embed into its own`)
        }
        if (name === "catchTag") {
          const tag = stringLiteral(ctx.adapter, args[1])!
          const e = protectedEffect[1]
          const union = e.k === "ref" ? declarations(ctx.types).get(e.decl) : undefined
          if (union?.k !== "union" || union.tagField !== "_tag" || !union.variants.some((v) => v.tag === tag)) {
            return refuseExpr(ctx, "TSL-E405", args[1]!, `Effect.catchTag("${tag}") on an error type that is not a _tag union with a "${tag}" variant (the runtime matches the _tag field only)`)
          }
          if (!embedsError(ctx.types, handled[1], e)) {
            return refuseExpr(ctx, "TSL-E405", node, "the handler of Effect.catchTag fails with an error type that is not never or a sub-union of the protected effect's (the model keeps E)")
          }
        }
      }
      break
    }
    case "all": {
      if (lowered[0]!.k !== "array" || lowered[0]!.items.some((item) => effectChannels(item.value.type) === undefined)) {
        return refuseExpr(ctx, "TSL-E401", args[0]!, "Effect.all over a tuple whose members are not all effects")
      }
      break
    }
  }
  return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: `pkg:effect/Effect#${name}` as LibModelId, form: null, receiver: null, args: lowered, type } }, node, adapterCalleeName(n(node)["expression"] as Node))
}

/** The tuple literal `[ea, eb, …]` of `Effect.all`, lowered member by member
 * and typed as the tuple of the members' types (the literal's own checker type
 * would go through the type mapper's tuple rule, which refuses every tuple
 * today, T-P0-53). */
function lowerTuple(ctx: LowerContext, list: Node): TsirExpr[] | Diagnostic {
  const elements = (n(list)["elements"] as readonly Node[] | undefined) ?? []
  const items = lowerArgs(ctx, elements)
  if (!Array.isArray(items)) return items
  const array: TsirExpr = {
    k: "array",
    items: items.map((value) => ({ k: "item" as const, value })),
    type: { k: "tuple", elems: items.map((item) => item.type), readonly: false },
    span: spanAt(ctx, list),
  }
  return [array]
}

/** The type of `Effect.all([ea, eb, …])`: the checker's success type is a
 * mapped tuple type (`{ -readonly [K in keyof Arg]: … }`) with no element
 * flags, so the success channel is the tuple of the members' successes, while
 * the error and requirement channels are the checker's. */
function allResultType(ctx: LowerContext, node: Node, list: TsirExpr): TsirType | Diagnostic {
  if (list.k !== "array") return refuseExpr(ctx, "TSL-E401", node, "Effect.all over something other than a tuple literal of effects")
  const elems: TsirType[] = []
  for (const item of list.items) {
    const channels = effectChannels(item.value.type)
    if (item.k !== "item" || channels === undefined) return refuseExpr(ctx, "TSL-E401", node, "Effect.all over a tuple whose members are not all effects")
    elems.push(channels[0])
  }
  const checkerType = certain(() => ctx.adapter.typeAt(node))
  const args = checkerType === undefined ? undefined : typeArgumentsOf(ctx.types, checkerType)
  if (args === undefined || args.length !== 3) return refuseExpr(ctx, "TSL-E401", node, "Effect.all whose result is not an Effect")
  const e = mapChannel(ctx.types, args[1]!, node, 0)
  if (isLowerRefusal(e)) return e
  const r = mapRequirements(ctx.types, args[2]!, node, 0)
  if (isLowerRefusal(r)) return r
  return { k: "lib", model: EFFECT_TYPE, args: [{ k: "tuple", elems, readonly: false }, e, r] }
}

/** `yield* operand` inside an `Effect.gen` block: the operand must be an effect
 * whose channels embed into the block's; the bound value has type `A`. */
export function lowerYieldStar(ctx: LowerContext, node: Node, arg: TsirExpr): Lowered {
  const channels = effectChannels(arg.type)
  if (channels === undefined) {
    return refuseExpr(ctx, "TSL-E401", node, "yield* of a value that is not an Effect (a yieldable error, an Option or Result value, an iterable)")
  }
  const stack = genStacks.get(ctx) ?? []
  const block = stack.length === 0 ? undefined : effectChannels(stack[stack.length - 1]!)
  if (block !== undefined) {
    if (!embedsError(ctx.types, channels[1], block[1])) {
      return refuseExpr(ctx, "TSL-E405", node, "the yielded effect's error type is not never or a sub-union of the Effect.gen block's")
    }
    if (!embedsRequirements(ctx.types, channels[2], block[2])) {
      return refuseExpr(ctx, "TSL-E405", node, "the yielded effect's requirements are not a subset of the Effect.gen block's")
    }
  }
  return { k: "yieldStar", arg, type: channels[0], span: spanAt(ctx, node) }
}

/** A property read the adapter refuses before its receiver lowers: a value
 * member of an Effect module (`Effect.void`, `Context.empty`…, Schema
 * excepted) or a member of a service tag. Undefined otherwise. */
export function refuseEffectMember(ctx: LowerContext, node: Node): Diagnostic | undefined {
  const receiver = n(node)["expression"] as Node
  const member = textOf(n(node)["name"] as Node) ?? ""
  if (receiver.kind === SyntaxKind.Identifier && localOf(ctx, receiver) === undefined) {
    const table = serviceTable(ctx.adapter, ctx.sourceFiles)
    if (portOfTagReference(ctx.adapter, table, receiver) !== undefined) {
      return refuseExpr(ctx, "TSL-E403", node, `the member ${member} of a service tag is read as a value`)
    }
    const ungoverned = ungovernedEffectAt(ctx.adapter, node)
    if (ungoverned !== undefined) return refuseExpr(ctx, "TSL-E408", node, ungovernedDetail(qualifiedText(node) ?? `the Effect value ${member}`, ungoverned))
    const name = effectNameAt(ctx.adapter, node)
    if (name !== undefined && name.module !== "schema") {
      return refuseExpr(ctx, "TSL-E401", node, `the Effect value ${effectLabel(name)} is not a row of EL-COMP-011 §4`)
    }
    if (name !== undefined) {
      return refuseExpr(ctx, "TSL-E401", node, `the Effect Schema value ${effectLabel(name)} is read in code: a schema is a declaration the adapter reads (EL-COMP-011 §6), not a value the model runs`)
    }
  }
  return undefined
}

/** A member read on a class instance outside the fields its record holds, refused instead of naming a field the record
 * lacks (the projection would not elaborate in Lean). A tagged data class instance (`e.message`, `e.pipe`): the Error and
 * Pipeable members are not modelled (TSL-E401). An admitted user record class (T-P6-05): a method read as a value
 * (`t.m`, `const { m } = t`, `t["m"]`, `t?.m`) is the function `Class.method` over `self`, not a field (TSL-E214).
 * Every member read of a class instance comes here: a property access, a destructuring property and an element key. */
export function refuseDataClassMember(ctx: LowerContext, node: Node, obj: TsirExpr, member: string): Diagnostic | undefined {
  const receiver = obj.type.k === "option" ? obj.type.some : obj.type
  const recordClass = receiver.k === "ref" ? recordClassOf(ctx.types, receiver.decl) : undefined
  if (recordClass !== undefined && !recordClass.fields.has(member)) {
    return refuseExpr(ctx, "TSL-E214", node, `\`.${member}\` of an instance of class ${recordClass.name} read as a value: the record of the class holds only its readonly fields, and a method is the function \`${recordClass.name}.${member}\` over \`self\`, not a field`)
  }
  if (obj.type.k !== "ref") return undefined
  const data = dataClassRecords.get(ctx.adapter)?.get(obj.type.decl)
  if (data === undefined || data.fields.has(member)) return undefined
  return refuseExpr(ctx, "TSL-E401", node, `the member ${member} of a ${data.kind} instance is not one of its declared data fields (the Error and Pipeable members are not modelled)`)
}

// --- schema input domains (T-P5-07, EL-COMP-011 §6) -------------------------

/** The Effect Schema const a parameter's declared type is the decoded `Type` of. */
export interface SchemaRef {
  /** The repository-relative path of the module that declares the const. */
  readonly module: string
  /** The const's name (its export name when `exported`). */
  readonly name: string
  /** Declared with `export`: a harness can import it by name. A const that is
   * not exported has no runtime value outside its module, so DRT cannot draw
   * from it and the domain stays ASSUMED. */
  readonly exported: boolean
}

/** A top-level function parameter declared with a schema's decoded type,
 * `typeof S.Type`, directly or through same-module type aliases
 * (`type RoleName = typeof RoleName.Type`). Such a value is what
 * `Schema.decodeUnknown…(S)` hands its caller: the schema's checks
 * (`Schema.isPattern`, `Schema.brand`, bounds…) hold of it, while the TSIR type
 * the mapper gives it (§6: a type-level definition) keeps only its shape. The
 * decode itself, of an `unknown`, is refused in verified code (TSL-E101), so
 * the declared type is where the schema is visible.
 *
 * This is a CANDIDATE domain, read from syntax only (no checker query: it runs
 * outside the lowering, beside it): `S` is the const of that name declared at
 * the top level of the same module. Whether `S` is an Effect Schema is decided
 * by ORIGIN where its value exists: the DRT harness imports it and accepts it
 * only when `Schema.isSchema` holds of it under the pinned `effect`
 * (`packages/drt/src/schema.ts`, `loadSchema`); anything else stays ASSUMED.
 * Missing a domain is the conservative answer (the parameter keeps its
 * type-derived inputs and its assumption), so the recognizer stays narrow: an
 * imported alias or schema, a generic alias, and a name a type parameter or a
 * parameter of the function shadows are not followed. */
export interface SchemaInputDomain {
  /** The function's TSIR id, `v:<module>#<name>`. */
  readonly decl: string
  readonly fn: string
  /** The parameter's position. */
  readonly param: number
  readonly paramName: string
  readonly schema: SchemaRef
  readonly span: SourceSpan
}

/** The module's top-level type aliases (non-generic) and consts, by name. */
interface ModuleNames {
  readonly aliases: ReadonlyMap<string, Node>
  readonly consts: ReadonlyMap<string, { readonly exported: boolean }>
}

function moduleNames(sf: SourceFile): ModuleNames {
  const aliases = new Map<string, Node>()
  const consts = new Map<string, { readonly exported: boolean }>()
  for (const statement of sf.statements ?? []) {
    if (statement.kind === SyntaxKind.TypeAliasDeclaration) {
      const name = textOf(n(statement)["name"] as Node | undefined)
      const generic = ((n(statement)["typeParameters"] as readonly Node[] | undefined) ?? []).length > 0
      if (name !== undefined && !generic && n(statement)["type"] !== undefined) aliases.set(name, n(statement)["type"] as Node)
    } else if (statement.kind === SyntaxKind.VariableStatement) {
      const exported = hasModifier(statement, SyntaxKind.ExportKeyword)
      const list = n(statement)["declarationList"] as { declarations?: readonly Node[] } | undefined
      for (const declaration of list?.declarations ?? []) {
        const nameNode = n(declaration)["name"] as Node | undefined
        if (nameNode?.kind === SyntaxKind.Identifier && n(declaration)["initializer"] !== undefined) consts.set(textOf(nameNode) ?? "", { exported })
      }
    }
  }
  return { aliases, consts }
}

/** The schema const a declared type node is the decoded type of, or undefined. */
function schemaOfTypeNode(names: ModuleNames, module: string, node: Node | undefined, shadowed: ReadonlySet<string>, seen: Set<string>): SchemaRef | undefined {
  if (node === undefined) return undefined
  if (node.kind === SyntaxKind.TypeQuery) {
    const exprName = n(node)["exprName"] as Node | undefined
    if (exprName === undefined || exprName.kind !== SyntaxKind.QualifiedName) return undefined
    const left = n(exprName)["left"] as Node
    if (left.kind !== SyntaxKind.Identifier || textOf(n(exprName)["right"] as Node | undefined) !== "Type") return undefined
    const name = textOf(left) ?? ""
    const declared = shadowed.has(name) ? undefined : names.consts.get(name)
    return declared === undefined ? undefined : { module, name, exported: declared.exported }
  }
  if (node.kind !== SyntaxKind.TypeReference) return undefined
  if (((n(node)["typeArguments"] as readonly Node[] | undefined) ?? []).length > 0) return undefined
  const typeName = n(node)["typeName"] as Node | undefined
  if (typeName?.kind !== SyntaxKind.Identifier) return undefined
  const name = textOf(typeName) ?? ""
  if (shadowed.has(name) || seen.has(name)) return undefined
  seen.add(name)
  return schemaOfTypeNode(names, module, names.aliases.get(name), shadowed, seen)
}

/** The candidate schema input domains of the project's top-level functions
 * (`function f`, `const f = (…) => …`, `const f = function (…) {…}`), in
 * source order (see `SchemaInputDomain`). */
export function schemaInputDomains(sourceFiles: readonly SourceFile[], repoRoot: string): SchemaInputDomain[] {
  const out: SchemaInputDomain[] = []
  for (const sf of sourceFiles) {
    if (sf.isDeclarationFile) continue
    const names = moduleNames(sf)
    const module = spanOf(sf, sf, repoRoot).file
    const visit = (name: string, fn: Node): void => {
      const params = (n(fn)["parameters"] as readonly Node[] | undefined) ?? []
      const typeParams = (n(fn)["typeParameters"] as readonly Node[] | undefined) ?? []
      const shadowed = new Set([...params, ...typeParams].map((p) => textOf(n(p)["name"] as Node | undefined)).filter((x): x is string => x !== undefined))
      params.forEach((param, index) => {
        const nameNode = n(param)["name"] as Node | undefined
        if (nameNode?.kind !== SyntaxKind.Identifier) return
        const schema = schemaOfTypeNode(names, module, n(param)["type"] as Node | undefined, shadowed, new Set())
        if (schema === undefined) return
        out.push({ decl: `v:${module}#${name}`, fn: name, param: index, paramName: textOf(nameNode) ?? `#${index}`, schema, span: spanOf(param, sf, repoRoot) })
      })
    }
    for (const statement of sf.statements ?? []) {
      if (statement.kind === SyntaxKind.FunctionDeclaration) {
        // An overload signature is not the function (T-P6-85): a call from outside reaches the implementation's parameters,
        // so a schema only an overload names is no input domain of it.
        if (n(statement)["body"] === undefined) continue
        const name = textOf(n(statement)["name"] as Node | undefined)
        if (name !== undefined) visit(name, statement)
      } else if (statement.kind === SyntaxKind.VariableStatement) {
        const list = n(statement)["declarationList"] as { declarations?: readonly Node[] } | undefined
        for (const declaration of list?.declarations ?? []) {
          const nameNode = n(declaration)["name"] as Node | undefined
          const init = n(declaration)["initializer"] as Node | undefined
          if (nameNode?.kind !== SyntaxKind.Identifier || init === undefined) continue
          if (init.kind === SyntaxKind.ArrowFunction || init.kind === SyntaxKind.FunctionExpression) visit(textOf(nameNode) ?? "", init)
        }
      }
    }
  }
  return out
}

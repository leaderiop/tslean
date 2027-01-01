import type { Diagnostic, LibModelId, TsirField, TsirType, TypeId } from "@ts-lean/tsir"
import type { DiagnosticCode } from "../diagnostics.ts"
import { refuse } from "../diagnostics.ts"
import { declarationPackage } from "../origin.ts"
import { areaEntries } from "../registry/effect.ts"
import { admitsPackageVersion, packageRangeOf } from "../registry/index.ts"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { bindingKind, certain, CheckerPanicError, SyntaxKind } from "../tsapi.ts"
import { children, isFunctionLike, startsAbove, strip } from "../lower/syntax-shape.ts"
import type { CheckerType, TypeMapContext } from "../types/context.ts"
import { memberPhrase } from "../types/class-shape.ts"
import { mapType } from "../types/context.ts"
import { registerAnonymousRecord } from "../types/naming.ts"
import { typeArgumentsOf } from "../types/substitution.ts"
import { constantInitializer, doubtAtLoad, givenBy, isLater, isOfModule, isWithin, KEEPING_RULES, ruleOf, type EffectNames } from "./effect-schema.ts"
import { hasModifier, memberKey, n, stringLiteral, textOf } from "./effect-syntax.ts"

/* What the Effect adapter says of a type or a declaration, with no lowering of an expression: `effect.ts` lowers by it, and the type
 * mapper asks it before its own rules. */

// --- model ids (EL-COMP-011 §10) --------------------------------------------

export const EFFECT_TYPE: LibModelId = "pkg:effect/Effect#Effect"
export const RESULT_TYPE: LibModelId = "pkg:effect/Result#Result"
export const OPTION_TYPE: LibModelId = "pkg:effect/Option#Option"
export const LAYER_TYPE: LibModelId = "pkg:effect/Layer#Layer"
export const NEVER_TYPE_MODEL: LibModelId = "lib:ts/never#type"

export const NEVER: TsirType = { k: "lib", model: NEVER_TYPE_MODEL, args: [] }

/** Effect modules whose TYPES are runtime Effect machinery: a type from one of
 * these the adapter does not map is outside the admitted surface (TSL-E401).
 * `Schema`, `Brand`, `Data`, `Types` stay with the type mapper's own rules. */
const RUNTIME_MODULES = new Set([
  "effect", "exit", "cause", "fiber", "fiberid", "stream", "scope", "context", "layer", "queue", "ref",
  "deferred", "schedule", "runtime", "managedruntime", "result", "option", "pubsub", "sink", "channel",
])

/** The governed range of the `effect` package, read from its registry entries (the one place it lives, ADR-EL-016;
 * `packageRangeOf` refuses entries that disagree), never from a constant of its own (T-P5-15). */
const EFFECT_RANGE: string = (() => {
  const range = packageRangeOf(areaEntries, "effect")
  if (range === undefined) throw new Error("the effect registry entries carry no governed range (EL-COMP-001)")
  return range
})()

/** A module file of the governed package, relative to its root: `dist/<Module>.d.ts` (the major-4 layout) or
 * `<Module>.d.ts`. A declaration in a nested directory (`dist/internal/…`, `dist/unstable/…`) is no Effect module's,
 * but for `HttpApiSchema`, which gives a schema its status (T-P6-810): 4.1.2 has it in another directory. */
const EFFECT_MODULE_FILE = /^(?:dist\/)?(?:(?:unstable\/httpapi|http-api)\/(?=HttpApiSchema\.))?([^/]+)\.d\.ts$/i

// --- declaration origin -----------------------------------------------------

export interface EffectName {
  /** Lower-cased module file name (`effect`, `context`, `data`, `schema`…). */
  readonly module: string
  readonly name: string
}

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

/** The folder and the version of the governed package, for a file that is one of its modules. */
export function governedRootOf(adapter: CheckerAdapter, path: string): { readonly root: string; readonly version: string } | undefined {
  const declared = effectDeclarationAt(adapter, path)
  if (declared?.module === undefined || declared.ungoverned !== undefined) return undefined
  const { root, version } = declarationPackage(adapter, path)!.manifest!
  return { root, version: version! }
}

/** The Effect declaration of a symbol, recognised only inside the governed version range: a declaration of an
 * un-governed `effect` package is never an Effect name (no row, type or port matches it; {@link ungovernedEffectAt}
 * refuses it, TSL-E408). */
function effectNameOfSymbol(adapter: CheckerAdapter, symbol: SymbolRef | undefined): EffectName | undefined {
  if (symbol === undefined) return undefined
  const path = adapter.declarationPaths(symbol)[0]
  if (typeof path !== "string") return undefined
  const module = governedModuleAt(adapter, path)
  return module === undefined ? undefined : { module, name: adapter.symbolName(symbol) }
}

function governedModuleAt(adapter: CheckerAdapter, path: string): string | undefined {
  const declared = effectDeclarationAt(adapter, path)
  return declared?.ungoverned === undefined ? declared?.module : undefined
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
export function ungovernedEffectAt(adapter: CheckerAdapter, node: Node): string | undefined {
  const target = node.kind === SyntaxKind.PropertyAccessExpression ? (node as unknown as { name: Node }).name : node
  return ungovernedEffectBehind(adapter, certain(() => adapter.symbolAt(target)))
}

/** {@link ungovernedEffectAt} of a symbol that the program reads. */
export const ungovernedEffectBehind = (adapter: CheckerAdapter, symbol: SymbolRef | undefined): string | undefined =>
  symbol === undefined ? undefined : ungovernedEffectOfSymbol(adapter, certain(() => adapter.canonicalSymbol(symbol)))

/** The TSL-E408 detail: the declaration, the version found and the governed range. */
export const ungovernedDetail = (what: string, found: string): string =>
  `${what} is declared in ${found}, outside the governed Effect range ${EFFECT_RANGE} (EL-COMP-001): only that range is recognised`

/** The Effect export a name node (an identifier, or the name of a property access) refers to, through every import and re-export. The NAME is the one
 * the module of Effect exports: `Effect.catch` is declared `catch_` and exported `as catch`, `Effect.void` likewise (§1: origin plus EXPORT name). A name that the
 * program gives on the way is none: `import { fail as succeed }` and `export { fail as succeed } from "effect/Effect"` are `fail` (T-P6-288). */
export function effectNameAt(adapter: CheckerAdapter, node: Node): EffectName | undefined {
  const target = node.kind === SyntaxKind.PropertyAccessExpression ? (node as unknown as { name: Node }).name : node
  return effectNameBehind(adapter, certain(() => adapter.symbolAt(target)))
}

/** {@link effectNameAt} of a symbol that the program reads. */
export function effectNameBehind(adapter: CheckerAdapter, symbol: SymbolRef | undefined): EffectName | undefined {
  if (symbol === undefined) return undefined
  const canonical = certain(() => adapter.canonicalSymbol(symbol))
  const declared = effectNameOfSymbol(adapter, canonical)
  if (declared === undefined) return undefined
  const last = adapter.symbolId(canonical)
  const seen = new Set<number>()
  // The first alias that stands in the file of the declaration is the module's own `export { catch_ as catch }`.
  for (let at: SymbolRef | undefined = symbol; at !== undefined && adapter.symbolId(at) !== last && !seen.has(adapter.symbolId(at)); at = nextAlias(adapter, at)) {
    seen.add(adapter.symbolId(at))
    if (effectNameOfSymbol(adapter, at)?.module === declared.module) return { module: declared.module, name: adapter.symbolName(at) }
  }
  // The symbol of a module is named by its path in quotes: the module is `Effect`.
  return { module: declared.module, name: declared.name.replace(/^".*\/|"$/g, "") }
}

const nextAlias = (adapter: CheckerAdapter, symbol: SymbolRef): SymbolRef | undefined => certain(() => adapter.aliasedSymbol(symbol))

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
export function identityOfType(adapter: CheckerAdapter, type: CheckerType): string | undefined {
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

// --- schema wiring (EL-COMP-011 §6, T-P6-288) -------------------------------

/** The property that makes an object a schema of Effect; `Schema.isSchema` asks for the same key. */
const SCHEMA_KEY = "~effect/Schema/Schema"

/** The forms whose type can be that of a schema and that {@link isQuiet} can take. A literal or a function is a schema only where a type assertion says so. The checker is
 * asked about no other constant: it is a request for each (`scale-sweep.test.ts` counts them). */
const MAY_GIVE_SCHEMA: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.CallExpression, SyntaxKind.Identifier, SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression, SyntaxKind.ConditionalExpression,
  SyntaxKind.ParenthesizedExpression, SyntaxKind.AsExpression, SyntaxKind.SatisfiesExpression, SyntaxKind.TypeAssertionExpression, SyntaxKind.NonNullExpression,
])

/** Whether a constant with this initializer only carries type definitions: its value is an Effect schema, and making it runs no code but Effect's and what a
 * function of the program that gives one expression says. A constant whose initializer may do more, as throw while the module loads, is no wiring: it is lowered,
 * and so refused with a code. `waits`: the constants of the program that it reads and that are quiet only where they are accepted themselves, as
 * `24 * 60` is: it is wiring if each of them is. `doubt`: why Effect may refuse to make it. `undefined`: it is none. */
export const schemaWiring = (adapter: CheckerAdapter, initializer: Node): { readonly waits: readonly Node[]; readonly doubt?: string | undefined } | undefined => {
  if (!MAY_GIVE_SCHEMA.has(initializer.kind) || !isSchemaAt(adapter, initializer)) return undefined
  const quiet = quietFor(adapter, initializer)
  return typeof quiet === "object" ? { waits: [...quiet.waits], doubt: quiet.doubt } : undefined
}

/** What recognises the names of Effect for the rule about what its functions may throw. */
const NAMES: EffectNames = {
  at: (adapter, node) => effectNameAt(adapter, node),
  called: (adapter, call) => calledName(adapter, call),
  isSchema: (adapter, node) => isSchemaAt(adapter, node),
  givesOther: (adapter, call) => {
    const type = certain(() => adapter.typeAt(call))
    const name = type === undefined ? undefined : effectTypeName(adapter, type)
    return name !== undefined && !isSchemaAt(adapter, call)
  },
}
interface Quiet {
  readonly waits: ReadonlySet<Node>
  readonly doubt?: string | undefined
}
const quietly = new WeakMap<CheckerAdapter, Map<Node, Quiet | "may run code" | "is read">>()

/** What is being read: the initializer, and the functions whose bodies are read from there. `waits`: the constants that have to be accepted. */
interface Within {
  readonly nodes: readonly Node[]
  readonly waits: Set<Node>
  /** The constants of those bodies that have their value. */
  readonly locals: ReadonlySet<Node>
}

/** The initializer of a constant runs no code of the program but such a function, where the constants that `waits` has are accepted. `is read`: the reading of it came
 * back to it. */
function quietFor(adapter: CheckerAdapter, initializer: Node): Quiet | "may run code" | "is read" {
  const known = quietly.get(adapter) ?? new Map<Node, Quiet | "may run code" | "is read">()
  quietly.set(adapter, known)
  const before = known.get(initializer)
  if (before !== undefined) return before
  known.set(initializer, "is read")
  const waits = new Set<Node>()
  const quiet = isQuiet(adapter, initializer, { nodes: [initializer], waits, locals: new Set() }) ? { waits, doubt: doubtAtLoad(adapter, NAMES, initializer) } : "may run code"
  known.set(initializer, quiet)
  return quiet
}

/** Whether the value of `node` is an Effect schema: its type and the property {@link SCHEMA_KEY} are both declared in Effect's `Schema` module. No name of the
 * program is read, so an import under another name, a file of the project that hands the module on, a chain of calls and a constant that holds a schema are
 * all one case, and an object of the program named `Schema` is none. Nor is a function of that module (`Schema.is(S)`), a decoded value, or an object
 * that only holds the members of a schema among its own. */
function isSchemaAt(adapter: CheckerAdapter, node: Node): boolean {
  const at = certain(() => adapter.typeAt(node))
  // `S extends Schema.Top`: what is known of `S` is its constraint.
  const type = at === undefined ? undefined : (certain(() => adapter.baseConstraint(at)) ?? at)
  if (type === undefined) return false
  const isOfSchema = (symbol: SymbolRef | undefined): boolean => effectNameOfSymbol(adapter, symbol)?.module === "schema"
  // `Schema.toTaggedUnion` declares its schema as an intersection with what it adds. A function of the program that carries a schema is one too, with a part of its own.
  const isNamed = (part: CheckerType): boolean => isOfSchema(certain(() => adapter.typeSymbol(part)))
  const parts = certain(() => adapter.intersectionParts(type))
  const own = parts.filter(isNamed).flatMap((part) => certain(() => adapter.properties(part)).map((member) => adapter.symbolName(member)))
  // `Schema.Top & { readonly Type: { … } }` adds nothing: it says more of a member that a schema has.
  const addsNothing = (part: CheckerType): boolean => certain(() => adapter.callSignatures(part)).length === 0 && certain(() => adapter.properties(part)).every((member) => own.includes(adapter.symbolName(member)))
  return own.length > 0 && parts.every((part) => isNamed(part) || addsNothing(part)) && isOfSchema(certain(() => adapter.propertyNamed(type, SCHEMA_KEY)))
}

/** The expressions that do nothing but combine the values of their parts. Every other kind may run code of the program. */
const COMBINES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.ObjectLiteralExpression, SyntaxKind.PropertyAssignment, SyntaxKind.ShorthandPropertyAssignment, SyntaxKind.ComputedPropertyName, SyntaxKind.ArrayLiteralExpression,
  SyntaxKind.SpreadElement, SyntaxKind.SpreadAssignment, SyntaxKind.ConditionalExpression, SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression,
  SyntaxKind.Identifier, SyntaxKind.PrivateIdentifier, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral,
  SyntaxKind.RegularExpressionLiteral, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword, SyntaxKind.QuestionToken, SyntaxKind.ColonToken, SyntaxKind.QuestionDotToken,
])

/** The functions of Effect's `Schema` modules that run a function they are given at once. The others keep it for the decoding (`suspend`, `makeFilter`). */
const RUNS_ITS_ARGUMENT: ReadonlySet<string> = new Set(["mapFields", "mapElements", "mapMembers"])

/** Whether a call in the initializer of schema wiring only keeps what it is given: a function among it runs when somebody decodes, not while the module loads. */
export const keepsItsArguments = (adapter: CheckerAdapter, call: Node): boolean => {
  const name = calledName(adapter, call)
  return name !== undefined && !RUNS_ITS_ARGUMENT.has(name.name) && (ruleOf(name) !== undefined || KEEPING_RULES.get(name.module)?.has(name.name) === true)
}

/** The functions of Effect that only arrange the values they are given: each runs no more than a function that stands among its arguments, which is read, and
 * hands out no part of a value. `Struct.get` is none: it may hand out the `make` of a schema, which runs its checks. Nor is `Function.apply`, which runs a value. */
export const ARRANGES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["array", new Set(["append", "appendAll", "make", "map", "of", "prepend", "prependAll", "range", "reverse"])],
  ["function", new Set(["constant", "flow", "identity", "pipe"])],
  ["option", new Set(["isNone", "isSome", "map", "none", "some"])],
  ["pipeable", new Set(["pipe"])],
  ["record", new Set(["keys", "map", "values"])],
  ["string", new Set(["camelToSnake", "capitalize", "concat", "snakeToCamel", "toLowerCase", "toUpperCase", "trim", "uncapitalize"])],
  ["struct", new Set(["assign", "evolve", "evolveEntries", "evolveKeys", "keys", "map", "mapOmit", "mapPick", "omit", "pick", "renameKeys"])],
  ["tuple", new Set(["appendElement", "appendElements", "evolve", "make", "map", "mapOmit", "mapPick", "omit", "pick", "renameIndices"])],
])
/** Those of them that run the functions inside an object or a list. It has to be written at its place: `Struct.pick(S, ["make"])` holds functions of a schema. */
const RUNS_WHAT_IT_HOLDS: ReadonlySet<string> = new Set(["evolve", "evolveEntries", "evolveKeys"])
/** Those that copy members. Their keys have to be a list that is known (`chosen`): Effect calls a method of it. */
const COPIES_MEMBERS: ReadonlySet<string> = new Set(["struct/omit", "struct/pick"])
const LITERALS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ObjectLiteralExpression, SyntaxKind.ArrayLiteralExpression])
const arranges = ({ module, name }: EffectName): boolean => ARRANGES.get(module)?.has(name) === true

/** Evaluating `node` runs no code of the program but that of `isQuietFunction`. `within`: the initializer, and the functions whose bodies are being read from there. */
function isQuiet(adapter: CheckerAdapter, node: Node, within: Within): boolean {
  const at = strip(node)
  // A function that is only made runs nothing. A getter, and a method under a computed name as an iterator has, may run where what holds it is read.
  if (isFunctionLike(at)) return at.kind !== SyntaxKind.GetAccessor && at.kind !== SyntaxKind.SetAccessor && (n(at)["name"] as Node | undefined)?.kind !== SyntaxKind.ComputedPropertyName
  if (at.kind === SyntaxKind.CallExpression) return isQuietCall(adapter, at, within)
  if (at.kind === SyntaxKind.PrefixUnaryExpression) {
    const { operator, operand } = n(at) as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
    return operator !== SyntaxKind.PlusPlusToken && operator !== SyntaxKind.MinusMinusToken && (operand.kind === SyntaxKind.NumericLiteral || operand.kind === SyntaxKind.BigIntLiteral)
  }
  if (at.kind === SyntaxKind.BinaryExpression) return isWrittenOut(at)
  if (!COMBINES.has(at.kind)) return false
  if (at.kind === SyntaxKind.Identifier && !isNameQuiet(adapter, at, within)) return false
  return !runsAMember(adapter, at) && !isReadEarly(adapter, at, within) && children(at).every((child) => isQuiet(adapter, child, within))
}

/** `60 * 60` or `"a" + "b"` of literals: no operand is an object, whose `valueOf` would run, or a `bigint`, whose division may throw. */
function isWrittenOut(node: Node): boolean {
  const at = strip(node)
  if (at.kind !== SyntaxKind.BinaryExpression) return at.kind === SyntaxKind.NumericLiteral || at.kind === SyntaxKind.StringLiteral || at.kind === SyntaxKind.NoSubstitutionTemplateLiteral
  const { left, operatorToken, right } = n(at) as unknown as { readonly left: Node; readonly operatorToken: Node; readonly right: Node }
  return COMPUTES.has(operatorToken.kind) && isWrittenOut(left) && isWrittenOut(right)
}
const COMPUTES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.SlashToken])

const HOLDS_NOTHING_HIDDEN: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Parameter, SyntaxKind.FunctionDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.EnumMember, SyntaxKind.ModuleDeclaration, SyntaxKind.SourceFile,
  // The name of a member: what holds it is asked by itself.
  SyntaxKind.PropertyAssignment, SyntaxKind.ShorthandPropertyAssignment, SyntaxKind.PropertySignature, SyntaxKind.PropertyDeclaration, SyntaxKind.MethodSignature, SyntaxKind.MethodDeclaration,
])

/** What a name holds is known to be quiet: a getter or an iterator in it, which its type does not show, would run where it is read. A constant of the program is
 * asked for its initializer. One of a module that is not quiet by that is so where its own row accepts it: what is extracted hides nothing. */
function isNameQuiet(adapter: CheckerAdapter, name: Node, { nodes, waits, locals }: Within): boolean {
  const isValueOfShorthand = name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment
  const symbol = certain(() => (isValueOfShorthand ? adapter.shorthandValueSymbol(name.parent!) : adapter.symbolAt(name)))
  if (symbol === undefined) return false
  if (effectNameBehind(adapter, symbol) !== undefined) return true
  const target = certain(() => adapter.canonicalSymbol(symbol))
  const declaration = certain(() => adapter.primaryDeclaration(target))
  // `undefined` is declared nowhere.
  if (declaration === undefined) return adapter.symbolName(symbol) === "undefined"
  if (HOLDS_NOTHING_HIDDEN.has(declaration.kind)) return true
  // What a body holds was read with the body, where it stands.
  if (locals.has(declaration)) return true
  if (nodes.slice(1).some((body) => isWithin(declaration, body))) return false
  if (declaration.kind === SyntaxKind.ClassDeclaration) return !(n(declaration)["members"] as readonly Node[]).some((member) => hasModifier(member, SyntaxKind.StaticKeyword))
  const initializer = constantInitializer(declaration)
  if (initializer !== undefined) {
    const quiet = quietFor(adapter, initializer)
    if (typeof quiet === "string" || quiet.doubt !== undefined) return quiet !== "is read" && isOfModule(declaration) && waits.add(declaration) === waits
    for (const each of quiet.waits) waits.add(each)
    return true
  }
  return declaration.kind === SyntaxKind.VariableDeclaration && adapter.isLibraryType(target)
}

/** A name in the body of a function that the initializer calls, whose constant or class stands below the initializer: reading it throws. TypeScript says so only of
 * a name in the initializer itself. */
function isReadEarly(adapter: CheckerAdapter, name: Node, { nodes: [initializer, ...bodies], locals }: Within): boolean {
  if (bodies.length === 0 || name.kind !== SyntaxKind.Identifier) return false
  const symbol = certain(() => adapter.symbolAt(name))
  const declarations = symbol === undefined ? [] : certain(() => adapter.declarationsOf(symbol))
  return declarations.some((d) => !locals.has(d) && (d.kind === SyntaxKind.VariableDeclaration || d.kind === SyntaxKind.ClassDeclaration) && startsAbove(initializer!, d))
}

/** A getter that `x.y` or `{ ...x }` reads, and the iterator of `[...x]`, are code. */
function runsAMember(adapter: CheckerAdapter, node: Node): boolean {
  const isGetter = (symbol: SymbolRef | undefined): boolean => symbol === undefined || adapter.symbolFacts(symbol).has("getAccessor")
  const typeOf = (part: Node): CheckerType | undefined => certain(() => adapter.typeAt(part))
  switch (node.kind) {
    case SyntaxKind.PropertyAccessExpression:
      return isGetter(certain(() => adapter.symbolAt(n(node)["name"] as Node)))
    case SyntaxKind.ElementAccessExpression:
      // By a key that is not written out it reads any member: the object itself is read where it is made, and holds no getter.
      return stringLiteral(adapter, n(node)["argumentExpression"] as Node) !== undefined && isGetter(keyedMember(adapter, node))
    case SyntaxKind.SpreadAssignment: {
      const type = typeOf(n(node)["expression"] as Node)
      return type === undefined || certain(() => adapter.properties(type)).some(isGetter)
    }
    case SyntaxKind.SpreadElement: {
      const type = typeOf(n(node)["expression"] as Node)
      return type === undefined || !["array", "tuple"].some((fact) => adapter.typeFacts(type).has(fact as "array"))
    }
    default:
      return false
  }
}

/** The member that `x["y"]` reads, when the key is written out. */
function keyedMember(adapter: CheckerAdapter, access: Node): SymbolRef | undefined {
  const { expression, argumentExpression: key } = n(access) as unknown as { readonly expression: Node; readonly argumentExpression: Node }
  const name = stringLiteral(adapter, key)
  const type = name === undefined ? undefined : certain(() => adapter.typeAt(expression))
  return type === undefined ? undefined : certain(() => adapter.propertyNamed(type, name!))
}

/** What a call of Effect's `Schema` modules may give, next to a schema, without having run a function that it keeps: a check, and a transformation for the decoding.
 * `S.is(X)(v)` runs the checks of `X` at once, and `S.toRepresentation(X)` what `X` suspends; what they give is none of these. */
const KEPT_RESULTS: ReadonlySet<string> = new Set(["schemaast/Filter", "schemaast/FilterGroup", "schematransformation/Transformation", "schematransformation/Middleware", "schemagetter/Getter"])

/** Whether a call gives a schema, what a schema keeps, or a function that gives one of these: no check of a schema has run for it, nor runs where it is called. The
 * declaration of the function says it, not this use: `S.decodeUnknownSync(X)(v)` may give a schema too, after the checks of `X`. */
function isQuietResult(adapter: CheckerAdapter, call: Node): boolean {
  const called = certain(() => adapter.resolvedSignature(call))
  const given = called === undefined ? undefined : certain(() => adapter.signatureShape(adapter.declaredSignature(called) ?? called).returnType)
  return isKept(adapter, given) || givesKept(adapter, given)
}

/** A schema, or what one keeps. Of `check(…)`, which gives `S["Rebuild"]`, the property is asked of the constraint, so no name of a type is. */
function isKept(adapter: CheckerAdapter, type: CheckerType | undefined): boolean {
  if (type === undefined) return false
  const name = effectTypeName(adapter, type)
  return (name !== undefined && KEPT_RESULTS.has(`${name.module}/${name.name}`)) || effectNameOfSymbol(adapter, certain(() => adapter.propertyNamed(type, SCHEMA_KEY)))?.module === "schema"
}

/** A function whose every call gives a schema, or what a schema keeps: `S.brand("x")`, not `S.is(X)`. */
function givesKept(adapter: CheckerAdapter, type: CheckerType | undefined): boolean {
  const signatures = type === undefined ? [] : certain(() => adapter.callSignatures(type))
  return signatures.length > 0 && signatures.every((signature) => isKept(adapter, certain(() => adapter.signatureShape(adapter.declaredSignature(signature) ?? signature).returnType)))
}

/** `isArranged`: what the call gives goes to a function that only arranges, or to none of Effect. Any other may run the checks of a schema it is given. */
function isQuietCall(adapter: CheckerAdapter, call: Node, within: Within, isArranged = true): boolean {
  const { expression, arguments: given } = n(call) as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
  const callee = strip(expression)
  const name = calledName(adapter, call)
  if (name === undefined) return given.every((argument) => isQuiet(adapter, argument, within)) && isQuietFunction(adapter, callee, within)
  const isOfSchema = name.module.startsWith("schema") || ruleOf(name) !== undefined
  if (ARRANGES.has(name.module) && !arranges(name)) return false
  const isGivenArranged = isArranged && arranges(name)
  // The functions are the last argument, alone or after what they are for.
  if (arranges(name) && RUNS_WHAT_IT_HOLDS.has(name.name) && callee.kind !== SyntaxKind.CallExpression && !given.slice(-1).some((last) => LITERALS.has(strip(last).kind))) return false
  if (isOfSchema ? !isArranged || !isQuietResult(adapter, call) : !isQuietReceiver(adapter, callee, within, isGivenArranged)) return false
  // The callee holds the calls before this one: `Schema.Struct(…).pipe(…)`.
  const isCalleeQuiet = callee.kind === SyntaxKind.CallExpression ? isQuietCall(adapter, callee, within, isArranged) : isQuiet(adapter, callee, within)
  // `Struct.omit(x, ["a"])` reads what `{ ...x }` reads, and hands nothing of it to a function.
  const isOnlyCopied = (argument: Node): boolean => COPIES_MEMBERS.has(`${name.module}/${name.name}`) && isQuiet(adapter, argument, within)
  const isQuietGiven = (argument: Node): boolean => {
    if (!isOfSchema) return isOnlyCopied(argument) || isQuietToRun(adapter, argument, within, isGivenArranged)
    return RUNS_ITS_ARGUMENT.has(name.name) ? isQuietFunction(adapter, strip(argument), within) || isQuietToRun(adapter, argument, within, true) : isQuiet(adapter, argument, within)
  }
  return isCalleeQuiet && given.every(isQuietGiven)
}

/** What stands before the name of a function that is called: the namespace of a module, or a value that the function may run, as the effect in `program.pipe(Effect.runSync)`. */
function isQuietReceiver(adapter: CheckerAdapter, callee: Node, within: Within, isArranged: boolean): boolean {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression && callee.kind !== SyntaxKind.ElementAccessExpression) return true
  return isQuietToRun(adapter, n(callee)["expression"] as Node, within, isArranged)
}

/** The function of Effect that a call calls; of `Schema.declareConstructor<T>()(…)`, which calls what a function of Effect gave, that function. */
export function calledName(adapter: CheckerAdapter, call: Node): EffectName | undefined {
  const callee = strip(n(call)["expression"] as Node)
  if (callee.kind === SyntaxKind.CallExpression) return calledName(adapter, callee)
  return callee.kind === SyntaxKind.ElementAccessExpression ? effectNameBehind(adapter, keyedMember(adapter, callee)) : effectNameAt(adapter, callee)
}

/** What is handed to a function that may run it: what a call of Effect gives, a function of Effect, a function that gives one of these, or a literal that holds
 * nothing else. What the program holds under a name may be an effect, a check or an iterator of its own, so it is none; a schema is one where the function only arranges. */
function isQuietToRun(adapter: CheckerAdapter, argument: Node, within: Within, isArranged: boolean): boolean {
  const at = strip(argument)
  const isPartQuiet = (part: Node): boolean => isQuietToRun(adapter, part, within, isArranged)
  switch (at.kind) {
    case SyntaxKind.CallExpression:
      return calledName(adapter, at) !== undefined && isQuietCall(adapter, at, within, isArranged)
    case SyntaxKind.PropertyAssignment:
      return isPartQuiet(n(at)["initializer"] as Node)
    case SyntaxKind.ObjectLiteralExpression:
      return (n(at)["properties"] as readonly Node[]).every(isPartQuiet)
    case SyntaxKind.ArrayLiteralExpression:
      return children(at).every(isPartQuiet)
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NumericLiteral:
      return true
    case SyntaxKind.Identifier:
    case SyntaxKind.PropertyAccessExpression:
      if (isArranged && isSchemaAt(adapter, at)) return isQuiet(adapter, at, within)
      return isQuietByName(adapter, at) ?? isQuietFunction(adapter, at, within, isArranged)
    default:
      return isQuietFunction(adapter, at, within, isArranged)
  }
}

/** A name of Effect: a module or another value that is no function, a function of a module that only arranges, or one that counts by what it gives. `undefined`: the
 * name is not one of Effect's. */
function isQuietByName(adapter: CheckerAdapter, name: Node): boolean | undefined {
  const found = effectNameAt(adapter, name)
  if (found === undefined) return undefined
  const type = certain(() => adapter.typeAt(name))
  return (arranges(found) && !RUNS_WHAT_IT_HOLDS.has(found.name)) || (type !== undefined && (certain(() => adapter.callSignatures(type)).length === 0 || givesKept(adapter, type)))
}

/** A function of the program, at its place or by its name, that only gives one quiet expression. `isArranged` is given where a function of Effect calls it, and may
 * then run what it gives. */
function isQuietFunction(adapter: CheckerAdapter, callee: Node, within: Within, isArranged?: boolean): boolean {
  const declared = isFunctionLike(callee) ? callee : declaredFunction(adapter, callee)
  if (declared === undefined || within.nodes.includes(declared)) return false
  const { parameters, body } = n(declared) as unknown as { readonly parameters?: readonly Node[]; readonly body?: Node }
  const isPlain = !isLater(declared) && parameters?.every((parameter) => n(parameter)["initializer"] === undefined && (n(parameter)["name"] as Node).kind === SyntaxKind.Identifier) === true
  const read = givenBy(body)
  if (!isPlain || read === undefined) return false
  const inside = { ...within, nodes: [...within.nodes, declared], locals: new Set(within.locals) }
  for (const constant of read.constants) {
    if (!isQuiet(adapter, constantInitializer(constant)!, inside)) return false
    // Above its own line it has no value yet.
    inside.locals.add(constant)
  }
  const given = read.gives
  return isArranged === undefined ? isQuiet(adapter, given, inside) : isQuietToRun(adapter, given, inside, isArranged)
}

/** The one function that a name of the program stands for: `function f`, or `const f = (…) => …`. */
function declaredFunction(adapter: CheckerAdapter, name: Node): Node | undefined {
  if (name.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => adapter.symbolAt(name))
  const declaration = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(certain(() => adapter.canonicalSymbol(symbol))))
  if (declaration === undefined) return undefined
  if (declaration.kind === SyntaxKind.FunctionDeclaration) return declaration
  const initializer = declaration.kind === SyntaxKind.VariableDeclaration && bindingKind(declaration.parent) === "const" ? (n(declaration)["initializer"] as Node | undefined) : undefined
  return initializer !== undefined && isFunctionLike(strip(initializer)) ? strip(initializer) : undefined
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

const dataClasses = new WeakMap<Node, DataClass | null>()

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
export const dataClassRecords = new WeakMap<CheckerAdapter, Map<string, DataClass>>()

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
export function mapChannel(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
  return isNever(ctx.adapter, type) ? NEVER : mapType(ctx, type, at, depth + 1)
}

const sanitize = (key: string): string => key.replace(/[^A-Za-z0-9]+/g, "_")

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
export function mapRequirements(ctx: TypeMapContext, type: CheckerType, at: Node, depth: number): TsirType | Diagnostic {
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

/** Per checker session, the adapter-relevant facts of a type handle by id: the
 * type mapper consults the adapter on every type, so the symbol round trips
 * happen once per type. */
const typeFacts = new WeakMap<CheckerAdapter, Map<number, TypeFacts>>()

interface TypeFacts {
  readonly name: (EffectName & { readonly alias: boolean }) | undefined
  readonly identity: string | undefined
  /** The declared name and the found version when the type names a declaration of an un-governed `effect` package
   * (T-P5-15): its alias symbol's, else its own symbol's, like {@link effectTypeName}. */
  readonly ungoverned: { readonly name: string; readonly found: string } | undefined
}

export function factsOf(adapter: CheckerAdapter, type: CheckerType): TypeFacts {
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

/** The types whose content the model knows from their type arguments, by module: what {@link mapEffectType} gives a `lib` type. */
const MODELLED: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ["effect", ["Effect"]],
  ["layer", ["Layer"]],
  ...EFFECT_UNIONS.map(({ module, members }) => [module, members] as const),
])

/** A module of the governed `effect` package declares at `path`. */
export const isOfEffect = (adapter: CheckerAdapter, path: string): boolean => governedModuleAt(adapter, path) !== undefined

/** `name`, declared at `path`, is a type of Effect that the model knows. Any other type of that package is known as little as one of any package
 * (T-P6-803). */
export const isModelledType = (adapter: CheckerAdapter, path: string, name: string): boolean => MODELLED.get(governedModuleAt(adapter, path) ?? "")?.includes(name) === true

/** The one member that Effect declares in its `Brand`. No value has it. */
const BRAND_KEY = "~effect/Brand"

/** The property marks a brand of Effect. The key decides and the name `Brand` does not: a copy of the package can declare more members there, and
 * those say something of a value (T-P6-807). */
export const isBrandMark = (adapter: CheckerAdapter, property: SymbolRef): boolean =>
  adapter.symbolName(property) === BRAND_KEY && adapter.declarationPaths(property).some((path) => isOfEffect(adapter, path))

/** The type of a function that gives a value its brand. Its members beside the call are functions too, and no row reads one (T-P6-827). */
export const isBrandConstructor = (adapter: CheckerAdapter, type: CheckerType): boolean => {
  const { name } = factsOf(adapter, type)
  return name?.module === "brand" && name.name === "Constructor"
}

/** The refusal of an intersection with a type of a release of Effect that is out of range, or with one that has its members from there. */
export function refuseUngovernedMember(ctx: TypeMapContext, members: readonly CheckerType[], at: Node): Diagnostic | undefined {
  for (const member of members) {
    if (!ctx.adapter.typeFacts(member).has("object")) continue
    const type = factsOf(ctx.adapter, member).ungoverned
    if (type !== undefined) return typeRefusal(ctx, "TSL-E408", at, ungovernedDetail(`the type ${type.name}`, type.found))
    for (const property of certain(() => ctx.adapter.properties(member))) {
      const found = ungovernedEffectOfSymbol(ctx.adapter, property)
      if (found !== undefined) return typeRefusal(ctx, "TSL-E408", at, ungovernedDetail(memberPhrase(ctx.adapter, property), found))
    }
  }
  return undefined
}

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

export const isNeverType = (type: TsirType): boolean => type.k === "lib" && type.model === NEVER_TYPE_MODEL

/** The `[A, E, R]` channels of an Effect-typed TSIR type. */
export function effectChannels(type: TsirType): readonly [TsirType, TsirType, TsirType] | undefined {
  if (type.k !== "lib" || type.model !== EFFECT_TYPE || type.args.length !== 3) return undefined
  return [type.args[0]!, type.args[1]!, type.args[2]!]
}

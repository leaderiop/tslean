/**
 * The checker adapter (ADR-EL-003, D-09): the sole boundary around TypeScript
 * 7's unstable JavaScript API. Every `typescript/*` import, every native-handle
 * member read, every flag-enum decode and every `try … catch` around a native
 * checker call in the front end lives in this file. Callers receive
 * project-owned values (`TypeRef`, `SymbolRef`, `SignatureRef` and decoded
 * facts), never raw API shapes.
 *
 * Invariants:
 *  - no query throws on a native checker panic: the panic becomes `undefined`,
 *    or `[]`/`false`/`""` where the type says so;
 *  - batch queries (`typesAt`, `symbolsAt`) preserve order and are true batch
 *    calls (one round trip), not loops of single calls;
 *  - refs are valid only inside `withProject`; maps keyed by a handle use
 *    `typeId`/`symbolId`, never object identity;
 *  - there is no pass-through for a raw handle: `TypeRef`, `SymbolRef` and
 *    `SignatureRef` are closed brands (only this module looks inside), and the
 *    raw `Checker`/`Type`/`Symbol`/`Signature` types and the flag enums are not
 *    exported, so a direct checker call outside this file does not compile.
 *
 * Final rule list (enforced by `scripts/check-front-hygiene.mjs`, no exemption
 * left; this file and `tsapi/` (exactly these, not `tsapi2.ts` or `tsapi-extra.ts`)
 * are the one place the first nine may appear; the script's rule tables are
 * exported and the self-test requires a planted case for every one):
 *   ts-import     (every non-test source under packages/**, not only front/src) the `typescript` package named in ANY syntax: `from`, `import(`, `typeof import(`, `require(`, `import x = require(`, bare `import`, `export … from`, `/// <reference>`
 *   dynamic-import a dynamic `import(`/`require(` whose specifier is assembled from a literal
 *   dynamic-code  `createRequire`, `new Function`, `Function(`, `process.binding`, `import.meta.resolve`, `require.resolve`: a loader or code-by-string without the word `import`; `import(<non-literal>)` is `dynamic-import` too
 *   ts-import also matches the quoted package name anywhere (`"typescript"`, `"@typescript/…"`)
 *   checker       a `.checker` member, `checker.<member>`, `["checker"]`, or a destructure of `checker`
 *   api-view      `as any`, `(<any>x)`, `as unknown as { <native member> }`, `as unknown as Record<…>` / `{ [k: string]: … }`
 *   flag-enum     a `TypeFlags.` / `SymbolFlags.` / ... enum read
 *   flag-mask     a numeric flag mask or shift
 *   bridge        a call of a raw-checker bridge (the bridge is deleted; it cannot return)
 *   augmentation  `declare module "…tsapi…|…typescript…"`, `declare global {`, `declare namespace ts`
 *   brand-closed  (this file only) `TypeRef`/`SymbolRef`/`SignatureRef` stay the closed brand `{ readonly [<own unique symbol>]: "<Name>" }`
 *   test-seam     `probeNativeReads` or `startCheckersWith` anywhere in a non-test source of `packages/**`
 *                 except this file (the T-CHK-04 injection seam is for tests only)
 *   computed-seam a computed key built by `+`, a template or `join`, `Reflect.get` and the descriptor readers (`packages/front/**`)
 *   tsapi-namespace a `* as` import, `export *`, `import x = require` or `import()` of this module: only named imports exist, so every use of the seam is visible by name
 *
 * The raw `API` (and so its snapshot, project and checker) is not exported: `withApi`
 * hands out an `ApiSession` whose one method opens a project as `{ program, adapter, rootFiles }`.
 *
 * Query inventory (query: the call sites it serves, T-CHK-01 Instruction 1):
 *   symbolAt / symbolsAt          origin.ts symbolFor/esOrigin/isEsGlobalAt, lower/context.ts localOf/bindLocal/moduleDeclId,
 *                                 lower/module.ts type-parameter binding, lower/module-init.ts reference resolution
 *   shorthandValueSymbol          lower/context.ts localOf/moduleDeclId, lower/module-init.ts
 *   canonicalSymbol               origin.ts (was `unalias`), lower/context.ts moduleDeclId, adapters/effect.ts, lower/module-init.ts
 *   symbolName / symbolId         origin.ts, lower/context.ts, lower/module.ts, adapters/effect.ts
 *   symbolFacts                   origin.ts (alias), lower/module-init.ts (alias, valueModule)
 *   declarationsOf / primaryDeclaration  lower/context.ts moduleDeclId, lower/module-init.ts
 *   declarationPaths              origin.ts isEsDeclaration/resolveOrigin (path of a declaration, no node resolution)
 *   isLibraryType                 types/naming.ts (the containers an alias names, T-P6-206)
 *   propertyNamed / memberDeclarations / baseTypes  lower/expr.ts memberSources (T-P6-206): what declares the member a read finds
 *   parentSymbol                  origin.ts esOrigin (the owner of a library member)
 *   typeAt / typesAt              lower/stmt.ts, lower/gen.ts, lower/module.ts typeAt/returnTypeAt, trust.ts, lower/module-init.ts
 *   typeSymbol / aliasSymbol / stringLiteralText / literalTypeIds / intersectionParts   the type mapper (types.ts, T-CHK-03): a type's own and alias symbols,
 *                                 the lossy checker text of a string literal and the ids of its fresh/regular twins (exact string recovery)
 *   conditionalCheckType          the type mapper (types.ts, T-P6-15): the check type a TSL-E105 refusal names
 *   substitutionBase              the type mapper (types/map-type.ts), mono.ts and types/substitution.ts (T-P6-65): the type a substitution type stands for
 *   typeOfSymbol / contextualType / nonNullable / typeText / aliasDeclaration / isAssignable / properties /
 *   unionParts / typeArguments / tupleElements / indexInfos / libraryTypeName / literalValue / typeFacts / typeId / admitsUndefined
 *                                 the type mapper (types.ts, T-CHK-03), lower/expr.ts (T-CHK-04), adapters/effect.ts and mono.ts (T-CHK-05)
 *   callSignatures / constructSignatures  lower/context.ts ownSignature, lower/module.ts overloadGap, lower/module-init.ts (computed keys), types.ts function types
 *   signatureOfDeclaration        lower/context.ts ownSignature (T-P6-93): the signature a function writes, an overload implementation's included
 *   signaturePath                 lower/expr/member-sources.ts (T-P6-544): who writes the overload that a call of a library function takes; lower/module-init.ts (T-P6-560): whether a call gives what the library declares
 *   resolvedSignature             lower/module.ts external declarations and generic instances' conditionals (T-P6-15), lower/call-flows.ts
 *   signatureShape / parameterType  lower/module.ts external declarations, mono.ts, types.ts
 *   signaturePath                 lower/module-init.ts (T-P6-560): whether a call gives what the library declares
 *   predicateOf / primitiveType   type-predicates.ts (T-P6-592): what a function claims of its argument, and whether a value of an object type can be a text
 *   primitiveType / literalsAsKinds  lower/built-in-source.ts (T-P6-653): what holds a number that the checker cannot write
 *   declaredSignature / baseConstraint / declaresConstraint  lower/call-flows.ts (T-FLOW-22): the opaque-site relation reads a type-parameter parameter through its constraint
 *                                 (`declaredSignature`, `signatureShape`, `parameterType` also: lower/module.ts, a generic instance's conditionals, T-P6-15)
 *   typeArgumentsOf / mentionsTypeParameter  lower/call-flows.ts (T-FLOW-29): the opaque-site relation reads a parameter that mentions a constrained type parameter through a substitution
 *   nodeText / parentOf / sourceFileOf  lower/context.ts, lower/module-init.ts
 *   typeParameterDefault          mono.ts (T-CHK-14): a type parameter's declared default (the AST names it `defaultType`)
 *   bindingKind                   lower/stmt.ts (`let`/`const`), lower/module.ts and lower/module-init.ts (module bindings)
 */
import { createRequire } from "node:module"

import {
  API,
  ElementFlags,
  ObjectFlags,
  SignatureKind,
  TypePredicateKind,
  SymbolFlags,
  TypeFlags,
} from "typescript/unstable/sync"
import type {
  Checker as TsChecker,
  CompilerOptions,
  Program,
  Project,
  Signature,
  Symbol as TsSymbol,
  Type,
  TypeParameter,
} from "typescript/unstable/sync"
import type { FileSystem } from "typescript/unstable/fs"
import { NodeFlags, SyntaxKind, isStringLiteral } from "typescript/unstable/ast"
import type { CallExpression, Expression, Identifier, ImportAttribute, Node, SourceFile, TupleTypeNode, TypeParameterDeclaration, VariableDeclarationList } from "typescript/unstable/ast"

export { DiagnosticCategory } from "typescript/unstable/sync"
export type {
  CompilerOptions,
  Diagnostic as TypeScriptDiagnostic,
  Program,
} from "typescript/unstable/sync"
export { SyntaxKind, isTypeNode } from "typescript/unstable/ast"
export type {
  ClassDeclaration,
  EnumDeclaration,
  InterfaceDeclaration,
  IntersectionTypeNode,
  Node,
  PropertySignatureDeclaration,
  SourceFile,
  TupleTypeNode,
  TypeAliasDeclaration,
  TypeLiteralNode,
  TypeNode,
  UnionTypeNode,
  VariableDeclaration,
  VariableDeclarationList,
  VariableStatement,
} from "typescript/unstable/ast"
export { createScanner, getLeadingCommentRanges, skipTrivia } from "typescript/unstable/ast/scanner"

declare const typeBrand: unique symbol
declare const symbolBrand: unique symbol
declare const signatureBrand: unique symbol

/** Closed opaque brands: a handle is never readable outside this module, which converts with the private `wrap*`/`unwrap*` casts. */
export type TypeRef = { readonly [typeBrand]: "TypeRef" }
export type SymbolRef = { readonly [symbolBrand]: "SymbolRef" }
export type SignatureRef = { readonly [signatureBrand]: "SignatureRef" }

// The conversions are identity casts: a ref IS the native handle, so identity (and maps keyed by it) is unchanged.
const unwrapType = (type: TypeRef): Type => type as unknown as Type
const unwrapSymbol = (symbol: SymbolRef): TsSymbol => symbol as unknown as TsSymbol
const unwrapSignature = (signature: SignatureRef): Signature => signature as unknown as Signature
function wrapType(type: Type): TypeRef
function wrapType(type: Type | undefined): TypeRef | undefined
function wrapType(type: Type | undefined): TypeRef | undefined {
  return type as unknown as TypeRef | undefined
}
function wrapSymbol(symbol: TsSymbol): SymbolRef
function wrapSymbol(symbol: TsSymbol | undefined): SymbolRef | undefined
function wrapSymbol(symbol: TsSymbol | undefined): SymbolRef | undefined {
  return symbol as unknown as SymbolRef | undefined
}
function wrapSignature(signature: Signature | undefined): SignatureRef | undefined {
  return signature as unknown as SignatureRef | undefined
}
const wrapTypes = (types: readonly Type[]): readonly TypeRef[] => types as unknown as readonly TypeRef[]
const wrapSymbols = (symbols: readonly TsSymbol[]): readonly SymbolRef[] => symbols as unknown as readonly SymbolRef[]
const wrapSignatures = (signatures: readonly Signature[]): readonly SignatureRef[] => signatures as unknown as readonly SignatureRef[]

/** A tuple element's kind, decoded from `ElementFlags` (the enum, never bits). */
export type TupleElementKind = "required" | "optional" | "rest" | "variadic"
export interface SignatureShape {
  readonly parameters: readonly SymbolRef[]
  /** The signature's own type parameters (`<T>` of `f<T>(x: T)`), not those of an enclosing class or interface. */
  readonly typeParameters: readonly TypeRef[]
  readonly rest: boolean
  readonly returnType: TypeRef | undefined
  /** The parameter `this`, which `parameters` leaves out. */
  readonly thisParameter: SymbolRef | undefined
}
export interface IndexInfo {
  /** `"number"` for a numeric key; `"string"` for every other key (`string`, but also `symbol`, a template literal
   * or a string mapping): read `keyType` before treating a `"string"` key as plain `string` (T-P2-25). */
  readonly key: "string" | "number"
  /** The declared key type of the signature (`string`, `number`, `symbol`, `` `a${string}` ``, `Uppercase<string>`). */
  readonly keyType: TypeRef
  readonly value: TypeRef
}
export type TypeFact =
  | "object" | "union" | "intersection" | "number" | "string" | "boolean" | "bigint" | "literal"
  | "undefined" | "null" | "void" | "any" | "unknown" | "never" | "typeParameter" | "reference"
  | "tuple" | "array" | "mapped" | "enum" | "esSymbol" | "error"
  // unresolved forms the checker leaves in a type
  | "templateLiteral" | "stringMapping" | "indexedAccess" | "conditional" | "substitution"
  // the checker's `*Like` families (a type, its literals and enum forms): `number` is the `Number` flag exactly, `numberLike` is `NumberLike`
  | "stringLike" | "numberLike" | "bigintLike" | "booleanLike" | "enumLike" | "esSymbolLike"
export type TypeFacts = ReadonlySet<TypeFact>
export type SymbolFact =
  | "alias" | "function" | "method" | "property" | "variable" | "class" | "interface" | "typeAlias"
  | "enum" | "constEnum" | "enumMember" | "module" | "valueModule" | "getAccessor" | "setAccessor" | "optional"
export type SymbolFacts = ReadonlySet<SymbolFact>
/** The binding keyword of a variable declaration list, decoded from AST `NodeFlags`. */
export type BindingKind = "var" | "let" | "const" | "using" | "awaitUsing"

/** One declaration of a member. */
export interface MemberDeclaration {
  /** Equal for two members only when one declaration made both: a member inherited, or copied by a mapped type. */
  readonly key: string
  readonly path: string
  /** The interface or class it is written in; `undefined` for one in a type literal. */
  readonly owner: SymbolRef | undefined
}

/** A type that another extends. */
export interface BaseType {
  readonly type: TypeRef
  /** The files whose declarations write it in their `extends`: more than one where merged declarations repeat it. */
  readonly paths: readonly string[]
}

export interface CheckerAdapter {
  // symbols
  symbolAt(node: Node): SymbolRef | undefined
  /** Batched: one round trip, order preserved. */
  symbolsAt(nodes: readonly Node[]): readonly (SymbolRef | undefined)[]
  shorthandValueSymbol(node: Node): SymbolRef | undefined
  /** Follows aliases (ADR-EL-005); cycle-safe. */
  canonicalSymbol(symbol: SymbolRef): SymbolRef
  /** What an alias names in its own file, one step of `canonicalSymbol`: an alias again, or not. An `export *` on the way is no step. */
  aliasedSymbol(symbol: SymbolRef): SymbolRef | undefined
  symbolName(symbol: SymbolRef): string
  symbolId(symbol: SymbolRef): number
  symbolFacts(symbol: SymbolRef): SymbolFacts
  /** Resolved declarations; the value declaration first when there is one. `inPath` keeps only the declarations whose file path it accepts, tested before any node is resolved. */
  declarationsOf(symbol: SymbolRef, inPath?: (path: string) => boolean): readonly Node[]
  /** The value declaration, else the first declaration, resolved: the one node most callers want (resolves one node, not all). */
  primaryDeclaration(symbol: SymbolRef): Node | undefined
  /** The file path of each declaration, in declaration order, without resolving the nodes (the value declaration's when there is no other). */
  declarationPaths(symbol: SymbolRef): readonly string[]
  /** A text for each declaration that no other one has, the same in each program that holds the file. */
  declarationPlaces(symbol: SymbolRef): readonly string[]
  /** The owning symbol (the class or namespace a member is declared in). */
  parentSymbol(symbol: SymbolRef): SymbolRef | undefined
  /** The declarations of a member, in declaration order; `[]` for a member nothing declares. Panic-contained: callers ask through
   * `certain`. */
  memberDeclarations(symbol: SymbolRef): readonly MemberDeclaration[]
  /** Whether the ES library declares the type `symbol` names. An interface a program merges with the library's leaves it the library's:
   * its values are those the library makes. A class a program merges with it (`declare class ReadonlyMap<K, V>` in a script, where the
   * library has an interface alone) makes values of its own, so the type is the program's. */
  isLibraryType(symbol: SymbolRef): boolean
  // types
  typeAt(node: Node): TypeRef | undefined
  /** Batched: one round trip, order preserved. */
  typesAt(nodes: readonly Node[]): readonly (TypeRef | undefined)[]
  typeOfSymbol(symbol: SymbolRef): TypeRef | undefined
  /** The type that the name of `symbol` means as a type: of a class that of its objects, where {@link typeOfSymbol} gives that of the class itself. */
  declaredTypeOfSymbol(symbol: SymbolRef): TypeRef | undefined
  contextualType(node: Node): TypeRef | undefined
  nonNullable(type: TypeRef): TypeRef | undefined
  typeId(type: TypeRef): number
  typeFacts(type: TypeRef): TypeFacts
  /** Whether `type` is `undefined` or a union with it: for an optional property's type (`typeOfSymbol`), whether
   * the property may be THERE and hold `undefined`. `unknown`, `any` and `void` are no such type. The checker gives an optional property the type `undefined` beside its own, or, under `exactOptionalPropertyTypes`, a type of
   * its own for the missing key that prints and is flagged as `undefined` and is another type: `typeFacts` cannot tell the two. */
  admitsUndefined(type: TypeRef): boolean
  typeText(type: TypeRef, at?: Node): string
  /** `undefined` for a non-literal, and for a string holding U+FFFD (the checker also reports a lone surrogate so: a typed miss). */
  literalValue(type: TypeRef): string | number | bigint | boolean | undefined
  /** The members of a union type in the order of their text, `undefined` and `null` last, or `[type]` when it is not a union. */
  unionParts(type: TypeRef): readonly TypeRef[]
  /** The members of an intersection type, or `[type]` when it is not an intersection. */
  intersectionParts(type: TypeRef): readonly TypeRef[]
  properties(type: TypeRef): readonly SymbolRef[]
  /** The member a read `x.name` of a value of type `type` finds: one that `properties` lists, one of the library's type of a primitive,
   * or one of `Object` and `Function`, which `properties` does not list. */
  propertyNamed(type: TypeRef, name: string): SymbolRef | undefined
  /** The types an interface or a class extends, as its declarations write them (`ReadonlyArray<T>` for `G<number>`, of
   * `interface G<T> extends ReadonlyArray<T>`); `[]` for any other type. */
  baseTypes(type: TypeRef): readonly BaseType[]
  /** Panic-contained: a non-reference handle gives `undefined`. */
  typeArguments(type: TypeRef): readonly TypeRef[] | undefined
  tupleElements(type: TypeRef): readonly { readonly kind: TupleElementKind; readonly type: TypeRef }[] | undefined
  indexInfos(type: TypeRef): readonly IndexInfo[]
  /** The name of the ES library's type that `type` is or instantiates (`Array`, `Map`, `Promise`, …): `undefined` for any type that is
   * not the library's (`isLibraryType`), so a program's own type of the same name has none (T-P6-206). An instantiation of the
   * library's alias `Record` is a mapped type, whose symbol the checker names `__type`. */
  libraryTypeName(type: TypeRef): string | undefined
  aliasDeclaration(type: TypeRef): Node | undefined
  /** The type's own symbol (a type parameter's, an interface's, an anonymous object's), when it has one. */
  typeSymbol(type: TypeRef): SymbolRef | undefined
  /** The symbol of the type alias the type was named through, when it carries one. */
  aliasSymbol(type: TypeRef): SymbolRef | undefined
  /** The type arguments of the generic type alias the type was named through (`Pair<number>` → `[number, string]`, defaults
   * applied by the checker), `[]` for a non-generic alias or none; panic-contained: a read the checker cannot answer is `undefined`. */
  aliasTypeArguments(type: TypeRef): readonly TypeRef[] | undefined
  /** The check type of a conditional type (`T` of `T extends U ? X : Y`, T-P6-15), `undefined` for any other type and for a panic. */
  conditionalCheckType(type: TypeRef): TypeRef | undefined
  /** The base type of a substitution type (`T` of `NoInfer<T>` and of the `T` a conditional's true branch reads, T-P6-65), never its
   * constraint; `undefined` for any other type and for a panic. */
  substitutionBase(type: TypeRef): TypeRef | undefined
  /** The checker's own text of a string literal type, lossy: a lone surrogate arrives as U+FFFD (what `literalValue` hides as a typed miss). `undefined` for any other type. */
  stringLiteralText(type: TypeRef): string | undefined
  /** The parts of a template literal type: `texts[0]`, `types[0]`, `texts[1]`, … A lone surrogate in a text arrives as U+FFFD. `undefined` for any other type. */
  templateParts(type: TypeRef): { readonly texts: readonly string[]; readonly types: readonly TypeRef[] } | undefined
  /** The ids of a literal type and of its fresh and regular twins (a literal expression has the fresh type, a declared member the regular one); `[typeId]` for a type with no twins. */
  literalTypeIds(type: TypeRef): readonly number[]
  /** `undefined` = the checker panicked. */
  isAssignable(source: TypeRef, target: TypeRef): boolean | undefined
  // signatures
  /** `SignatureKind.Call` signatures. */
  callSignatures(type: TypeRef): readonly SignatureRef[]
  /** `SignatureKind.Construct` signatures. */
  constructSignatures(type: TypeRef): readonly SignatureRef[]
  /** The signature a function-like declaration writes itself. The implementation of an overload set has one, which `callSignatures` of
   * its type never lists (T-P6-93); a function the checker lists by its own signature has that one, the same handle. */
  signatureOfDeclaration(declaration: Node): SignatureRef | undefined
  resolvedSignature(call: Node): SignatureRef | undefined
  /** The signature a resolved (instantiated) one was made from: the declaration's own parameter types, its type parameters left as
   * parameters. A signature that was not instantiated is its own declared signature. `undefined` = the checker panicked. */
  declaredSignature(signature: SignatureRef): SignatureRef | undefined
  /** The file path of the declaration that writes `signature`, one overload of a set, without resolving the node; `undefined` for one
   * that no declaration writes (a call of an untyped function). The signature of a member of several types has the declaration of one of them. */
  signaturePath(signature: SignatureRef): string | undefined
  /** What a call of the signature claims by its type predicate, written or found by the checker (`x is T`, `asserts x`, `this is T`). A
   * panic is no answer (`certain`). */
  predicateOf(signature: SignatureRef): { readonly isAssertion: boolean; readonly name: string; readonly type: TypeRef | undefined } | undefined
  /** The type of a primitive kind. */
  primitiveType(kind: "string" | "number" | "boolean" | "bigint" | "symbol" | "undefined"): TypeRef | undefined
  /** The type with the kind of each literal in its place, `number | undefined` of `1 | undefined`: the checker writes it where it cannot write the
   * literal itself (`1e999`). */
  literalsAsKinds(type: TypeRef): TypeRef | undefined
  /** Lazy: `parameters` and `returnType` are fetched when first read. */
  signatureShape(signature: SignatureRef): SignatureShape
  parameterType(signature: SignatureRef, index: number): TypeRef | undefined
  /** The base constraint of a type parameter (`T extends U`, `U extends V` gives `V`; `T extends A & B` gives the intersection), or
   * `undefined` for a type that is no type parameter, for an unconstrained one, and for a panic. */
  baseConstraint(type: TypeRef): TypeRef | undefined
  /** True when the type is a type parameter whose declaration writes a constraint (`T extends C`), whether or not the checker can
   * answer it (`T extends U, U extends T` is declared and circular: `baseConstraint` is `undefined` for it, as for an unconstrained
   * `T`). `undefined` = the checker panicked or the declaration is not readable. */
  declaresConstraint(type: TypeRef): boolean | undefined
  /** What each own type parameter of the signature a resolved (instantiated) one was made from stands for at that call (T-FLOW-29):
   * the explicit type argument `call` writes for it, else the type the resolved signature has where the declared one has the type
   * parameter (its parameter and return types matched through the type arguments of a reference, the union members the two do not
   * share, the call signatures and the properties of an anonymous object type). `argument` is `undefined` when no place answers (a
   * typed miss: the type parameter occurs nowhere a match reaches, or only in a union the instantiation merged); `[]` for a signature
   * with no type parameters of its own. A panic leaves the answer partial: callers ask through `certain`. */
  typeArgumentsOf(signature: SignatureRef, call?: Node): readonly { readonly parameter: TypeRef; readonly argument: TypeRef | undefined }[]
  /** True when `type` mentions one of `parameters` (T-FLOW-29): it is one, or a union or intersection member, a type argument of a
   * reference (whose members mention only its type arguments), or a parameter, result, property or index value of an anonymous object
   * type mentions one. A mapped, conditional, indexed-access, `keyof`, template, string-mapping or substitution type, and a type nested
   * deeper than the bound, are taken to mention one. `undefined` = the checker panicked. */
  mentionsTypeParameter(type: TypeRef, parameters: readonly TypeRef[]): boolean | undefined
  // node escapes the typed AST does not cover
  nodeText(node: Node): string
  parentOf(node: Node): Node | undefined
  sourceFileOf(node: Node): SourceFile | undefined
  /** The default type node of a type parameter declaration (`T = string` gives `string`), `undefined` when it declares none. The TypeScript 7 AST names the property `defaultType`. */
  typeParameterDefault(typeParameter: Node): Node | undefined
}

/** Private view of the lazy-relation surface of a TS 7 type handle: relations
 * are handle methods and materialized data fields, not plain properties, and
 * reading `target`/`symbol` as properties yields `undefined` on this checker. */
interface TypeView {
  readonly id: number
  readonly flags: number
  readonly objectFlags?: number
  readonly elementFlags?: readonly number[]
  readonly value?: unknown
  readonly intrinsicName?: string
  readonly texts?: readonly string[]
  isLiteralType(): boolean
  isUnionType(): boolean
  getTypes(): readonly Type[] | undefined
  getSymbol(): TsSymbol | undefined
  getAliasSymbol(): (TsSymbol & { readonly declarations?: readonly { resolve(): Node | undefined }[] }) | undefined
  getAliasTypeArguments?(): readonly (Type | undefined)[]
  getCheckType?(): Type | undefined
  getBaseType?(): Type | undefined
  getBaseTypes?(): readonly Type[] | undefined
  getTarget?(): TypeView | undefined
  getFreshType?(): { readonly id: number } | undefined
  getRegularType?(): { readonly id: number } | undefined
}
const view = (type: Type): TypeView => type as unknown as TypeView

interface DeclarationHandle {
  readonly path: string
  readonly index: number
  resolve(): Node | undefined
}
interface SymbolView {
  readonly flags: number
  readonly declarations: readonly DeclarationHandle[]
  readonly valueDeclaration: DeclarationHandle | undefined
}
/** Whether a symbol is a member that something declares, so it has a parent. The checker makes a property of a union, which has none. */
const isMember = (symbol: TsSymbol): boolean => {
  const { flags } = symView(symbol)
  return has(flags, SymbolFlags.Method | SymbolFlags.Accessor | SymbolFlags.EnumMember) || (has(flags, SymbolFlags.Property) && !has(flags, SymbolFlags.Transient))
}
/** An answer that has to exist, in a read that asks for several: inside `contain`. */
function given<A>(answer: A | undefined): A {
  if (answer === undefined) throw new MissingAnswerError()
  return answer
}
const symView = (symbol: TsSymbol): SymbolView => symbol as unknown as SymbolView

/** The file path of each declaration, in declaration order (the value declaration's when there is no other). */
function declarationPathsOf(symbol: TsSymbol): readonly string[] {
  const s = symView(symbol)
  if (s.declarations.length === 0) return s.valueDeclaration === undefined ? [] : [s.valueDeclaration.path]
  return s.declarations.map((d) => d.path)
}

/** Whether a declaration file is one of the ES library's (`lib.*.d.ts`, bundled or installed). A folder of the program that has the names
 * of TypeScript's (`vendor/typescript/lib/lib.own.d.ts`) holds none. */
export function isEsLibraryPath(value: string): boolean {
  const path = value.replaceAll("\\", "/").toLocaleLowerCase("en-US")
  if (path.startsWith("bundled:///libs/lib.")) return true
  return /\/node_modules\/(?:@typescript\/typescript-[^/]+|typescript)\/lib\/lib\.[^/]+\.d\.ts$/.test(path)
}

/** `CheckerAdapter.isLibraryType`. The value declaration of a class is the class, also where an interface merges with it. */
function declaredByLibrary(symbol: TsSymbol): boolean {
  const { flags, valueDeclaration } = symView(symbol)
  if (has(flags, SymbolFlags.Class) && valueDeclaration !== undefined && !isEsLibraryPath(valueDeclaration.path)) return false
  return declarationPathsOf(symbol).some(isEsLibraryPath)
}

/** Test seam (T-CHK-04): called inside every contained native read, before the
 * read; a throw from it is a native panic at exactly that read, and `"none"` makes the checker give no answer there, without a panic
 * (T-P6-605). Production never sets it (one `undefined` test per read). */
let nativeReadProbe: (() => "none" | void) | undefined
export function probeNativeReads(probe: (() => "none" | void) | undefined): void {
  nativeReadProbe = probe
}

/** What a read throws where the checker answers "none" and an answer has to exist (T-P6-605). */
class MissingAnswerError extends Error {}

/** Run one native checker call; a panic is a typed miss, never a throw. `missing` says of an answer that it is none although there has to
 * be one: such a miss counts as a panic, so that no caller reads it as "nothing there". It has no default: a new query decides it, and
 * one that `MAY_BE_NONE` is listed with a program that shows it (`missing-answers.test.ts`). */
function contain<A>(read: () => A, fallback: A, missing: (answer: A) => boolean): A {
  try {
    const answer = nativeReadProbe?.() === "none" ? noneOf(fallback) : read()
    if (missing(answer)) throw new MissingAnswerError()
    if (Array.isArray(answer) ? answer.some(isInfiniteLiteral) : isInfiniteLiteral(answer)) throw new InfiniteValueError()
    return answer
  } catch (error) {
    panics++
    lastPanicQuery = { query: queryOfPanic(), missing: error instanceof MissingAnswerError }
    if (error instanceof InfiniteValueError || isInfiniteValuePanic(error)) infinitePanics++
    return fallback
  }
}
/** Of a query that has an answer for everything it is asked. */
const isNone = (answer: unknown): boolean => answer === undefined
/** Of one whose list has every element. */
const lacksOne = (answer: readonly unknown[] | undefined): boolean => answer === undefined || answer.some(isNone)
/** Of one whose list is never empty. */
const isEmpty = (answer: readonly unknown[]): boolean => answer.length === 0 || lacksOne(answer)
/** Of one that has nothing to say of some programs, and does not say when. */
const MAY_BE_NONE = (): boolean => false
/** One answer for each of `all`, in one request (`together`). Where the number is another, nobody can say which one has none, so then each is asked alone. */
function oneForEach<Q, A>(all: readonly Q[], together: (all: readonly Q[]) => readonly A[], alone: (one: Q) => A): readonly A[] {
  const answers = together(all)
  return answers.length === all.length ? answers : all.map(alone)
}

/** What the checker answers when it has nothing: for the probe. */
const noneOf = <A>(fallback: A): A => (Array.isArray(fallback) ? fallback.map(() => undefined) : undefined) as A

let panics = 0
/** The adapter query that made the latest contained panic, and whether the checker gave no answer there instead: the refusal says it (`CheckerPanicError`). */
let lastPanicQuery = { query: "a checker query", missing: false }

/** The adapter method that called `contain` (`typeAt`, `properties`, …), read off the stack of the panic path only. */
function queryOfPanic(): string {
  const frame = (new Error().stack ?? "").split("\n").slice(3, 4)[0] ?? ""
  return /^\s*at (?:\w+\.)?([A-Za-z_$][\w$]*)/.exec(frame)?.[1] ?? "a checker query"
}
/** How many of `panics` were the native checker failing to write a type whose literal value is infinite. */
let infinitePanics = 0

/** The type of a numeric literal whose value is not a finite double, or that value. TypeScript 7.1 answers it, and the TSIR cannot hold it (JSON has no
 * infinity): a query that gives it counts as the panic of 7.0 on the same query, below, so who asks refuses by that cause. */
const isInfiniteLiteral = (answer: unknown): boolean => {
  const value: unknown = typeof answer === "object" && answer !== null ? (answer as { readonly value?: unknown }).value : answer
  return value === Infinity || value === -Infinity
}
class InfiniteValueError extends Error {}

/** The native checker cannot answer ANY query that returns the type of a numeric literal whose value is not a finite
 * double (`1e999`, `2e308`; also a `const`, alias, parameter or member typed by one): its JSON response cannot carry
 * `+Inf`, so the server panics writing it (`json: cannot marshal from Go float64 … unsupported value: +Inf`). The
 * cause is known and permanent (T-CHK-35, C09.35), so it is named instead of reading as a generic panic. */
function isInfiniteValuePanic(error: unknown): boolean {
  return /unsupported value: [+-]?Inf\b/.test(error instanceof Error ? error.message : String(error))
}

/** The native checker (7.0.2; fixed in 7.1.2) panics writing the type of an empty array literal that is an empty tuple, which is
 * what `[]` is where its context has a member `0` (`(s.match(/a/g) ?? []).length`, `const e: [] = []`, `[] as const`). A literal's
 * type is a copy of the type it is made of, and the empty tuple is its own target, so the copy says it is a target and holds a
 * reference (T-P6-326). No other type is such a copy, so the panic itself says what the type is. */
function isEmptyTupleLiteralPanic(error: unknown): boolean {
  return /TypeData is \*checker\.TypeReference, not \*checker\.TupleType/.test(error instanceof Error ? error.message : String(error))
}

/** The answer of `read`, or that of `instead` where the checker panicked on the type of an empty tuple literal (T-P6-326): inside
 * `contain`, so any other panic, and one that `instead` has no answer for, is contained as ever. */
function pastEmptyTuple<A>(read: () => A, instead: () => A | undefined): A {
  try {
    return read()
  } catch (error) {
    const answer = isEmptyTupleLiteralPanic(error) ? instead() : undefined
    if (answer === undefined) throw error
    return answer
  }
}

/** The first type node `[]` in `node`. The operand of an operator (`readonly []`) is another type. */
function emptyTupleNode(node: Node): Node | undefined {
  if (node.kind === SyntaxKind.TypeOperator) return undefined
  if (node.kind === SyntaxKind.TupleType && (node as TupleTypeNode).elements.length === 0) return node
  return node.forEachChild(emptyTupleNode)
}

/** What `certain` throws when a query it ran was a contained checker panic: the answer exists but cannot be read, and a caller
 * that read the miss as "nothing there" would accept something else. A catcher that owns a declaration (the type collection,
 * the lowering's per-declaration containment) refuses that declaration `TSL-E241` and keeps the rest of the project; it
 * catches THIS class, never a bare `Error`, so a defect in the lowering is not swallowed with it (T-CHK-13, C09.37). */
export class CheckerPanicError extends Error {
  readonly query: string
  /** The checker did not panic: it gave no answer to a question that has one. */
  readonly missing: boolean
  constructor(query: string = "a checker query", missing = false) {
    super(missing ? `the checker gave no answer to \`${query}\`, a query that has one here (none would read as 'nothing there')` : `the checker panicked on \`${query}\`, a query whose answer the lowering needs (a contained panic would read as 'nothing there')`)
    this.query = query
    this.missing = missing
    this.name = "CheckerPanicError"
  }
}

/** The panic above when it was the native checker failing to write an infinite literal type: the answer exists (the program
 * spells an infinite literal type) but cannot be read. A catcher that owns a declaration refuses it `TSL-E218` instead of
 * `TSL-E241` (decided by this class, not by the message). */
export class InfiniteLiteralTypeError extends CheckerPanicError {
  constructor() {
    super("a checker query")
    this.message = "it involves a numeric literal type that is not a finite double (a constant, type alias, parameter, member or call result typed by `1e999`), and the checker cannot answer a query about it"
    this.name = "InfiniteLiteralTypeError"
  }
}

/** Run one adapter query whose `undefined` / empty answer a caller would read
 * as "nothing there, so nothing to refuse". A contained panic is the same
 * answer, so such a caller asks through this: if the query was a contained
 * panic it throws instead, and the declaration is refused (`TSL-E241`) as it
 * was when the raw checker threw. Queries whose contained miss is the
 * conservative answer (or the documented one, as `typeArguments` of a
 * non-reference) are called directly. */
export function certain<A>(query: () => A): A {
  const before = panics
  const beforeInfinite = infinitePanics
  const answer = query()
  if (panics !== before && infinitePanics !== beforeInfinite) throw new InfiniteLiteralTypeError()
  if (panics !== before) throw new CheckerPanicError(lastPanicQuery.query, lastPanicQuery.missing)
  return answer
}

const has = (flags: number, bit: number): boolean => (flags & bit) !== 0

/** How deep `typeArgumentsOf` matches a declared type against its instantiation, and `mentionsTypeParameter` looks for a type parameter. */
const MATCH_DEPTH = 8

/** An object type that is a type reference (`Array<T>`, a tuple, a generic instantiation): the only handles `getTypeArguments` answers. */
const isReference = (type: Type): boolean => has(view(type).flags, TypeFlags.Object) && has(view(type).objectFlags ?? 0, ObjectFlags.Reference)

/** A fact set whose `tuple`/`array` members cost a native round trip: they are
 * decided when first asked for (or when the set is enumerated), not on every
 * `typeFacts` call. */
class FactSet extends Set<TypeFact> {
  #pending: (() => void) | undefined
  defer(decide: () => void): void {
    this.#pending = decide
  }
  #settle(): void {
    const decide = this.#pending
    this.#pending = undefined
    decide?.()
  }
  override has(fact: TypeFact): boolean {
    if (fact === "tuple" || fact === "array") this.#settle()
    return super.has(fact)
  }
  override get size(): number {
    this.#settle()
    return super.size
  }
  override forEach(callback: (value: TypeFact, value2: TypeFact, set: Set<TypeFact>) => void, thisArg?: unknown): void {
    this.#settle()
    super.forEach(callback, thisArg)
  }
  override values(): SetIterator<TypeFact> {
    this.#settle()
    return super.values()
  }
  override keys(): SetIterator<TypeFact> {
    this.#settle()
    return super.keys()
  }
  override entries(): SetIterator<[TypeFact, TypeFact]> {
    this.#settle()
    return super.entries()
  }
  override [Symbol.iterator](): SetIterator<TypeFact> {
    this.#settle()
    return super[Symbol.iterator]()
  }
}

function decodeTypeFacts(checker: TsChecker, type: Type): TypeFacts {
  const out = new FactSet()
  const v = view(type)
  const f = v.flags
  if (has(f, TypeFlags.Object)) out.add("object")
  if (has(f, TypeFlags.Union)) out.add("union")
  if (has(f, TypeFlags.Intersection)) out.add("intersection")
  if (has(f, TypeFlags.Number)) out.add("number")
  if (has(f, TypeFlags.String)) out.add("string")
  if (has(f, TypeFlags.Boolean)) out.add("boolean")
  if (has(f, TypeFlags.BigInt)) out.add("bigint")
  if (has(f, TypeFlags.Literal)) out.add("literal")
  if (has(f, TypeFlags.Undefined)) out.add("undefined")
  if (has(f, TypeFlags.Null)) out.add("null")
  if (has(f, TypeFlags.Void)) out.add("void")
  // Error types carry the `Any` bit too; the intrinsic name is the discriminator.
  if (has(f, TypeFlags.Any)) {
    // Every `Any`-bit type is `any` or `error`.
    out.add(isUnusable(type) ? "error" : "any")
  }
  if (has(f, TypeFlags.Unknown)) out.add("unknown")
  if (has(f, TypeFlags.Never)) out.add("never")
  if (has(f, TypeFlags.TypeParameter)) out.add("typeParameter")
  if (has(f, TypeFlags.Enum) || has(f, TypeFlags.EnumLiteral)) out.add("enum")
  if (has(f, TypeFlags.ESSymbol)) out.add("esSymbol")
  if (has(f, TypeFlags.TemplateLiteral)) out.add("templateLiteral")
  if (has(f, TypeFlags.StringMapping)) out.add("stringMapping")
  if (has(f, TypeFlags.IndexedAccess)) out.add("indexedAccess")
  if (has(f, TypeFlags.Conditional)) out.add("conditional")
  if (has(f, TypeFlags.Substitution)) out.add("substitution")
  if (has(f, TypeFlags.StringLike)) out.add("stringLike")
  if (has(f, TypeFlags.NumberLike)) out.add("numberLike")
  if (has(f, TypeFlags.BigIntLike)) out.add("bigintLike")
  if (has(f, TypeFlags.BooleanLike)) out.add("booleanLike")
  if (has(f, TypeFlags.EnumLike)) out.add("enumLike")
  if (has(f, TypeFlags.ESSymbolLike)) out.add("esSymbolLike")
  if (has(f, TypeFlags.Object)) {
    const o = v.objectFlags ?? 0
    if (has(o, ObjectFlags.Reference)) out.add("reference")
    if (has(o, ObjectFlags.Mapped)) out.add("mapped")
    // `tuple` and `array` cost a native round trip each: decided on first ask.
    out.defer(() => {
      if (contain(() => checker.isTupleType(type), false, isNone)) out.add("tuple")
      if (contain(() => checker.isArrayType(type), false, isNone)) out.add("array")
    })
  }
  return out
}

function decodeSymbolFacts(symbol: TsSymbol): SymbolFacts {
  const out = new Set<SymbolFact>()
  const f = symView(symbol).flags
  if (has(f, SymbolFlags.Alias)) out.add("alias")
  if (has(f, SymbolFlags.Function)) out.add("function")
  if (has(f, SymbolFlags.Method)) out.add("method")
  if (has(f, SymbolFlags.Property)) out.add("property")
  if (has(f, SymbolFlags.Variable)) out.add("variable")
  if (has(f, SymbolFlags.Class)) out.add("class")
  if (has(f, SymbolFlags.Interface)) out.add("interface")
  if (has(f, SymbolFlags.TypeAlias)) out.add("typeAlias")
  if (has(f, SymbolFlags.Enum)) out.add("enum")
  if (has(f, SymbolFlags.ConstEnum)) out.add("constEnum")
  if (has(f, SymbolFlags.EnumMember)) out.add("enumMember")
  if (has(f, SymbolFlags.Module)) out.add("module")
  if (has(f, SymbolFlags.ValueModule)) out.add("valueModule")
  if (has(f, SymbolFlags.GetAccessor)) out.add("getAccessor")
  if (has(f, SymbolFlags.SetAccessor)) out.add("setAccessor")
  if (has(f, SymbolFlags.Optional)) out.add("optional")
  return out
}

function tupleKind(flag: number): TupleElementKind {
  if (has(flag, ElementFlags.Variadic)) return "variadic"
  if (has(flag, ElementFlags.Rest)) return "rest"
  if (has(flag, ElementFlags.Optional)) return "optional"
  return "required"
}

/** An intrinsic name other than "any" ("error", "unresolved", "intrinsic", ...) is an unusable type, never a usable one. */
const isUnusable = (type: Type | undefined): boolean => type !== undefined && has(view(type).flags, TypeFlags.Any) && view(type).intrinsicName !== "any"

const adapters = new WeakMap<TsChecker, CheckerAdapter>()

/** The adapter over one checker (memoised: one adapter per checker). `project.ts`
 * is private to this module: `withApi` hands out the adapter, never the checker. */
function checkerAdapter(checker: TsChecker): CheckerAdapter {
  const known = adapters.get(checker)
  if (known !== undefined) return known

  const resolveAll = (symbol: TsSymbol, inPath?: (path: string) => boolean): Node[] => {
    const s = symView(symbol)
    const out: Node[] = []
    const value = s.valueDeclaration
    if (value !== undefined && (inPath === undefined || inPath(value.path))) {
      const node = contain(() => value.resolve(), undefined, isNone)
      if (node !== undefined) out.push(node)
    }
    for (const handle of s.declarations) {
      if (value !== undefined && handle.index === value.index && handle.path === value.path) continue
      if (inPath !== undefined && !inPath(handle.path)) continue
      const node = contain(() => handle.resolve(), undefined, isNone)
      if (node !== undefined) out.push(node)
    }
    return out
  }

  let emptyTuple: Type | undefined
  /** The type `[]`, which no query makes: the one the ES library writes, in `Promise.all<T extends readonly unknown[] | []>`.
   * `undefined` for a `lib` without it. It stands for the type of a literal in a `const` context too, which is `readonly []`: the
   * panic does not tell the two apart, and neither has a TSIR type. */
  const emptyTupleType = (): Type | undefined => {
    if (emptyTuple !== undefined) return emptyTuple
    const owner = checker.resolveName("PromiseConstructor", SymbolFlags.Interface)
    const member = owner === undefined ? undefined : checker.getPropertyOfType(checker.getDeclaredTypeOfSymbol(owner), "all")
    for (const declaration of member === undefined ? [] : resolveAll(member)) {
      const node = emptyTupleNode(declaration)
      if (node !== undefined) return (emptyTuple = checker.getTypeAtLocation(node))
    }
    return undefined
  }
  const typeAtNode = (node: Node): Type | undefined => pastEmptyTuple(() => checker.getTypeAtLocation([node])[0], emptyTupleType)
  /** The parts of a type one of which may be the type of an empty tuple literal: those of the widened type, the type of a variable
   * the value initialises, whose empty tuple is no copy. */
  const partsOf = <A>(type: Type, read: (type: Type) => A): A =>
    pastEmptyTuple(
      () => read(type),
      () => {
        const widened = checker.getWidenedType(type)
        return widened === undefined ? undefined : read(widened)
      },
    )

  const membersOf = new WeakMap<Type, readonly Type[]>()
  /** The members of a union or an intersection. They do not change while the checker lives, and each request answers all of them, so a
   * function that reads a value of a union of n types once for each would fetch n × n (T-P6-484). A panic leaves nothing here. */
  const members = (type: Type): readonly Type[] => {
    const known = membersOf.get(type)
    if (known !== undefined) return known
    const fetched = given(view(type).getTypes())
    membersOf.set(type, fetched)
    return fetched
  }

  /** `read`, asked once for each type. A union that is narrowed step by step is another union at each step, with the same members. */
  const textOnce = (read: (type: Type) => string): ((type: Type) => string) => {
    const texts = new WeakMap<Type, string>()
    return (type) => {
      const known = texts.get(type)
      if (known !== undefined) return known
      const text = read(type)
      texts.set(type, text)
      return text
    }
  }
  const memberText = textOnce((type) => checker.typeToString(type))
  const propertiesText = textOnce((type) =>
    has(view(type).flags, TypeFlags.Object) ? checker.getPropertiesOfType(type).map((property) => {
      return `${property.name}: ${checker.typeToString(given(checker.getTypeOfSymbol(property)))}`
    }).sort().join("; ") : "")
  const orderedOf = new WeakMap<Type, readonly Type[]>()
  /** The members of a union by their text, `undefined` and `null` last; of two with one text, by the text of their properties. The checker's
   * own order is that in which it met the types: it follows its version, the imports and the names of the files (T-P6-529). */
  const orderedMembers = (type: Type): readonly Type[] => {
    const known = orderedOf.get(type)
    if (known !== undefined) return known
    const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
    const isNil = (member: Type): number => (has(view(member).flags, TypeFlags.Undefined) || has(view(member).flags, TypeFlags.Null) ? 1 : 0)
    const ordered = [...members(type)].sort((a, b) => isNil(a) - isNil(b) || compare(memberText(a), memberText(b)) || compare(propertiesText(a), propertiesText(b)))
    orderedOf.set(type, ordered)
    return ordered
  }

  const symbolOf = new WeakMap<Node, { readonly symbol: TsSymbol | undefined }>()
  /** The symbol of a name, fetched once: many rules ask for the same one, and it does not change either. */
  const symbolAtOnce = (node: Node): TsSymbol | undefined => {
    const known = symbolOf.get(node)
    if (known !== undefined) return known.symbol
    const symbol = checker.getSymbolAtLocation(node)
    symbolOf.set(node, { symbol })
    return symbol
  }

  /** Whether an answer "no symbol" at `node` is wrong. A name in a program that type-checks has a symbol, but for a member that the type
   * of its holder does not list (of an `any`), and a name whose type is an error: a label, the name of a tuple's element, and one that
   * TypeScript does not find, in a line whose error is silenced. */
  const hasSymbol = (node: Node): boolean => {
    // An access has the symbol of its name.
    if (node.kind === SyntaxKind.PropertyAccessExpression) return hasSymbol((node as unknown as { readonly name: Node }).name)
    if (node.kind !== SyntaxKind.Identifier) return false
    const parent = node.parent as Node & { readonly name?: Node; readonly expression?: Node }
    const name = (node as Identifier).text
    if (parent.kind === SyntaxKind.PropertyAccessExpression && parent.name === node) {
      const holder = typeAtNode(parent.expression!)
      return holder === undefined || checker.getPropertyOfType(holder, name) !== undefined
    }
    return !isUnusable(typeAtNode(node))
  }

  /** The signatures that an object type has itself. That of a union is made by the checker: it has the declaration of one member, and no
   * predicate where another member has none. */
  const ofOneType = new WeakSet<Signature>()
  /** Whether the declaration of a signature writes a type predicate (`x is T`, `asserts x`), so the signature has one. One that the checker
   * finds in a body is written nowhere. */
  const writesPredicate = (signature: Signature): boolean => {
    if (!ofOneType.has(signature)) return false
    const declaration = (signature.declaration as DeclarationHandle | undefined)?.resolve() as { readonly type?: Node } | undefined
    return declaration?.type?.kind === SyntaxKind.TypePredicate
  }

  const adapter: CheckerAdapter = {
    symbolAt: (node) => wrapSymbol(contain(() => symbolAtOnce(node), undefined, (symbol) => symbol === undefined && hasSymbol(node))),
    symbolsAt: (nodes) => (nodes.length === 0 ? [] : (contain(() => oneForEach(nodes, (all) => checker.getSymbolAtLocation(all), (node) => checker.getSymbolAtLocation([node])[0]), nodes.map(() => undefined), (symbols) => symbols.some((symbol, i) => symbol === undefined && hasSymbol(nodes[i]!))) as readonly (SymbolRef | undefined)[])),
    shorthandValueSymbol: (node) => wrapSymbol(contain(() => checker.getShorthandAssignmentValueSymbol(node), undefined, isNone)),
    canonicalSymbol: (initialRef) => {
      let symbol: TsSymbol = unwrapSymbol(initialRef)
      const visited = new Set<number>()
      while (has(symView(symbol).flags, SymbolFlags.Alias) && !visited.has(symbol.id)) {
        visited.add(symbol.id)
        const current = symbol
        const next = contain(() => checker.getAliasedSymbol(current), undefined, isNone)
        if (next === undefined || next.id === symbol.id) break
        symbol = next
      }
      return wrapSymbol(symbol)
    },
    aliasedSymbol: (symbol) => wrapSymbol(contain(() => checker.getImmediateAliasedSymbol(unwrapSymbol(symbol)), undefined, isNone)),
    symbolName: (symbol) => unwrapSymbol(symbol).name,
    symbolId: (symbol) => unwrapSymbol(symbol).id,
    symbolFacts: (symbol) => decodeSymbolFacts(unwrapSymbol(symbol)),
    declarationsOf: (symbol, inPath) => resolveAll(unwrapSymbol(symbol), inPath),
    primaryDeclaration: (symbol) => {
      const s = symView(unwrapSymbol(symbol))
      const handle = s.valueDeclaration ?? s.declarations[0]
      return handle === undefined ? undefined : contain(() => handle.resolve(), undefined, isNone)
    },
    declarationPaths: (symbol) => declarationPathsOf(unwrapSymbol(symbol)),
    declarationPlaces: (symbol) => symView(unwrapSymbol(symbol)).declarations.map(({ path, index }) => `${path}#${index}`),
    memberDeclarations: (symbol) =>
      contain(
        () =>
          symView(unwrapSymbol(symbol)).declarations.map((handle) => {
            const name = (given(handle.resolve()).parent as { readonly name?: Node } | undefined)?.name
            return { key: `${handle.path}#${handle.index}`, path: handle.path, owner: name === undefined ? undefined : wrapSymbol(checker.getSymbolAtLocation(name)) }
          }),
        [],
        MAY_BE_NONE,
      ),
    isLibraryType: (symbol) => declaredByLibrary(unwrapSymbol(symbol)),
    parentSymbol: (symbol) => wrapSymbol(contain(() => unwrapSymbol(symbol).getParent(), undefined, (parent) => parent === undefined && isMember(unwrapSymbol(symbol)))),

    typeAt: (node) => wrapType(contain(() => typeAtNode(node), undefined, isNone)),
    typesAt: (nodes) => (nodes.length === 0 ? [] : (contain(() => pastEmptyTuple(() => oneForEach(nodes, (all) => checker.getTypeAtLocation(all), typeAtNode), () => nodes.map(typeAtNode)), nodes.map(() => undefined), lacksOne) as readonly (TypeRef | undefined)[])),
    typeOfSymbol: (symbol) => wrapType(contain(() => pastEmptyTuple(() => checker.getTypeOfSymbol(unwrapSymbol(symbol)), emptyTupleType), undefined, isNone)),
    declaredTypeOfSymbol: (symbol) => wrapType(contain(() => checker.getDeclaredTypeOfSymbol(unwrapSymbol(symbol)), undefined, isNone)),
    contextualType: (node) => wrapType(contain(() => pastEmptyTuple(() => checker.getContextualType(node as Expression), emptyTupleType), undefined, MAY_BE_NONE)),
    nonNullable: (type) => wrapType(contain(() => pastEmptyTuple(() => checker.getNonNullableType(unwrapType(type)), emptyTupleType), undefined, isNone)),
    typeId: (type) => unwrapType(type).id,
    typeFacts: (type) => decodeTypeFacts(checker, unwrapType(type)),
    admitsUndefined: (ref) =>
      contain(() => {
        const type = unwrapType(ref)
        const undefinedId = checker.getUndefinedType().id
        return (view(type).isUnionType() ? members(type) : [type]).some((part) => part.id === undefinedId)
      }, true, isNone),
    typeText: (type, at) => contain(() => checker.typeToString(unwrapType(type), at), "", isNone),
    literalValue: (ref) => {
      const type = unwrapType(ref)
      if (!contain(() => view(type).isLiteralType(), false, isNone)) return undefined
      const value = view(type).value
      if (typeof value === "string") return value.includes("�") ? undefined : value
      if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return value
      return undefined
    },
    unionParts: (ref) => {
      const type = unwrapType(ref)
      return wrapTypes(contain(() => partsOf(type, (of) => (view(of).isUnionType() ? orderedMembers(of) : [of])), [type], isEmpty))
    },
    intersectionParts: (ref) => {
      const type = unwrapType(ref)
      return wrapTypes(contain(() => (has(view(type).flags, TypeFlags.Intersection) ? members(type) : [type]), [type], isEmpty))
    },
    propertyNamed: (type, name) => wrapSymbol(contain(() => checker.getPropertyOfType(unwrapType(type), name), undefined, MAY_BE_NONE)),
    baseTypes: (ref) =>
      contain(() => {
        // An instantiation (`G<number>`) answers no base types: its target, the declared type, does.
        // Only a reference has one: of any other type TypeScript 7.1 throws for the question, where 7.0 has no answer.
        const targetOf = (type: Type): TypeView => (isReference(type) ? view(type).getTarget?.() : undefined) ?? view(type)
        const bases = targetOf(unwrapType(ref)).getBaseTypes?.() ?? []
        if (bases.length === 0) return []
        const written = symView(unwrapType(ref).getSymbol()!).declarations.flatMap((handle) => {
          const clauses = (given(handle.resolve()) as unknown as { readonly heritageClauses?: readonly { readonly token: SyntaxKind; readonly types: readonly Node[] }[] }).heritageClauses ?? []
          return clauses.filter((clause) => clause.token === SyntaxKind.ExtendsKeyword).flatMap((clause) => clause.types.map((node) => ({ path: handle.path, type: checker.getTypeAtLocation(node) })))
        })
        // The type of a class at its clause is another instance of the base: the declared types are compared.
        return bases.map((base) => ({ type: wrapType(base)!, paths: written.filter((one) => one.type !== undefined && targetOf(one.type).id === targetOf(base).id).map((one) => one.path) }))
      }, [], MAY_BE_NONE),
    properties: (type) => wrapSymbols(contain(() => checker.getPropertiesOfType(unwrapType(type)), [], MAY_BE_NONE)),
    typeArguments: (ref) => {
      const type = unwrapType(ref)
      // Reference-only: a non-reference handle panics the native checker, so the
      // reference flag gates the call (a documented miss, never a panic). A panic on a
      // genuine reference is a contained one: callers that need the answer use `certain`.
      if (!isReference(type)) return undefined
      const args = contain<readonly (Type | undefined)[] | undefined>(() => partsOf(type, (of) => checker.getTypeArguments(of as never)), undefined, lacksOne)
      if (args === undefined || args.some((a) => a === undefined)) return undefined
      return wrapTypes(args as readonly Type[])
    },
    tupleElements: (ref) => {
      const type = unwrapType(ref)
      if (!isReference(type)) return undefined
      if (!contain(() => checker.isTupleType(type), false, isNone)) return undefined
      const args = contain<readonly (Type | undefined)[] | undefined>(() => partsOf(type, (of) => checker.getTypeArguments(of as never)), undefined, lacksOne)
      if (args === undefined || args.some((a) => a === undefined)) return undefined
      // The empty tuple has no element, and no flags to read (T-P6-326).
      if (args.length === 0) return []
      // Element flags are materialized data on the handle; on a reference they live on the target.
      const own = view(type).elementFlags
      const flags = own ?? contain(() => view(type).getTarget?.()?.elementFlags, undefined, isNone)
      // Flags that cannot be read are a typed miss, never "all required": a rest or
      // optional element must not be reported as a fixed one (T-P0-67).
      if (flags === undefined || (args as readonly Type[]).some((_, i) => typeof flags[i] !== "number")) return undefined
      return (args as readonly Type[]).map((t, i) => ({ kind: tupleKind(flags[i] as number), type: wrapType(t) }))
    },
    indexInfos: (type) =>
      contain(
        () =>
          checker.getIndexInfosOfType(unwrapType(type)).map((info) => ({
            key: has(view(info.keyType).flags, TypeFlags.Number) ? ("number" as const) : ("string" as const),
            keyType: wrapType(info.keyType),
            value: wrapType(info.valueType),
          })),
        [],
        MAY_BE_NONE,
      ),
    libraryTypeName: (ref) =>
      contain(() => {
        const symbol = view(unwrapType(ref)).getSymbol()
        return symbol !== undefined && declaredByLibrary(symbol) ? symbol.name : undefined
      }, undefined, MAY_BE_NONE),
    aliasDeclaration: (type) =>
      contain(() => view(unwrapType(type)).getAliasSymbol()?.declarations?.[0]?.resolve(), undefined, (node) => node === undefined && (view(unwrapType(type)).getAliasSymbol()?.declarations?.length ?? 0) > 0),
    typeSymbol: (type) => wrapSymbol(contain(() => view(unwrapType(type)).getSymbol(), undefined, (symbol) => symbol === undefined && has(view(unwrapType(type)).objectFlags ?? 0, ObjectFlags.ClassOrInterface | ObjectFlags.Mapped))),
    aliasSymbol: (type) => wrapSymbol(contain(() => view(unwrapType(type)).getAliasSymbol(), undefined, MAY_BE_NONE)),
    aliasTypeArguments: (type) => {
      const args = contain<readonly (Type | undefined)[] | undefined>(() => view(unwrapType(type)).getAliasTypeArguments?.() ?? [], undefined, lacksOne)
      if (args === undefined || args.some((a) => a === undefined)) return undefined
      return wrapTypes(args as readonly Type[])
    },
    // Only a conditional type carries a check-type handle; any other type answers `undefined` without a native round trip.
    conditionalCheckType: (ref) => wrapType(contain(() => (has(view(unwrapType(ref)).flags, TypeFlags.Conditional) ? view(unwrapType(ref)).getCheckType?.() : undefined), undefined, (type) => type === undefined && has(view(unwrapType(ref)).flags, TypeFlags.Conditional))),
    // Only a substitution type carries a base-type handle (a class instance type's bases are another read, `getBaseTypes`).
    substitutionBase: (ref) => wrapType(contain(() => (has(view(unwrapType(ref)).flags, TypeFlags.Substitution) ? view(unwrapType(ref)).getBaseType?.() : undefined), undefined, (type) => type === undefined && has(view(unwrapType(ref)).flags, TypeFlags.Substitution))),
    stringLiteralText: (ref) => {
      const type = unwrapType(ref)
      if (!contain(() => view(type).isLiteralType(), false, isNone)) return undefined
      const value = view(type).value
      return typeof value === "string" ? value : undefined
    },
    templateParts: (ref) => {
      const type = unwrapType(ref)
      return contain(() => {
        const { texts } = view(type)
        return has(view(type).flags, TypeFlags.TemplateLiteral) ? { texts: given(texts), types: wrapTypes(members(type)) } : undefined
      }, undefined, () => false)
    },
    literalTypeIds: (ref) => {
      const type = unwrapType(ref)
      return contain(() => {
        const ids = [type.id]
        for (const twin of [view(type).getRegularType?.(), view(type).getFreshType?.()]) {
          if (twin !== undefined && !ids.includes(twin.id)) ids.push(twin.id)
        }
        return ids
      }, [type.id], isEmpty)
    },
    isAssignable: (source, target) => contain<boolean | undefined>(() => checker.isTypeAssignableTo(unwrapType(source), unwrapType(target)), undefined, isNone),

    callSignatures: (ref) => {
      const type = unwrapType(ref)
      const signatures = contain(() => checker.getSignaturesOfType(type, SignatureKind.Call), [], MAY_BE_NONE)
      if (has(view(type).flags, TypeFlags.Object)) for (const signature of signatures) ofOneType.add(signature)
      return wrapSignatures(signatures)
    },
    constructSignatures: (type) => wrapSignatures(contain(() => checker.getSignaturesOfType(unwrapType(type), SignatureKind.Construct), [], MAY_BE_NONE)),
    signatureOfDeclaration: (declaration) => wrapSignature(contain(() => checker.getSignatureFromDeclaration(declaration), undefined, isNone)),
    resolvedSignature: (call) => {
      // Asked anywhere else, the checker answers, and the types of the functions around that node are `any` from then on (T-P6-605).
      if (call.kind !== SyntaxKind.CallExpression && call.kind !== SyntaxKind.NewExpression) throw new Error(`resolvedSignature asked at a node that is no call: ${SyntaxKind[call.kind]}`)
      return wrapSignature(contain(() => checker.getResolvedSignature(call), undefined, isNone))
    },
    signatureShape: (ref) => {
      const signature = unwrapSignature(ref)
      // Lazy: callers that want only the return type do not pay for the parameter symbols.
      let parameters: readonly SymbolRef[] | undefined
      let typeParameters: readonly TypeRef[] | undefined
      let returned: { readonly type: TypeRef | undefined } | undefined
      return {
        get parameters() {
          return (parameters ??= wrapSymbols(contain(() => signature.getParameters(), [], (parameters) => parameters.length === 0 && signature.hasRestParameter)))
        },
        get typeParameters() {
          return (typeParameters ??= wrapTypes(contain(() => signature.getTypeParameters(), [], MAY_BE_NONE)))
        },
        get rest() {
          return contain(() => signature.hasRestParameter, false, isNone)
        },
        get returnType() {
          return (returned ??= { type: wrapType(contain(() => checker.getReturnTypeOfSignature(signature), undefined, isNone)) }).type
        },
        get thisParameter() {
          return wrapSymbol(contain(() => signature.getThisParameter(), undefined, (symbol) => symbol === undefined && signature.thisParameter !== undefined))
        },
      }
    },
    parameterType: (signature, index) => wrapType(contain(() => checker.getParameterType(unwrapSignature(signature), index), undefined, isNone)),
    declaredSignature: (signature) => {
      const resolved = unwrapSignature(signature)
      return wrapSignature(contain(() => resolved.getTarget() ?? resolved, undefined, isNone))
    },
    signaturePath: (signature) => (unwrapSignature(signature).declaration as DeclarationHandle | undefined)?.path,
    predicateOf: (signature) =>
      contain(() => {
        const predicate = checker.getTypePredicateOfSignature(unwrapSignature(signature))
        if (predicate === undefined) return undefined
        const isAssertion = predicate.kind === TypePredicateKind.AssertsThis || predicate.kind === TypePredicateKind.AssertsIdentifier
        // `asserts x` names no type, `x is T` does.
        const type = isAssertion ? predicate.type : given(predicate.type)
        return { isAssertion, name: predicate.parameterName ?? "this", type: type === undefined ? undefined : wrapType(type) }
      }, undefined, (predicate) => predicate === undefined && writesPredicate(unwrapSignature(signature))),
    primitiveType: (kind) =>
      wrapType(contain(() => ({ string: () => checker.getStringType(), number: () => checker.getNumberType(), boolean: () => checker.getBooleanType(), bigint: () => checker.getBigIntType(), symbol: () => checker.getESSymbolType(), undefined: () => checker.getUndefinedType() })[kind](), undefined, isNone)),
    literalsAsKinds: (type) => wrapType(contain(() => checker.getBaseTypeOfLiteralType(unwrapType(type)), undefined, isNone)),
    baseConstraint: (type) => {
      const parameter = unwrapType(type)
      if (!has(view(parameter).flags, TypeFlags.TypeParameter)) return undefined
      return wrapType(contain(() => (checker.getConstraintOfTypeParameter(parameter as TypeParameter) === undefined ? undefined : checker.getBaseConstraintOfType(parameter)), undefined, MAY_BE_NONE))
    },

    nodeText: (node) => contain(() => node.getText(), "", isNone),
    parentOf: (node) => contain(() => node.parent, undefined, (parent) => parent === undefined && node.kind !== SyntaxKind.SourceFile),
    sourceFileOf: (node) => contain(() => node.getSourceFile(), undefined, isNone),
    declaresConstraint: (type) => {
      const parameter = unwrapType(type)
      if (!has(view(parameter).flags, TypeFlags.TypeParameter)) return undefined
      return contain<boolean | undefined>(() => {
        const symbol = view(parameter).getSymbol()
        const declaration = symbol === undefined ? undefined : (symView(symbol).declarations[0]?.resolve() as TypeParameterDeclaration | undefined)
        return declaration === undefined ? undefined : declaration.constraint !== undefined
      }, undefined, isNone)
    },
    typeParameterDefault: (typeParameter) => contain(() => (typeParameter as TypeParameterDeclaration).defaultType, undefined, MAY_BE_NONE),
    typeArgumentsOf: (ref, call) => {
      const resolved = unwrapSignature(ref)
      const declared = contain(() => resolved.getTarget() ?? resolved, undefined, isNone)
      const own = declared === undefined ? [] : contain(() => declared.getTypeParameters(), [], MAY_BE_NONE)
      if (declared === undefined || own.length === 0) return []
      const found = new Map<number, Type>()
      const ownIds = new Set(own.map((parameter) => parameter.id))
      // An explicit type argument is the instantiation, whatever the parameter types say.
      const written = call === undefined ? undefined : contain(() => (call as CallExpression).typeArguments, undefined, MAY_BE_NONE)
      written?.forEach((node, i) => {
        const parameter = own[i]
        const argument = parameter === undefined ? undefined : contain(() => checker.getTypeFromTypeNode(node), undefined, isNone)
        if (parameter !== undefined && argument !== undefined) found.set(parameter.id, argument)
      })
      // A match below the member a union has left is LOOSE (`T | undefined` against `Len | undefined` says `Len`, yet `T` may be
      // `Len | undefined`): any exact match of the same type parameter replaces it; the first match of each kind is kept.
      const loose = new Set<number>()
      const seen = new Set<string>()
      const match = (d: Type, i: Type, depth: number, inUnion = false): void => {
        if (d.id === i.id || depth > MATCH_DEPTH || seen.has(`${d.id}:${i.id}:${inUnion}`)) return
        seen.add(`${d.id}:${i.id}:${inUnion}`)
        if (ownIds.has(d.id)) {
          if (found.has(d.id) && (inUnion || !loose.has(d.id))) return
          found.set(d.id, i)
          if (inUnion) loose.add(d.id)
          else loose.delete(d.id)
          return
        }
        const dv = view(d)
        if (has(dv.flags, TypeFlags.Union)) {
          // The members the two share are not where the type parameter is; the one declared member left stands for what is left.
          const declaredParts = given(dv.getTypes())
          const resolvedParts = has(view(i).flags, TypeFlags.Union) ? given(view(i).getTypes()) : [i]
          const shared = new Set(declaredParts.map((part) => part.id).filter((id) => resolvedParts.some((part) => part.id === id)))
          const declaredLeft = declaredParts.filter((part) => !shared.has(part.id))
          const resolvedLeft = resolvedParts.filter((part) => !shared.has(part.id))
          if (declaredLeft.length === 1 && resolvedLeft.length === 1) match(declaredLeft[0] as Type, resolvedLeft[0] as Type, depth + 1, true)
          return
        }
        if (isReference(d) && isReference(i)) {
          if (view(d).getTarget?.()?.id !== view(i).getTarget?.()?.id) return
          const declaredArgs = checker.getTypeArguments(d as never)
          const resolvedArgs = checker.getTypeArguments(i as never)
          if (declaredArgs.length !== resolvedArgs.length) return
          declaredArgs.forEach((arg, k) => match(arg, resolvedArgs[k] as Type, depth + 1, inUnion))
          return
        }
        if (!has(dv.flags, TypeFlags.Object) || !has(dv.objectFlags ?? 0, ObjectFlags.Anonymous) || !has(view(i).flags, TypeFlags.Object)) return
        for (const kind of [SignatureKind.Call, SignatureKind.Construct]) {
          const declaredSignatures = checker.getSignaturesOfType(d, kind)
          const resolvedSignatures = checker.getSignaturesOfType(i, kind)
          if (declaredSignatures.length !== resolvedSignatures.length) continue
          declaredSignatures.forEach((signature, k) => matchSignatures(signature, resolvedSignatures[k] as Signature, depth + 1, inUnion))
        }
        for (const property of checker.getPropertiesOfType(d)) {
          const twin = checker.getPropertyOfType(i, property.name)
          if (twin !== undefined) match(given(checker.getTypeOfSymbol(property)), given(checker.getTypeOfSymbol(twin)), depth + 1, inUnion)
        }
      }
      const matchSignatures = (d: Signature, i: Signature, depth: number, inUnion = false): void => {
        const count = Math.min(d.getParameters().length, i.getParameters().length)
        for (let k = 0; k < count; k++) {
          match(given(checker.getParameterType(d, k)), given(checker.getParameterType(i, k)), depth, inUnion)
        }
        match(given(checker.getReturnTypeOfSignature(d)), given(checker.getReturnTypeOfSignature(i)), depth, inUnion)
      }
      contain(() => matchSignatures(declared, resolved, 0), undefined, MAY_BE_NONE)
      return own.map((parameter) => ({ parameter: wrapType(parameter), argument: wrapType(found.get(parameter.id)) }))
    },
    mentionsTypeParameter: (ref, parameters) => {
      const ids = new Set(parameters.map((parameter) => unwrapType(parameter).id))
      const seen = new Set<number>()
      const UNRESOLVED = TypeFlags.Conditional | TypeFlags.IndexedAccess | TypeFlags.Index | TypeFlags.TemplateLiteral | TypeFlags.StringMapping | TypeFlags.Substitution
      const mentions = (type: Type, depth: number): boolean => {
        if (ids.has(type.id)) return true
        if (depth > MATCH_DEPTH) return true
        if (seen.has(type.id)) return false
        seen.add(type.id)
        const v = view(type)
        if (has(v.flags, UNRESOLVED)) return true
        if (has(v.flags, TypeFlags.Union) || has(v.flags, TypeFlags.Intersection)) return given(v.getTypes()).some((part) => mentions(part, depth + 1))
        if (!has(v.flags, TypeFlags.Object)) return false
        if (has(v.objectFlags ?? 0, ObjectFlags.Mapped)) return true
        if (isReference(type)) return checker.getTypeArguments(type as never).some((arg) => mentions(arg, depth + 1))
        if (!has(v.objectFlags ?? 0, ObjectFlags.Anonymous)) return false
        const signatures = [...checker.getSignaturesOfType(type, SignatureKind.Call), ...checker.getSignaturesOfType(type, SignatureKind.Construct)]
        const inSignature = (signature: Signature): boolean =>
          signature.getParameters().some((_, k) => mentions(given(checker.getParameterType(signature, k)), depth + 1)) || mentions(given(checker.getReturnTypeOfSignature(signature)), depth + 1)
        if (signatures.some(inSignature)) return true
        if (checker.getPropertiesOfType(type).some((property) => mentions(given(checker.getTypeOfSymbol(property)), depth + 1))) return true
        return checker.getIndexInfosOfType(type).some((info) => mentions(info.valueType, depth + 1))
      }
      return contain<boolean | undefined>(() => mentions(unwrapType(ref), 0), undefined, isNone)
    },
  }
  adapters.set(checker, adapter)
  return adapter
}

/** AST `NodeFlags` decode of a `VariableDeclarationList` (not a checker query; lives here with every other flag decode). */
export function bindingKind(declarationList: Node): BindingKind {
  const flags = (declarationList as VariableDeclarationList).flags
  const using = (flags & NodeFlags.Using) !== 0
  const constant = (flags & NodeFlags.Const) !== 0
  if (using) return constant ? "awaitUsing" : "using"
  if (constant) return "const"
  if ((flags & NodeFlags.Let) !== 0) return "let"
  return "var"
}

/** A project the TypeScript API opened: its program, the checker adapter over its checker, and its root file names. The raw project, snapshot and checker never leave this module. */
export interface OpenedProject {
  readonly program: Program
  readonly adapter: CheckerAdapter
  readonly rootFiles: ReadonlyArray<string>
  /** What each import of a file means, in the order of the text (`import`, `export … from`, `import()`, an import type);
   * `undefined` when the program does not hold the file. `file` is the file itself, for a caller that has it. */
  importTargets(fileName: string, file?: SourceFile): ReadonlyArray<ImportTarget> | undefined
  /** What stands at each place of a file of the program, for its `adapter`. The syntax tree of the file is not fetched, which is most of the price of
   * a file (T-P6-779). `undefined`: the checker did not answer. */
  symbolsAtPlaces(fileName: string, positions: readonly number[]): ReadonlyArray<SymbolRef | undefined> | undefined
}

/** One import: its text, its place, and the file (or the ambient declarations) that the checker found; without `target` it found none. */
export interface ImportTarget {
  readonly text: string
  readonly pos: number
  readonly end: number
  readonly target?: string
  /** The checker read a file, and does not say which: a plain `require`, outside `const x = require(…)`. `declared`: its value has the
   * type that a declaration file gives. */
  readonly unnamed?: { readonly declared: boolean }
  /** What loads it: `import … from` and `export … from`, `import()`, `require`, or nothing, because only types are asked for. */
  readonly written: "static" | "dynamic" | "require" | "type"
  /** `with { type: "json" }` of an `import … from` or an `export … from`; a value that is no text is `undefined`. */
  readonly attributes: ReadonlyArray<{ readonly name: string; readonly value: string | undefined }>
}

/** A configuration that was read and not opened. */
export interface ParsedConfig {
  readonly options: CompilerOptions
  readonly fileNames: ReadonlyArray<string>
}

/** One live API session (valid inside `withApi`): it opens projects, each as an `OpenedProject`, and reads a configuration. */
export interface ApiSession {
  /** `undefined` when TypeScript opened no project for `tsconfig`. */
  openProject(tsconfig: string): OpenedProject | undefined
  /** Two projects that are compared; `undefined` when TypeScript did not open one of them. */
  openTwo(first: string, second: string): readonly [OpenedProject, OpenedProject] | undefined
  /** What `tsconfig` says, before any file that it lists is read; `undefined` when TypeScript cannot read it. */
  parseConfig(tsconfig: string): ParsedConfig | undefined
}

/** How much the checker's heap may grow, in percent of what is live, before Go's runtime cleans it again (Go's default is 100):
 * a higher value cleans less often, which costs memory and saves processor time. It changes no answer of the checker.
 *
 * Measured with TypeScript 7.0.2 (T-P6-389, 2026-12-26; TSIR identical in every run). Processor time of the checker per file of
 * `fixtures/apps`, each value against 100 on the same file in turn, and the mean peak memory of the checker for the program of
 * `scale-sweep.test.ts` that needs the most by default, 20,000 interfaces with a literal each:
 *
 *   | value | processor time | peak memory      | readings of the peak |
 *   | 100   |                | 534 MiB          | 14                   |
 *   | 200   | 12.3 % less    | 758 MiB (+ 42 %) | 10                   |
 *   | 250   | 15.0 % less    | 816 MiB (+ 53 %) | 14                   |
 *
 * The processor times are six rounds over the files: 11.2 to 13.5 % less at 200, 13.1 to 16.9 % at 250. A peak depends on when
 * a cleaning falls; the 95 % interval of the + 53 % is + 44 to + 62. The highest peak of a fixture goes from 278 to 356 MiB.
 *
 * 400 saves about 20 % (a smaller sample: three rounds, one reading of the peak) and is not used: many checkers run side by
 * side, and it takes nearly twice the memory for a large program. A caller with little memory sets `GOGC`. */
const CHECKER_GOGC = "250"

/** The one part of node's `process` this module uses. Declared here, so that this file compiles without the stubs of another package. */
declare const process: { readonly env: Record<string, string | undefined> }

/** What this module asks of a checker process. */
export type CheckerProcess = Pick<API, "updateSnapshot" | "parseConfigFile" | "clearSourceFileCache" | "close"> & Echoing

/** The client of an `API`, which its types keep private: `echo` gives back the text it is asked with, `child` is the process. */
interface Echoing {
  readonly client: { echo(text: string): string; readonly channel?: { readonly child?: { kill?: (signal?: string) => boolean } } }
}

/** The checker process ended before its work was done. No answer of the run counts, so no declaration is refused for it (T-P6-578). */
export class CheckerEndedError extends Error {
  override readonly name = "CheckerEndedError"
  constructor(cause: unknown) {
    super("the TypeScript process was ended from outside, ran out of memory, or crashed; run it again. If it says so again, TypeScript itself fails on this project", { cause })
  }
}

let echoes = 0

/** Throws {@link CheckerEndedError} unless the process still answers. Asked after the last answer that a run uses.
 *
 * On SIGTERM and SIGINT the process sets a mark, which cancels the work in hand, and still answers as if nothing had happened: a
 * type error is missing, or there is one that does not exist (TypeScript 7.0.2). It looks at the mark before it reads a question, so at
 * most one answer after it is wrong, and that one is its last. When this question is answered, every answer before it was given
 * without the mark. The text is new each time: no earlier answer is this one. */
function assertStillRuns(api: CheckerProcess): void {
  const text = `ts-lean ${++echoes}`
  let answer: string
  try {
    answer = api.client.echo(text)
  } catch (error) {
    throw new CheckerEndedError(error)
  }
  if (answer !== text) throw new CheckerEndedError(new Error(`asked for ${JSON.stringify(text)}, the process answered ${JSON.stringify(answer)}`))
}

/** Test seam (T-P6-383): what starts a checker for a directory; it is handed the start of the product. The panic sweeps give one
 * process to many extractions of one project (`test/support/kept-checker.ts`). Only the start is replaced: opening the project and
 * closing the checker stay the code below, in every run. Production never sets it. */
let checkerStart: ((cwd: string, start: () => CheckerProcess) => CheckerProcess) | undefined
export function startCheckersWith(start: typeof checkerStart): void {
  checkerStart = start
}

const newChecker = (cwd: string): CheckerProcess => {
  const start = (): CheckerProcess => new API({ cwd }) as unknown as CheckerProcess
  return checkerStart === undefined ? start() : checkerStart(cwd, start)
}

/** The program of the installed compiler, which the API starts for itself. It is the one of the package `typescript` that is imported here. */
export function compilerProgram(): string {
  const { platform, arch } = process as unknown as { readonly platform: string; readonly arch: string }
  const typescript = createRequire(import.meta.url).resolve("typescript/package.json")
  // The package gives no other file of its own by name.
  const program = createRequire(typescript).resolve(`@typescript/typescript-${platform}-${arch}/package.json`)
  return program.replace(/package\.json$/, platform === "win32" ? "lib/tsc.exe" : "lib/tsc")
}

/** Start the checker process with {@link CHECKER_GOGC}, unless the caller has set `GOGC` (an empty value included). The API has
 * no option for the environment of the process, which is copied from ours inside the constructor: the variable is set for that
 * one synchronous call only, and removed also when the start throws. */
function startChecker(cwd: string): CheckerProcess
function startChecker<A>(cwd: string, start: (cwd: string) => A): A
function startChecker(cwd: string, start: (cwd: string) => CheckerProcess = newChecker): CheckerProcess {
  if (process.env.GOGC !== undefined) return start(cwd)
  process.env.GOGC = CHECKER_GOGC
  try {
    return start(cwd)
  } finally {
    delete process.env.GOGC
  }
}

/** The file system with these files, by their path, instead of what is there. */
const overlay = (files: ReadonlyMap<string, string>): FileSystem => ({
  readFile: (name) => files.get(name),
  fileExists: (name) => (files.has(name) ? true : undefined),
})

/** The attributes of the import or the export whose text is `text`. */
function attributesOf(text: Node): ImportTarget["attributes"] {
  const { attributes } = text.parent as Node & { readonly attributes?: Node & { readonly attributes?: ReadonlyArray<ImportAttribute> } }
  return (attributes?.attributes ?? []).map(({ name, value }) => ({ name: name.text, value: isStringLiteral(value) ? value.text : undefined }))
}

/** What the text of an import stands in. */
function writtenAs(text: Node): ImportTarget["written"] {
  const at = text.parent as Node & { readonly isTypeOnly?: boolean; readonly importClause?: { readonly phaseModifier?: SyntaxKind; readonly isTypeOnly?: boolean }; readonly expression?: Node }
  switch (at.kind) {
    case SyntaxKind.ImportDeclaration: return at.importClause?.isTypeOnly === true || at.importClause?.phaseModifier === SyntaxKind.TypeKeyword ? "type" : "static"
    case SyntaxKind.ExportDeclaration: return at.isTypeOnly === true ? "type" : "static"
    case SyntaxKind.ExternalModuleReference: return (at.parent as Node & { readonly isTypeOnly?: boolean }).isTypeOnly === true ? "type" : "require"
    case SyntaxKind.CallExpression: return at.expression?.kind === SyntaxKind.ImportKeyword ? "dynamic" : "require"
    case SyntaxKind.LiteralType: return "type"
    default: return "static"
  }
}

function openedProject(project: Project): OpenedProject {
  // Where the file system does not tell the cases apart, a declaration has its path in lower case.
  let names: ReadonlyMap<string, string> | undefined
  const nameOf = (path: string): string => {
    names ??= new Map(project.program.getSourceFileNames().flatMap((name) => [[name.toLowerCase(), name], [name, name]] as const))
    return names.get(path) ?? path
  }
  return {
    program: project.program,
    adapter: checkerAdapter(project.checker),
    rootFiles: project.rootFiles,
    symbolsAtPlaces: (fileName, positions) => (positions.length === 0 ? [] : contain(() => oneForEach(positions, (all) => project.checker.getSymbolAtPosition(fileName, all), (one) => project.checker.getSymbolAtPosition(fileName, [one])[0]), undefined, isNone))?.map((symbol) => wrapSymbol(symbol)),
    importTargets(fileName, file = project.program.getSourceFile(fileName)) {
      if (file === undefined) return undefined
      const imports = [...file.imports]
      const symbols = imports.length === 0 ? [] : oneForEach(imports, (all) => project.checker.getSymbolAtLocation(all), (one) => project.checker.getSymbolAtLocation([one])[0])
      return imports.map((node, index): ImportTarget => {
        const written = writtenAs(node)
        // The checker gives a plain `require("./a.cjs")` no symbol. Its type does not name the file either: a.cjs can hand on another module.
        const call = written === "require" && symbols[index] === undefined && node.parent.kind === SyntaxKind.CallExpression ? node.parent : undefined
        const typed = call === undefined ? [] : (project.checker.getTypeAtLocation(call)?.getSymbol()?.declarations ?? [])
        const unnamed = call === undefined ? undefined : { declared: typed.length > 0 && typed.every(({ path }) => /\.d\.(?:[^/]+\.)?[cm]?ts$/.test(path)) }
        const declarations = symbols[index]?.declarations ?? []
        // An augmentation of the module declares it too, from another file.
        const module = declarations.find((declaration) => declaration.kind === SyntaxKind.SourceFile)
        const target = module !== undefined ? nameOf(module.path) : declarations.map((declaration) => declaration.path).join(", ")
        return { text: (node as Node & { readonly text: string }).text, pos: node.getStart(file), end: node.end, ...(target === "" ? {} : { target }), ...(unnamed === undefined ? {} : { unnamed }), written, attributes: attributesOf(node) }
      })
    },
  }
}

/** Run one synchronous unit of checker work and release tsgo on every exit path. Throws {@link CheckerEndedError}, whatever `use` made of it, when the process was ended meanwhile. With `inMemory` the checker sees these files, by their path, instead of what is there. The callback receives an `ApiSession`, never the raw `API`, so no raw checker is reachable outside this module. */
export function withApi<A>(cwd: string, use: (session: ApiSession) => A, inMemory?: ReadonlyMap<string, string>): A {
  // Files in memory: of a project with references, and of one that silences errors. No test replaces the start of these checkers.
  const api = inMemory === undefined ? startChecker(cwd) : startChecker(cwd, (at): CheckerProcess => new API({ cwd: at, fs: overlay(inMemory) }) as unknown as CheckerProcess)
  try {
    return use({
      openProject(tsconfig) {
        const snapshot = api.updateSnapshot({ openProjects: [tsconfig] })
        const project = snapshot.getProject(tsconfig) ?? snapshot.getProjects()[0]
        if (project === undefined) return undefined
        return openedProject(project)
      },
      openTwo(first, second) {
        const snapshot = api.updateSnapshot({ openProjects: [first, second] })
        const [one, two] = [snapshot.getProject(first), snapshot.getProject(second)]
        return one === undefined || two === undefined ? undefined : [openedProject(one), openedProject(two)]
      },
      parseConfig: (tsconfig) => contain(() => api.parseConfigFile(tsconfig), undefined, isNone),
    })
  } finally {
    // Also after an error of `use`: a wrong answer can refuse a project that is right.
    endAfter(api)
  }
}

/** Closes the process with SIGKILL (T-P6-602).
 *
 * `close` of the package closes the input of the process, on which it ends, and sends SIGTERM right after that. When the process sees the
 * signal first, it writes `context canceled` to our stderr (TypeScript 7.0.2). Nothing can be written on SIGKILL, and it also ends a process that
 * hangs. No answer is lost: {@link assertStillRuns} had the last one. The signal stays inside `close`, which first lets the process release its
 * snapshots. A client without this `child` is closed as the package does it. */
function closeNow(api: CheckerProcess): void {
  const child = api.client.channel?.child
  const kill = child?.kill
  if (child === undefined || kill === undefined) return api.close()
  child.kill = () => kill.call(child, "SIGKILL") // over the method of its class, which is there again after `delete`
  try {
    api.close()
  } finally {
    delete child.kill
  }
}

/** Ends the process, after {@link assertStillRuns}. */
function endAfter(api: CheckerProcess): void {
  let ended: unknown
  try {
    assertStillRuns(api)
  } catch (error) {
    ended = error
  }
  try {
    closeNow(api)
  } catch (error) {
    // An ended process does not answer that it is released.
    ended ??= new CheckerEndedError(error)
  }
  if (ended !== undefined) throw ended
}

import type { Diagnostic } from "@ts-lean/tsir"
import type { Node } from "../tsapi.ts"
import type { TypeFacts } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import type { TypeMapContext } from "./context.ts"
import { findNode } from "@ts-lean/tsir"

export const TYPE_CODES = {
  // The one code of the statement block a TYPE can be refused with: a function type whose rest parameter is a tuple
  // (T-P0-67). Same title and hint as the registry row (`diagnostics.ts`).
  "TSL-E230": {
    title: "This statement form is outside the verified subset",
    hint: "Restructure with the supported statement forms (let/const, if, switch, loops, try).",
  },
  "TSL-E100": {
    title: "A value typed `any` cannot be verified",
    hint: "Replace `any` with the concrete type the value carries.",
  },
  "TSL-E101": {
    title: "A value typed `unknown` is used other than by an inspection",
    hint: "Inspect the value (`typeof`, `Array.isArray`, `=== null`, `Object.hasOwn`/`keys`/`values`) or narrow it to a concrete type before any other use.",
  },
  "TSL-E102": {
    title: "A symbol-typed value is outside the verified subset",
    hint: "Use a string or numeric representation instead of `symbol`.",
  },
  "TSL-E103": {
    title: "The union is not discriminated",
    hint: "Give every member the same string-literal tag property (prefer `_tag`).",
  },
  "TSL-E104": {
    title: "Index signatures are outside `Record<string, V>`",
    hint: "Use an explicit interface, or `Record<string, V>` with a mappable value type.",
  },
  "TSL-E105": {
    title: "This conditional type does not resolve to a supported shape",
    hint: "Replace the conditional with the concrete type each branch produces.",
  },
  "TSL-E106": {
    title: "This mapped type does not resolve to a supported shape",
    hint: "Write the mapped-out object type explicitly.",
  },
  "TSL-E107": {
    title: "Class types are outside the verified subset",
    hint: "Use an interface plus plain functions instead of a class.",
  },
  "TSL-E108": {
    title: "This intersection is not a merge of object types",
    hint: "Merge the fields into one interface, or drop the non-object member.",
  },
  "TSL-E109": {
    title: "A type recursing through Map or Set breaks positivity",
    hint: "Recursion must go through a named interface, array or option.",
  },
  "TSL-E110": {
    title: "String-mapped types are outside the verified subset",
    hint: "Use `string` or a string-literal union instead.",
  },
  "TSL-E111": {
    title: "This type parameter is not instantiated",
    hint: "Supply type arguments so the checker sees a concrete type.",
  },
  "TSL-E112": {
    title: "This generic instantiation is outside the verified subset",
    hint: "Use one of the supported generic types (Array, Map, Set, Record) or register the library model.",
  },
  "TSL-E113": {
    title: "A map key or set element must be a string, a number or a boolean",
    hint: "Use `string`, `number`, `boolean` or a string-literal union as the key or element type.",
  },
  "TSL-E114": {
    title: "Enums with non-string members are outside the verified subset",
    hint: "Use a string enum (`enum X { A = \"a\" }`) or a string-literal union.",
  },
  "TSL-E115": {
    title: "Tuples with rest or optional members are outside the verified subset",
    hint: "Use a fully specified fixed-length tuple, or an array.",
  },
  "TSL-E116": {
    title: "This type reference does not resolve to a declared type",
    hint: "Declare the type in a project file included by the tsconfig.",
  },
  "TSL-E117": {
    title: "This union mixes literal and object members",
    hint: "Split the union: object members become a discriminated union, literals stay separate.",
  },
  "TSL-E118": {
    title: "This type nests deeper than the mapper supports",
    hint: "Name intermediate types with interfaces or type aliases.",
  },
  "TSL-E119": { title: "Reserved.", hint: "Do not emit." },
  "TSL-E120": { title: "Reserved.", hint: "Do not emit." },
  "TSL-E123": {
    title: "A type with null or undefined beneath the null or undefined of another type is outside the verified subset",
    hint: "Use `T | undefined` or `T | null` with a `T` that has neither: the model has no place for a second null or undefined beneath the first.",
  },
} as const

export type TypeDiagnosticCode = keyof typeof TYPE_CODES

/** The registered title and hint of a type-block code, for a diagnostic another pass builds with it (the `unknown` use
 * check, T-P0-45). */
export function typeCodeText(code: TypeDiagnosticCode): { readonly title: string; readonly hint: string } {
  return TYPE_CODES[code]
}

/** Where the `any` of a TSL-E100 refusal comes from (ADR-EL-006 clause (d), T-P6-04): never a reason to admit it, only
 * what the message names, so the census separates a written `any` from an untyped JavaScript binding.
 * - `explicit`: an `any` type node written in TypeScript at the mapped site (an annotation, a field, a return type);
 * - `jsdoc`: a JSDoc `*` or `any` in a JavaScript file (the checker reparses it into the site's annotation);
 * - `declarationFile`: the value read or called is declared only in declaration files (`JSON.parse`, `new Map()`); the
 *   mapper never maps a site inside a declaration file (it lowers project modules only);
 * - `implicit`: a JavaScript parameter with no annotation (under `checkJs` and `noImplicitAny` this is TS7006, so no
 *   admitted project reaches the mapper with it; a JavaScript file that nobody checked refuses the project, TSL-E007);
 * - `implicitVariable`: a variable declared with neither a type nor an initializer (`let y`), in TypeScript or
 *   JavaScript: its declared type is the checker's evolving `any`, which `noImplicitAny` admits when every use is typed;
 * - `indirect`: no `any` is written at the site; it is reached through another declaration (an inferred type, a
 *   type reference whose declaration holds it);
 * - `error`: the checker's error type (an unresolved name, a compiler-only intrinsic), which carries the `any` bit. */
export type AnyOrigin = "explicit" | "jsdoc" | "declarationFile" | "implicit" | "implicitVariable" | "indirect" | "error"

/** The detail of the TSL-E100 message per origin: the census construct key (no " (", ": ", "; " or " — " inside). */
export const ANY_ORIGIN_TEXT: Readonly<Record<AnyOrigin, string>> = {
  explicit: "explicit `any`",
  jsdoc: "`any` written in JSDoc",
  declarationFile: "`any` from a declaration file",
  implicit: "implicit `any` of an untyped JavaScript binding",
  implicitVariable: "implicit `any` of a variable declared without a type or an initializer",
  indirect: "`any` reached through another declaration",
  error: "the checker's error type",
}

const DECLARATION_FILE = /\.d\.(?:[^./]+\.)?[cm]?ts$/
const JAVASCRIPT_FILE = /\.[cm]?jsx?$/

/** The binding kinds whose annotation (`type`) is the written type of the value at their name. */
const ANNOTATED_BINDINGS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Parameter,
  SyntaxKind.VariableDeclaration,
  SyntaxKind.PropertySignature,
  SyntaxKind.PropertyDeclaration,
])

/** The function-likes whose annotation (`type`) is their written return type. */
const FUNCTION_LIKES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.FunctionExpression,
  SyntaxKind.ArrowFunction,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.MethodSignature,
  SyntaxKind.GetAccessor,
])

/** The value expressions whose `any` may come from the declaration of the name they read or call. */
const VALUE_EXPRESSIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Identifier,
  SyntaxKind.PropertyAccessExpression,
  SyntaxKind.ElementAccessExpression,
  SyntaxKind.CallExpression,
  SyntaxKind.NewExpression,
])

/** An `any` written as a type: the keyword, or JSDoc's `*`, anywhere under `node`. */
function writesAny(node: Node): boolean {
  if (node.kind === SyntaxKind.AnyKeyword || node.kind === SyntaxKind.JSDocAllType) return true
  let found = false
  node.forEachChild((child) => {
    if (!found && writesAny(child)) found = true
    return found ? true : undefined
  })
  return found
}

/** Classify the `any` (or error type) `facts` describes at `at`. Syntax, plus one symbol read for a value expression:
 * the origin names where the `any` is visible from the site; it never changes the refusal. */
export function anyOrigin(ctx: TypeMapContext, facts: TypeFacts, at: Node): AnyOrigin {
  if (!facts.has("any")) return "error"
  const adapter = ctx.adapter
  const fileName = (certain(() => adapter.sourceFileOf(at)) ?? ctx.sourceFile).fileName
  const javaScript = JAVASCRIPT_FILE.test(fileName)
  const written: AnyOrigin = javaScript ? "jsdoc" : "explicit"
  // A binding (the declaration, or its name) or a function-like (its return): the annotation, or none.
  const parent = at.kind === SyntaxKind.Identifier ? certain(() => adapter.parentOf(at)) : undefined
  const binding = ANNOTATED_BINDINGS.has(at.kind) || FUNCTION_LIKES.has(at.kind)
    ? at
    : parent !== undefined && ANNOTATED_BINDINGS.has(parent.kind) && (parent as { readonly name?: Node }).name === at
      ? parent
      : undefined
  if (binding !== undefined) {
    const annotation = (binding as { readonly type?: Node }).type
    if (annotation !== undefined) return writesAny(annotation) ? written : "indirect"
    // An untyped JavaScript parameter; a variable with nothing to infer from (`let y`, the evolving `any`).
    if (javaScript && binding.kind === SyntaxKind.Parameter) return "implicit"
    const initializer = (binding as { readonly initializer?: Node }).initializer
    return binding.kind === SyntaxKind.VariableDeclaration && initializer === undefined ? "implicitVariable" : "indirect"
  }
  // A value expression: a callee or a name declared only in declaration files.
  if (VALUE_EXPRESSIONS.has(at.kind)) {
    const named = at.kind === SyntaxKind.CallExpression || at.kind === SyntaxKind.NewExpression ? (at as { readonly expression?: Node }).expression : at
    const symbol = named === undefined ? undefined : certain(() => adapter.symbolAt(named))
    const paths = symbol === undefined ? [] : adapter.declarationPaths(symbol)
    return paths.length > 0 && paths.every((path) => DECLARATION_FILE.test(path)) ? "declarationFile" : "indirect"
  }
  // A type node, or a type declaration whose member the mapper refused at the declaration (a field typed `any`): the
  // `any` it writes.
  return writesAny(at) ? written : "indirect"
}

export function typeDiagnostic(
  ctx: TypeMapContext,
  code: TypeDiagnosticCode,
  at: Node,
  detail: string,
): Diagnostic {
  const registered = TYPE_CODES[code]
  const start = at.getStart(ctx.sourceFile)
  const position = ctx.sourceFile.getLineAndCharacterOfPosition(start)
  const root = ctx.repoRoot.endsWith("/") ? ctx.repoRoot : `${ctx.repoRoot}/`
  const file = ctx.sourceFile.fileName.startsWith(root)
    ? ctx.sourceFile.fileName.slice(root.length)
    : ctx.sourceFile.fileName
  return {
    code,
    category: "error",
    message: detail === "" ? registered.title : `${registered.title}: ${detail}`,
    span: {
      file,
      start,
      end: at.getEnd(),
      line: position.line + 1,
      column: position.character + 1,
    },
    hint: registered.hint,
  }
}

export const isDiagnostic = <T>(value: T | Diagnostic): value is Diagnostic =>
  (value as Diagnostic).code !== undefined

/** A type-mapper diagnostic embedded where a `TsirType` belongs. `typeAt`
 * casts `mapType`'s diagnostic result to a type, so an unmappable type
 * (`never[]`, an untagged union) can ride into the IR unnoticed. Anything
 * lowered must be free of these: the front-end refuses, it never emits a
 * diagnostic-shaped type (KPI TSL-S1). Returns the first one, in key order. */
export const findEmbeddedDiagnostic = (value: unknown): Diagnostic | undefined =>
  findNode(value, (node) => node["category"] === "error" && typeof node["code"] === "string" && typeof node["message"] === "string") as unknown as Diagnostic | undefined

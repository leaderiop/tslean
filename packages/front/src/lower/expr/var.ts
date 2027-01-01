import { isUnknownType } from "@ts-lean/tsir"
import { crossAwaitStateRefusal } from "../../adapters/async.ts"
import { lowerTagReference, refuseEffectName } from "../../adapters/effect.ts"
import { isEsLibraryPath } from "../../origin.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { typeDiagnostic } from "../../types/codes.ts"
import { carrierNameType, elementNameType, isPartName, isTextName, localOf, namesFunction, refuseExpr, resolveModuleDecl } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { refuseElementName, useTakesAbsent } from "./absentable.ts"
import { libConst, libConstOf } from "./lib-const.ts"
import { ctxSpan, deferredType, refuseType, typeAt, typeAtHandle } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { declaredTypeOf, unknownReadType, withoutLostNils } from "./narrowing.ts"
import { wholeAtOpenRecord } from "./open-record.ts"
import { withOwnParameters } from "./own-parameters.ts"
import { provenPresent } from "./present.ts"
import { shorthandOf } from "./syntax.ts"
import { MAYBE_TEXT, withItsTexts } from "./unknown-elements.ts"

/* Names. */

/** The kinds of a type that admits a value which is not there. */
const NILS: ReadonlySet<string> = new Set(["option", "undef", "null"])

export function lowerIdentifier(ctx: LowerContext, node: Node): Lowered {
  const text = (node as unknown as { text?: string }).text ?? ""
  // At a shorthand property `{ name }` the checker's symbol at the name is the
  // PROPERTY; the value it reads is the shorthand's value symbol.
  const shorthand = shorthandOf(node)
  if (text === "eval") return refuseExpr(ctx, "TSL-E209", node, "eval")
  if (text === "arguments") return refuseExpr(ctx, "TSL-E210", node, "the `arguments` object")
  // A Context.Service tag: a port read under `yield*`, a refusal elsewhere
  // (Effect adapter, EL-COMP-011 §5, T-P5-02).
  const tag = lowerTagReference(ctx, node)
  if (tag !== undefined) return tag
  // A module-level declaration is named by its symbol (through imports,
  // aliases and re-exports), never by the identifier's text.
  const declId = resolveModuleDecl(ctx, node, shorthand)
  if (declId !== undefined) {
    // A module-level mutable binding is shared state across an `await` (T-P5-05: TSL-E308).
    const shared = crossAwaitStateRefusal(ctx, node)
    if (shared !== undefined) return shared
    const type = withOwnParameters(ctx, node, wholeAtOpenRecord(ctx, node, deferredType(typeAt(ctx, node))), shorthand)
    // `const d: F | undefined = (n) => …` is a function, and a read of it has the function's type (T-P6-353): the place it lands at,
    // a test and a call take a function that is there. TypeScript types the read as the optional value where no test came before it, and
    // as `undefined` behind a test that says it is not there: nothing true can be said of that place, as of one of type `never`.
    const absentable = NILS.has(type.k) && namesFunction(ctx, node, shorthand)
    if (absentable && type.k !== "option") {
      return refuseType(ctx, { refusal: typeDiagnostic(ctx.types, "TSL-E116", node, `\`${text}\` is a function, read where its type says that it is not there`) })
    }
    return { k: "var", ref: declId, type: absentable && type.k === "option" ? type.some : type, span: ctxSpan(ctx, node) }
  }
  const local = localOf(ctx, node, shorthand)
  if (local !== undefined) {
    // A name bound to an index read with `noUncheckedIndexedAccess` off (T-P6-90): the checker types every read of it as
    // the element, which is evidence only where the program tested that the name is not `undefined`.
    const held = elementNameType(ctx, local)
    if (held !== undefined && !provenPresent(ctx, node, local)) {
      return useTakesAbsent(ctx, node) ? { k: "var", ref: local, type: held, span: ctxSpan(ctx, node) } : refuseElementName(ctx, node)
    }
    const typed = typeAt(ctx, node)
    // Flow narrowing can leave a type with no TSIR shape (`T & {}` after
    // `x === undefined` on a `T`, `string & { … }` after a type predicate). Narrowing is not modelled (the frontier
    // report records it), so the reference keeps its DECLARED type, without the nils that are gone (T-P6-253).
    // A reference with no mappable declared type either (`unknown`) keeps
    // the deferred refusal: `typeof x === "…"` tests are legal over it, and
    // the function-level guard in `lowerFunctionLike` refuses any function
    // that still carries one.
    // A local the lowering bound to an `unknown` value or to a list of them holds that, whatever the checker inferred for it.
    const declared = carrierNameType(ctx, local) ?? declaredTypeOf(ctx, node, shorthand)
    // A local declared `unknown` read where the checker narrowed it (T-P0-45): at the kind the narrowing proved, which
    // the translator extracts by a match on the carrier's constructor.
    if (declared !== undefined && isUnknownType(declared)) {
      const read = unknownReadType(ctx, node, typed)
      return "code" in read ? read : { k: "var", ref: local, type: read, span: ctxSpan(ctx, node) }
    }
    if (isPartName(ctx, local) && "type" in typed && typed.type.k === "str" && useTakesAbsent(ctx, node)) return { k: "var", ref: local, type: MAYBE_TEXT, span: ctxSpan(ctx, node) }
    const type = "type" in typed ? ((isTextName(ctx, local) ? withItsTexts(ctx, typed.type) : undefined) ?? typed.type) : declared === undefined ? deferredType(typed) : withoutLostNils(ctx, declared, typeAtHandle(ctx, node))
    return { k: "var", ref: local, type: withOwnParameters(ctx, node, wholeAtOpenRecord(ctx, node, type), shorthand), span: ctxSpan(ctx, node) }
  }
  const model = libConstOf(ctx, text, node)
  if (model !== undefined) return libConst(ctx, node, model)
  return refuseEffectName(ctx, node, shorthand) ?? refuseExpr(ctx, "TSL-E213", node, unresolvedDetail(ctx, node, shorthand, `identifier ${text}`))
}

/** The files of TypeScript's library that declare what a browser or Windows provides (`console`), and not the language. */
const HOST_LIBRARY = /\/lib\.(?:dom|webworker|scripthost)\.[^/]*$/i

/** Why a reference resolves to nothing the program holds: an ambient value
 * (declared in a `.d.ts` or with `declare`: the library or the host provides it, its value is
 * not in the program), the global object, the content of a JSON file, a local outside its TSIR scope (a binding read from
 * another `case`, or in its own initializer), or none of these. */
export function unresolvedDetail(ctx: LowerContext, node: Node, shorthand: Node | undefined, what: string): string {
  const at = shorthand === undefined ? certain(() => ctx.adapter.symbolAt(node)) : certain(() => ctx.adapter.shorthandValueSymbol(shorthand))
  const symbol = at === undefined ? undefined : certain(() => ctx.adapter.canonicalSymbol(at))
  const paths = symbol === undefined ? [] : ctx.adapter.declarationPaths(symbol)
  if (paths.length > 0 && paths.every((path) => path.endsWith(".d.ts"))) {
    if (paths.some((path) => isEsLibraryPath(path) && !HOST_LIBRARY.test(path))) return `${what} names an ambient declaration of the standard library: the model does not have it`
    return `${what} names an ambient declaration (a .d.ts value the host provides): its value is not in the program`
  }
  if (symbol !== undefined && paths.length === 0 && ctx.adapter.symbolName(symbol) === "globalThis") return `${what} is the global object: the model has none, so name the value itself`
  if (paths.some((path) => path.endsWith(".json"))) return `${what} names the content of a JSON file: the model does not read it, so write it as a \`const\` of a module`
  const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
  // Declaration paths are the checker's canonical (case-folded) spelling.
  if (declaration !== undefined && certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.toLowerCase() === ctx.sf.fileName.toLowerCase()) {
    const local =
      declaration.kind === SyntaxKind.Parameter ||
      declaration.kind === SyntaxKind.BindingElement ||
      (declaration.kind === SyntaxKind.VariableDeclaration && declaration.parent?.parent?.parent?.kind !== SyntaxKind.SourceFile)
    if (local) return `${what} names a local outside the scope its lowered binding has (read in its own initializer, or from another switch case)`
  }
  return `${what} does not resolve to a local or a collected declaration`
}

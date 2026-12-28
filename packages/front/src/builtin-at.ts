import { GLOBAL_OWNER, builtinRefOfOrigin, builtinRow } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { isEsLibraryPath, resolveOrigin } from "./origin.ts"
import { SyntaxKind, certain } from "./tsapi.ts"
import type { CheckerAdapter, Node, Program, SymbolRef } from "./tsapi.ts"

/** The built-in of the ES library that the callee `node` names, in whatever way it is written: a global (`String`, `Map`), `a.b`,
 * `a?.b`, `a["b"]`, `a[k]` where the caller says the `key` that `k` is, the parentheses and the casts around it skipped (T-P6-321). `undefined`: it is not known to be one. The name may
 * be the program's, a package's or the host's, a key the code computes, a member of `any`, or a local that holds a built-in. A
 * reader has to take `undefined` for a function that can do anything. The checker says what the type of the receiver declares;
 * whether the value comes from elsewhere is the reader's to ask.
 *
 * Not for a member that code takes as a value (`const { assign } = Object`): there `undefined` means the opposite. Of a callee nobody
 * knows, anything has to be expected; of a taken member nobody knows (`const { x } = o`), the program's own is the usual case, and
 * to count it as a write would doubt constants that hold. The scan of `module-init.ts` judges a taken member by its name. */
export function builtinAt(adapter: CheckerAdapter, program: Program, node: Node, key?: string): BuiltinRef | undefined {
  const at = unwrapped(node)
  if (at.kind === SyntaxKind.Identifier) return globalAt(adapter, at)
  const member = memberAt(adapter, at, key)
  if (member === undefined || !ofLibrary(adapter, member)) return undefined
  const origin = resolveOrigin(adapter, program, at, at.kind === SyntaxKind.PropertyAccessExpression ? undefined : member)
  const ref = origin === undefined ? undefined : builtinRefOfOrigin(origin)
  if (ref === undefined || isListed(ref)) return ref
  // `Array["from"]`: the origin of a member that is read by a key does not say that it is a static one; the type that declares it does.
  const fixed: BuiltinRef = { ...ref, placement: "static" }
  return ref.spelledOwner.endsWith("Constructor") && isListed(fixed) ? fixed : undefined
}

/** A global: a function (`parseInt`, `String`), or a class that is no function of its own (`Map`). */
function globalAt(adapter: CheckerAdapter, name: Node): BuiltinRef | undefined {
  const symbol = certain(() => adapter.symbolAt(name))
  const target = symbol === undefined ? undefined : certain(() => adapter.canonicalSymbol(symbol))
  if (target === undefined) return undefined
  // An interface that a file of the program adds to the name leaves the value the library's.
  const values = certain(() => adapter.declarationsOf(target)).filter((d) => d.kind !== SyntaxKind.InterfaceDeclaration)
  if (values.length === 0 || !values.every((d) => isEsLibraryPath((certain(() => adapter.sourceFileOf(d)) as { readonly fileName: string } | undefined)?.fileName ?? ""))) return undefined
  const text = adapter.symbolName(target)
  const called: BuiltinRef = { owner: GLOBAL_OWNER, member: text, placement: "static", spelledOwner: GLOBAL_OWNER, readonlyView: false }
  const constructed: BuiltinRef = { owner: text, member: "constructor", placement: "constructor", spelledOwner: text, readonlyView: false }
  return [called, constructed].find(isListed)
}

function memberAt(adapter: CheckerAdapter, access: Node, known: string | undefined): SymbolRef | undefined {
  if (access.kind === SyntaxKind.PropertyAccessExpression) return certain(() => adapter.symbolAt((access as unknown as { readonly name: Node }).name))
  if (access.kind !== SyntaxKind.ElementAccessExpression) return undefined
  const view = access as unknown as { readonly expression: Node; readonly argumentExpression: Node }
  const written = unwrapped(view.argumentExpression)
  const key = written.kind === SyntaxKind.StringLiteral || written.kind === SyntaxKind.NoSubstitutionTemplateLiteral ? (written as unknown as { readonly text: string }).text : known
  if (key === undefined) return undefined
  const type = certain(() => adapter.typeAt(view.expression))
  const present = type === undefined ? undefined : certain(() => adapter.nonNullable(type))
  return present === undefined ? undefined : certain(() => adapter.propertyNamed(present, key))
}

/** Every declaration is the library's: a member of a union can be the library's on one side and the program's on the other. */
function ofLibrary(adapter: CheckerAdapter, symbol: SymbolRef): boolean {
  const paths = adapter.declarationPaths(symbol)
  return paths.length > 0 && paths.every(isEsLibraryPath)
}

/** The catalogue has a row for it: somebody has read what it does. */
const isListed = (ref: BuiltinRef): boolean => builtinRow(ref).facts.choosesThisAt !== "unlisted"

function unwrapped(node: Node): Node {
  switch (node.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.AsExpression:
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.TypeAssertionExpression:
    case SyntaxKind.NonNullExpression:
      return unwrapped((node as unknown as { readonly expression: Node }).expression)
    default:
      return node
  }
}

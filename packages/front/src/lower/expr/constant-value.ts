import { quoted } from "../../form-names.ts"
import { distinctValues, logicValues, type Diagnostic } from "@ts-lean/tsir"
import { SyntaxKind, bindingKind, certain } from "../../tsapi.ts"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../../tsapi.ts"
import { assignedIdentifiers } from "../../ownership/captures.ts"
import { exactStringLiteralOf } from "../../types.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { exactLiteralText, staticPropertyKey } from "../../literal-text.ts"
import { OBJECT_LITERAL_EXPRESSION, PROPERTY_ASSIGNMENT, SHORTHAND_PROPERTY_ASSIGNMENT, stripValueWrappers } from "./syntax.ts"

/* The value the program fixes for a key, a name or a member: literals, `const` bindings, object literals. */

/** What reads a value out of the source. `unwritten`: a member of an object is no value the program fixes, for code that asks what is
 * written while a module loads: the object may be written before the read. */
export interface ValueContext {
  readonly adapter: CheckerAdapter
  readonly unwritten?: true
}

const sourceFileOf = (ctx: ValueContext, node: Node): SourceFile | undefined => certain(() => ctx.adapter.sourceFileOf(node))

/** The number whose text `key` is (`"0"`, `"-1"`): JavaScript makes a text of every key (ECMA-262 ToPropertyKey), so `xs["0"]` is
 * `xs[0]`. `undefined` for any other text (`"length"`, `"01"`), which names a member. */
export function numberOfKey(key: string): number | undefined {
  const value = Number(key)
  return Number.isFinite(value) && String(value) === key ? value : undefined
}

/** The members of the key's checker type when it is a union of string or number literal types (one literal counts),
 * each with its exact value (a number is its property key `Number::toString`, as ToPropertyKey does); otherwise
 * why not. */
export function literalUnionMembers(ctx: LowerContext, keyNode: Node): (string | number)[] | string {
  const type = certain(() => ctx.adapter.typeAt(keyNode))
  if (type === undefined) return "a key without a checker type"
  const members: (string | number)[] = []
  for (const part of certain(() => ctx.adapter.unionParts(type)) ?? [type]) {
    if (certain(() => ctx.adapter.stringLiteralText(part)) !== undefined) {
      const exact = exactStringLiteralOf(ctx.types, part)
      if (exact === undefined) return "a string literal member whose exact code units are unknown (U+FFFD)"
      members.push(exact)
      continue
    }
    const value = certain(() => ctx.adapter.literalValue(part))
    if (typeof value !== "number") return `a member \`${certain(() => ctx.adapter.typeText(part, keyNode)) ?? "?"}\` that is not a string or number literal`
    members.push(value)
  }
  return members
}

/** The key JavaScript gives an object-literal property name (T-P2-50): a
 * static name's key (`staticPropertyKey`: an identifier, a string literal's
 * exact value, a canonical numeric literal), and a COMPUTED name's key is its
 * expression's VALUE (`literalKeyOf`), never its text — `{ [p]: 1 }` with
 * `const p = "q"` has the key `q`. Anything else is refused, located. */
export function objectKey(ctx: LowerContext, nameNode: Node): string | Diagnostic {
  if (nameNode.kind === SyntaxKind.ComputedPropertyName) {
    return literalKeyOf(ctx, (nameNode as unknown as { readonly expression: Node }).expression, "computed property name")
  }
  const key = staticPropertyKey(ctx.sf, nameNode)
  if (key !== undefined) return key
  return refuseExpr(
    ctx,
    "TSL-E214",
    nameNode,
    nameNode.kind === SyntaxKind.NumericLiteral
      ? "numeric property name whose JavaScript key (the value's Number::toString) is not the checker's name for it"
      : `the property name ${quoted(ctx.sf, nameNode)}, which has no fixed key here`,
  )
}

/** The property key a key EXPRESSION (a computed name `[e]`, an element
 * access `o[e]`) denotes: the VALUE the expression evaluates to, never its
 * text — computed from the source (`constantKeyValue`: literals, and the
 * constants the expression reads, followed to their initializers) and then
 * checked against the checker's type, which must be that one string or number
 * literal (`exactStringLiteralOf` for a string, T-P2-48; `Number::toString`
 * for a number, as ToPropertyKey does). The type alone is not the value: an
 * assertion, an `any` or an ambient declaration upstream (`const k = s as
 * "q"`, `const k: "q" = JSON.parse(…)`, `declare const k: "q"`) makes it
 * claim a key the program never computes, and a key read from the type alone
 * would not depend on the declaration it names (a refused `k` would not
 * refuse its reader, TSL-E217). A key the constants do not fix (a parameter,
 * a `let`, a call, a getter, a union), or whose value the type disagrees
 * with, is refused, located at the key expression. */
export function literalKeyOf(ctx: LowerContext, expression: Node, what: string, alsoAdmitted = ""): string | Diagnostic {
  const computed = constantKeyValue(ctx, expression, 0)
  if (typeof computed === "object") {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value is not fixed by the program's constants: ${computed.why} — a key must be a literal, a \`const\` with such an initializer, an enum member, a member of a \`const\` object literal, or a template of these${alsoAdmitted}`)
  }
  const type = certain(() => ctx.adapter.typeAt(expression))
  // The checker's own literal (a string with a lone surrogate arrives lossy as U+FFFD: checked below).
  const literal = type === undefined ? undefined : (certain(() => ctx.adapter.stringLiteralText(type)) ?? certain(() => ctx.adapter.literalValue(type)))
  if (typeof computed === "number") {
    if (literal !== computed) {
      return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value ${String(computed)} is not its checker type's one literal (an assertion or a widening between them)`)
    }
    return String(computed)
  }
  if (typeof literal !== "string") {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value ${JSON.stringify(computed)} is not its checker type's one string literal (an assertion or a widening between them)`)
  }
  const exact = exactStringLiteralOf(ctx.types, type!)
  if (exact === undefined) {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose string type holds U+FFFD, which the checker also reports for a lone surrogate, and no source literal spells it, so its exact code units are unknown`)
  }
  if (exact !== computed) {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value ${JSON.stringify(computed)} is not its checker type's literal ${JSON.stringify(exact)} (an assertion claims a value the program does not compute)`)
  }
  return computed
}

/** Why a key expression's value is not a program constant. */
export interface NotConstant {
  readonly why: string
}

const KEY_DEPTH = 64

/** The value a key expression evaluates to when the program fixes it without
 * running code: a string literal (its exact source value), a numeric literal
 * (optionally signed), a template of such values, an identifier naming a
 * non-ambient `const` with an initializer (followed, across modules), an enum
 * member of a non-ambient enum, or a member read of a non-ambient `const`
 * object literal's plain property; under parentheses, `satisfies`, `as`, `<T>`
 * and `!`, which never change a value at run time. Anything else — a
 * parameter, a `let`, a call, an accessor, a spread, an optional chain — is
 * not a constant. */
export function constantKeyValue(ctx: ValueContext, expression: Node, depth: number): string | number | NotConstant {
  if (depth > KEY_DEPTH) return { why: "the constants it reads nest too deeply" }
  const node = stripValueWrappers(expression)
  switch (node.kind) {
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral: {
      const sf = sourceFileOf(ctx, node)
      return sf === undefined ? { why: "a literal whose source file is unknown" } : exactLiteralText(sf, node)
    }
    case SyntaxKind.NumericLiteral: {
      const text = (node as unknown as { readonly text?: unknown }).text
      return typeof text === "string" ? Number(text) : { why: "a numeric literal without text" }
    }
    case SyntaxKind.PrefixUnaryExpression: {
      const view = node as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
      const operand = stripValueWrappers(view.operand)
      if (operand.kind !== SyntaxKind.NumericLiteral || (view.operator !== SyntaxKind.MinusToken && view.operator !== SyntaxKind.PlusToken)) {
        return { why: "a unary operation other than a sign on a numeric literal" }
      }
      const value = constantKeyValue(ctx, operand, depth + 1)
      if (typeof value !== "number") return typeof value === "object" ? value : { why: "a signed non-number" }
      return view.operator === SyntaxKind.MinusToken ? -value : value
    }
    case SyntaxKind.TemplateExpression: {
      const view = node as unknown as { readonly head: Node; readonly templateSpans: readonly { readonly expression: Node; readonly literal: Node }[] }
      const sf = sourceFileOf(ctx, node)
      if (sf === undefined) return { why: "a template whose source file is unknown" }
      let out = exactLiteralText(sf, view.head)
      for (const span of view.templateSpans) {
        const value = constantKeyValue(ctx, span.expression, depth + 1)
        if (typeof value === "object") return value
        out += String(value) + exactLiteralText(sf, span.literal)
      }
      return out
    }
    case SyntaxKind.Identifier:
      return valueOfSymbol(ctx, node, certain(() => ctx.adapter.symbolAt(node)), depth)
    case SyntaxKind.PropertyAccessExpression: {
      const view = node as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
      if (view.questionDotToken !== undefined) return { why: "an optional chain" }
      // A namespace import's member (`KM.K`) or an enum member (`E.A`) is a
      // declaration of its own; any other member is a property of an object.
      const symbol = certain(() => ctx.adapter.symbolAt(view.name))
      const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
      if (declaration !== undefined && (declaration.kind === SyntaxKind.EnumMember || declaration.kind === SyntaxKind.VariableDeclaration)) {
        return ctx.unwritten === true && declaration.kind === SyntaxKind.EnumMember ? { why: "a member of an object that may be written" } : valueOfSymbol(ctx, node, symbol, depth)
      }
      if (ctx.unwritten === true) return { why: "a member of an object that may be written" }
      const init = objectMemberInitializer(ctx, node, depth)
      return "why" in init ? init : constantKeyValue(ctx, init.node, depth + 1)
    }
    default:
      return { why: "an expression that may run code or read a value the program does not fix" }
  }
}

/** A value an expression can be known to have. */
export type KnownValue = string | number | boolean | null | undefined
type KnownValues = readonly KnownValue[] | NotConstant

/** Each value `expression` can have, by what the program writes: one {@link constantKeyValue} fixes, `true`, `false`, `null`, `undefined`,
 * the sign of such a number, a member of a `const` object literal by its name or by a literal key, those of the sides of a conditional, an
 * `&&`, `||` or `??`, which is evaluated, and what a name is given that is given one value (a `const`, or a local `let` that nothing
 * writes again). Whoever needs the value of an expression asks here, never the type: an assertion or a type predicate gives a literal
 * type to any value (T-P6-407). The same question on the TSIR is `writtenValues` of `@ts-lean/tsir`, which knows no member of an object.
 * What both know is the same (`known-values-agree.test.ts`). */
export function knownValues(ctx: ValueContext, expression: Node): KnownValues {
  // Each initializer is read once: names of names would take a time exponential in their number.
  const read = new Map<Node, KnownValues>()
  const given = (init: { readonly node: Node } | NotConstant): KnownValues => {
    if ("why" in init) return init
    if (!read.has(init.node)) {
      read.set(init.node, { why: "a constant that is read in its own initializer" })
      read.set(init.node, of(init.node))
    }
    return read.get(init.node)!
  }
  const of = (written: Node): KnownValues => {
    const node = stripValueWrappers(written)
    switch (node.kind) {
      case SyntaxKind.TrueKeyword:
        return [true]
      case SyntaxKind.FalseKeyword:
        return [false]
      case SyntaxKind.NullKeyword:
        return [null]
      case SyntaxKind.ConditionalExpression: {
        const view = node as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
        const [then, other] = [of(view.whenTrue), of(view.whenFalse)]
        return "why" in then ? then : "why" in other ? other : distinctValues([...then, ...other])
      }
      case SyntaxKind.BinaryExpression: {
        const view = node as unknown as { readonly left: Node; readonly operatorToken: Node; readonly right: Node }
        const op = LOGIC.get(view.operatorToken.kind)
        if (op === undefined) break
        const left = of(view.left)
        return "why" in left ? left : logicValues(op, left, () => of(view.right))
      }
      case SyntaxKind.PrefixUnaryExpression: {
        const view = node as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
        if (view.operator !== SyntaxKind.MinusToken && view.operator !== SyntaxKind.PlusToken) break
        const values = of(view.operand)
        if ("why" in values) return values
        const numbers = values.filter((value) => typeof value === "number")
        if (numbers.length !== values.length) return { why: "a signed non-number" }
        return view.operator === SyntaxKind.MinusToken ? numbers.map((value) => -value) : numbers
      }
      case SyntaxKind.Identifier: {
        const symbol = certain(() => ctx.adapter.symbolAt(node))
        if (textOfName(node) === "undefined" && (symbol === undefined || valueDeclarationOf(ctx, symbol) === undefined)) return [undefined]
        return given(unwrittenLetInitializerOf(ctx, symbol) ?? constInitializerOf(ctx, symbol))
      }
      case SyntaxKind.ElementAccessExpression:
        // `O["m"]` is `O.m`.
        if (ctx.unwritten !== true) return given(objectMemberInitializer(ctx, node, 0))
        break
      default:
        break
    }
    const value = constantKeyValue(ctx, node, 0)
    return typeof value === "object" ? value : [value]
  }
  return of(expression)
}

const LOGIC: ReadonlyMap<SyntaxKind, "and" | "or" | "nullish"> = new Map([[SyntaxKind.AmpersandAmpersandToken, "and"], [SyntaxKind.BarBarToken, "or"], [SyntaxKind.QuestionQuestionToken, "nullish"]])

const textOfName = (node: Node): string => (node as unknown as { readonly text: string }).text

/** The initializer of a `let` declared in a function that nothing writes again, for its VALUE only: what it holds may be written through
 * it (`o.f = v`), so it is not asked for an object. `undefined` for any other name. */
function unwrittenLetInitializerOf(ctx: ValueContext, symbol: SymbolRef | undefined): { readonly node: Node } | undefined {
  const declaration = symbol === undefined || ctx.unwritten === true ? undefined : valueDeclarationOf(ctx, symbol)
  if (declaration?.kind !== SyntaxKind.VariableDeclaration || declaration.parent === undefined || bindingKind(declaration.parent) !== "let") return undefined
  const { name, initializer } = declaration as unknown as { readonly name: Node; readonly initializer?: Node }
  return name.kind !== SyntaxKind.Identifier || initializer === undefined || isWrittenAgain(ctx, declaration, textOfName(name)) ? undefined : { node: initializer }
}

const writtenAgain = new WeakMap<Node, boolean>()

/** Does anything assign the variable `name` of `declaration`, closures included? Only its own file can. Asked once for each variable. */
function isWrittenAgain(ctx: ValueContext, declaration: Node, name: string): boolean {
  const known = writtenAgain.get(declaration)
  if (known !== undefined) return known
  const file = sourceFileOf(ctx, declaration)
  const written = file === undefined || assignedIdentifiers(file as never).some((target) => {
    const node = target as unknown as Node
    if (textOfName(node) !== name) return false
    const shorthand = node.parent?.kind === SHORTHAND_PROPERTY_ASSIGNMENT ? certain(() => ctx.adapter.shorthandValueSymbol(node.parent!)) : undefined
    const assigned = shorthand ?? certain(() => ctx.adapter.symbolAt(node))
    // A name that resolves to nothing may be this one.
    return assigned === undefined || valueDeclarationOf(ctx, assigned) === declaration
  })
  writtenAgain.set(declaration, written)
  return written
}

/** The declaration a value symbol names (through import aliases), when it is
 * in the program: `undefined` for an ambient one (a `.d.ts` file, or under a
 * `declare` modifier) — the host provides its value, the program does not. */
export function valueDeclarationOf(ctx: ValueContext, initial: SymbolRef): Node | undefined {
  const symbol = certain(() => ctx.adapter.canonicalSymbol(initial))
  const declaration = certain(() => ctx.adapter.primaryDeclaration(symbol))
  if (declaration === undefined || certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.endsWith(".d.ts") === true) return undefined
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) {
    const modifiers = (at as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
    if (modifiers.some((m) => m.kind === SyntaxKind.DeclareKeyword)) return undefined
  }
  return declaration
}

/** The value of the constant a reference (`ref`: an identifier or a member
 * read) names: a `const` declaration's initializer, or an enum member's
 * value. */
function valueOfSymbol(ctx: ValueContext, ref: Node, symbol: SymbolRef | undefined, depth: number): string | number | NotConstant {
  if (symbol === undefined) return { why: "a name that resolves to no declaration" }
  const declaration = valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return { why: "an ambient declaration (its value is the host's, not the program's)" }
  if (declaration.kind === SyntaxKind.EnumMember) {
    const init = (declaration as unknown as { readonly initializer?: Node }).initializer
    if (init !== undefined) return constantKeyValue(ctx, init, depth + 1)
    // An auto-numbered member: the checker's value is the one JavaScript's
    // enum object holds (the emitted enum assigns it).
    const type = certain(() => ctx.adapter.typeAt(ref))
    const value = type === undefined ? undefined : certain(() => ctx.adapter.literalValue(type))
    return typeof value === "number" ? value : { why: "an enum member without a constant value" }
  }
  const init = constInitializerOf(ctx, symbol)
  return "why" in init ? init : constantKeyValue(ctx, init.node, depth + 1)
}

/** The object literal a value expression denotes, when the program fixes it:
 * an object literal, a `const` whose initializer is one, or a plain property
 * of such an object holding one. */
function constantObjectLiteral(ctx: ValueContext, expression: Node, depth: number): { readonly node: Node } | NotConstant {
  if (depth > KEY_DEPTH) return { why: "the constants it reads nest too deeply" }
  const node = stripValueWrappers(expression)
  if (node.kind === OBJECT_LITERAL_EXPRESSION) return { node }
  if (node.kind === SyntaxKind.Identifier) {
    const init = constInitializerOf(ctx, certain(() => ctx.adapter.symbolAt(node)))
    return "why" in init ? init : constantObjectLiteral(ctx, init.node, depth + 1)
  }
  if (node.kind === SyntaxKind.PropertyAccessExpression) {
    // A namespace import's member (`KM.OBJ`) is a `const` of its own.
    const symbol = certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))
    const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
    const init = declaration?.kind === SyntaxKind.VariableDeclaration ? constInitializerOf(ctx, symbol) : objectMemberInitializer(ctx, node, depth)
    return "why" in init ? init : constantObjectLiteral(ctx, init.node, depth + 1)
  }
  return { why: "a member of a value that is not a `const` object literal" }
}

/** The initializer of the property a member read `o.m` reads, when `o` is a
 * constant object literal (`constantObjectLiteral`) holding exactly one plain
 * `m: e` (or shorthand `m`) and nothing that could supply or shadow `m`
 * otherwise (a spread, a computed name, a method or an accessor). */
function objectMemberInitializer(ctx: ValueContext, access: Node, depth: number): { readonly node: Node } | NotConstant {
  const view = access as unknown as { readonly expression: Node; readonly name?: Node; readonly argumentExpression?: Node; readonly questionDotToken?: unknown }
  if (view.questionDotToken !== undefined) return { why: "an optional chain" }
  const key = view.argumentExpression === undefined ? undefined : constantKeyValue(ctx, view.argumentExpression, depth + 1)
  if (typeof key === "object") return key
  if (key === undefined && view.name?.kind !== SyntaxKind.Identifier) return { why: "a private member" }
  const member = key === undefined ? textOfName(view.name!) : String(key)
  const object = constantObjectLiteral(ctx, view.expression, depth + 1)
  if ("why" in object) return object
  const sf = sourceFileOf(ctx, object.node)
  if (sf === undefined) return { why: "an object literal whose source file is unknown" }
  const found: Node[] = []
  let why: string | undefined
  for (const property of (object.node as unknown as { readonly properties: readonly Node[] }).properties) {
    if (property.kind !== PROPERTY_ASSIGNMENT && property.kind !== SHORTHAND_PROPERTY_ASSIGNMENT) {
      why = "a member of an object literal with a spread, a method or an accessor"
      continue
    }
    const kids: Node[] = []
    property.forEachChild((child: Node) => {
      kids.push(child)
    })
    const key = kids[0] === undefined ? undefined : staticPropertyKey(sf, kids[0])
    if (key === undefined) {
      why = "a member of an object literal with a computed or numeric name"
      continue
    }
    if (key !== member) continue
    if (property.kind === SHORTHAND_PROPERTY_ASSIGNMENT) {
      // `{ m }` reads the variable `m`: its initializer, when it is a `const`.
      const init = constInitializerOf(ctx, certain(() => ctx.adapter.shorthandValueSymbol(property)))
      if ("why" in init) return init
      found.push(init.node)
    } else if (kids.length >= 2) {
      found.push(kids[kids.length - 1]!)
    }
  }
  if (why !== undefined) return { why }
  if (found.length !== 1) return { why: `a member the object literal does not define exactly once (${found.length})` }
  return { node: found[0]! }
}

/** The initializer of the non-ambient `const` a value symbol names. */
export function constInitializerOf(ctx: ValueContext, symbol: SymbolRef | undefined): { readonly node: Node } | NotConstant {
  if (symbol === undefined) return { why: "a name that resolves to no declaration" }
  const declaration = valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return { why: "an ambient declaration (its value is the host's, not the program's)" }
  if (declaration.kind !== SyntaxKind.VariableDeclaration) return { why: "a name that is not a `const` or an enum member (a parameter, a function, a class…)" }
  const view = declaration as unknown as { readonly name: Node; readonly initializer?: Node }
  if (declaration.parent === undefined || bindingKind(declaration.parent) !== "const") return { why: "a variable that is not a `const` (its value can change)" }
  if (view.name.kind !== SyntaxKind.Identifier || view.initializer === undefined) return { why: "a `const` without an initializer of its own" }
  return { node: view.initializer }
}

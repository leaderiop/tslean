import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { decided, paren, raw } from "./leandoc.ts"
import type { LeanDoc, LeanTest } from "./leandoc.ts"
import { leanNumLiteral, print } from "./print.ts"
import type { DeclarationScope } from "./scope.ts"
import { typeText, typeTextKey } from "./shapes.ts"
import type { TypeDecls } from "./types.ts"

/* What the emission of an expression and of statements gives, and how its text is put together: terms, bindings, blocks. */

export interface Emission {
  /** Bindings preceding the value, in evaluation order (`let x ← e`). */
  readonly bindings: readonly string[]
  /** The final term. */
  readonly doc: LeanDoc
}

/** A test, emitted. */
export interface TestEmission extends Emission {
  readonly doc: LeanTest
}

export interface StmtEmission {
  /** `do`-block lines (already rendered text, LeanDoc-ready). */
  readonly lines: readonly string[]
}

/** What a consumer that reads a value in a shape of its own says about the conversion of its operand. */
export interface ConversionOverride {
  /** The type the consumer takes the operand at, instead of its site's target: `a ?? b` and `a || b` take their left
   * operand as the `Option` they unwrap themselves, at the payload type of the result. */
  readonly to?: TsirType
  /** The operand of an `assumeCast` (the assumption id `a:nonNull.N` of `x!`, `a:cast.N` of `x as T`): the one site where
   * `Option T` becomes `T`. */
  readonly assumed?: string
  /** Whether the target is the Lean type of the place the value lands in (a function value is then adapted to the
   * target's arity). Default: true. A library callee's argument is `false` (see {@link emitArgs}). */
  readonly calling?: boolean
  /** The consumer reads the operand where it is held (its truthiness, its nils, its `typeof` tag): an option of a union
   * the checker narrowed stays the option of the declared union, at {@link heldType} (T-P6-97). A read narrowed to a nil is
   * still checked ({@link narrowedPayload}): the consumer answers for the nil from the type (T-P6-191). */
  readonly held?: boolean
  /** The operand is the spread item of an array literal: a set, a map or a string lands as the array of what it gives when it is
   * iterated, and those are converted to the elements of the literal (`[...s, null]` holds options, T-P6-153, T-P6-426). */
  readonly listed?: boolean
  /** `false`: the value lands nowhere, and its consumer answers for what it takes of it. It reads one field, or the fields a spread
   * needs, from the record the value is stored as, and checks each itself ({@link storedReceiver}, {@link checkedTags}); or it is a `&&`,
   * which yields only what is falsy of its left operand, and no record is ({@link falsyLogic}); or it is a statement that drops
   * the value. Each asks itself that the branches of the value are one record, where it is one Lean value ({@link heldRecord}). Any
   * other value lands somewhere, at its own type when no place gives one, so a caller of {@link emitExpr} that says nothing gets the
   * check. */
  readonly lands?: false
  /** The consumer gives the operand no type ({@link emitOperand}). */
  readonly read?: boolean
  /** The value is given a name, which holds what the value is, at the type {@link namedType} says. */
  readonly named?: boolean
  /** The local the value is assigned to: it lands at the type the local holds ({@link assignedType}). */
  readonly local?: string
}

/** Lean type text under the enclosing function's error type. */
export const tyOf = (type: TsirType, ctx: DeclarationScope): string => typeText(type, { program: declsOf(ctx), names: ctx.lean, err: ctx.errName })

/** Have two types one Lean type text ({@link tyOf})? */
export const sameText = (a: TsirType, b: TsirType, ctx: DeclarationScope): boolean => {
  const key = (type: TsirType): string => typeTextKey(type, { decls: declsOf(ctx), names: ctx.lean, err: ctx.errName })
  return key(a) === key(b)
}

/** The type declarations of the whole program, by `t:` id. */
export const declsOf = (ctx: Pick<DeclarationScope, "program">): TypeDecls => ctx.program.facts.types

export const pure = (doc: LeanDoc): Emission => ({ bindings: [], doc })

export const render = (doc: LeanDoc): string => print(doc)

/** A term as an application argument. */
export const arg = (doc: LeanDoc): string => render(paren(doc))

/** `answer`, what a test of the value `value` of `operand` is written as. Where the type of the operand decides the test, the text of the
 * value is not in it: the operand is noted ({@link DeclarationScope.unread}), and it is no use of what the value is (`monotone.ts`). Its
 * bindings stay in the text. */
export function answering<E extends Emission>(operand: TsirExpr, value: Emission, answer: E, ctx: DeclarationScope): E {
  if (!mentions(render(answer.doc), render(value.doc))) ctx.unread.add(operand)
  return answer
}

/** Whether `text` has the term `term`, not as a part of a longer name. */
function mentions(text: string, term: string): boolean {
  for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1)) {
    if (!NAME_PART.test(text[at - 1] ?? "") && !NAME_PART.test(text[at + term.length] ?? "")) return true
  }
  return false
}
const NAME_PART = /[\p{L}\p{N}_.'!?]/u

/** A numeric literal as a `JsNum` term (lean/TsLean/Num.lean): an integral
 * value is `JsNum.int n` (decimal digits, so `1e21` is not printed as
 * `1e+21`); `NaN` / `±Infinity` are the constants `nan` / `posInf` / `negInf`;
 * any other (finite, non-integral) value is `JsNum.frac`, the model's
 * deliberately value-erased finite non-integer (operations that would need its
 * digits fail `nonIntegral` instead of computing a wrong number). `frac` is a
 * nullary constructor, so it is a complete term; it is parenthesised like the
 * other constructors so it is a valid application argument. */
export const numLit = (value: number): LeanDoc => raw(leanNumLiteral(value))

/** Indent every line of a (possibly multi-line) string block by `n` spaces. */
export function indentBlock(lines: readonly string[], n: number): readonly string[] {
  const pad = " ".repeat(n)
  return lines.flatMap((l) => l.split("\n")).map((l) => (l === "" ? l : `${pad}${l}`))
}

/** Bind `doc` to a fresh name: the binding text is `let <name> ← <doc>`.
 * `doc` may be empty, when the caller appends a multi-line right-hand side. */
export function bindMonadic(base: string, doc: string, ctx: DeclarationScope): { readonly binding: string; readonly name: string } {
  const name = ctx.names.fresh(base)
  return { binding: `let ${name} ← ${doc}`, name }
}

/** `if <test> then`: every `if` that is written as text, not as a {@link LeanDoc}, starts with it. */
export const ifThen = (test: LeanTest): string => `if ${render(test)} then`

/** `test` as the test of the `if` that `binding` names. Where the binding does not say its type (`let o ← if …`, whose branches make a
 * record or a list), Lean puts the `if` off, and then reads a bare `match` of truth values as a `Prop` it cannot decide
 * (`Decidable (match x with | 0 => False …)`, T-P6-399): the ascription keeps it the `Bool` it is. Any other test has its type from the
 * head of its term. */
function testOf(binding: string, test: LeanTest): LeanTest {
  const text = render(test)
  return text.startsWith("(match ") && /^let \S+ ← $/.test(binding) ? decided(raw(`(${text} : Bool)`)) : test
}

/** `let x ← if <test> then do … else do …` as relative-indented lines. */
export function conditionalBinding(bound: { readonly binding: string }, test: LeanTest, thenLines: readonly string[], elseLines: readonly string[]): readonly string[] {
  return [
    `${bound.binding}${ifThen(testOf(bound.binding, test))} do`,
    ...indentBlock(thenLines, 4),
    "  else do",
    ...indentBlock(elseLines, 4),
  ]
}

/** A record term `({ f := v, … } : T)` (or `({ base with f := v, … } : T)`), from the field assignments in order.
 * Lean reads the fields of a structure instance with `sepByIndent`: every field after the first must start at a
 * column at least the first field's. A multi-line value (a lambda's `do` block) ends on a line indented by its
 * position, so a field written after it parsed only when the literal's prefix happened to be short (T-OUT-14). When
 * a field other than the last is multi-line, the record is the constructor applied to named arguments,
 * `(.mk (f := v) … : T)`, whose arguments are not column-checked inside the parentheses; a structure update applies
 * one field per `with` layer (a field alone in its layer follows no other). Every other record keeps its text. */
export function recordTerm(fields: readonly { readonly name: string; readonly value: string }[], type: string, base?: string): string {
  const layout = fields.slice(0, -1).some((f) => f.value.includes("\n"))
  if (base === undefined) {
    if (layout) return `(.mk ${fields.map((f) => `(${f.name} := ${f.value})`).join(" ")} : ${type})`
    return `(${fields.length === 0 ? "{ }" : `{ ${fields.map((f) => `${f.name} := ${f.value}`).join(", ")} }`} : ${type})`
  }
  if (layout) return fields.reduce((acc, f) => `({ ${acc} with ${f.name} := ${f.value} } : ${type})`, base)
  return `({ ${base} with ${fields.map((f) => `${f.name} := ${f.value}`).join(", ")} } : ${type})`
}

/** `e` at the Lean type of `type`. */
export const ascribed = (e: Emission, type: TsirType, ctx: DeclarationScope): Emission => ({ bindings: e.bindings, doc: raw(`(${render(e.doc)} : ${tyOf(type, ctx)})`) })

export function renderDoc(doc: LeanDoc): string {
  return print(doc)
}

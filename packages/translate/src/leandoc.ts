/** The LeanDoc AST: a small, structured representation of the Lean output
 * the translator produces. The printer (`print.ts`) renders this AST to Lean
 * source text. The AST carries no TypeScript-semantics knowledge — it only
 * models Lean syntax shapes (CONVENTIONS §3: the printer is free of TS
 * semantics).
 *
 * Design for the 13 proof-port tasks behind this skeleton: every Lean construct
 * the translator emits has one AST node, and the printer handles precedence,
 * parenthesization and indentation mechanically. */

/** A Lean identifier, possibly qualified (`Foo.bar`) or escaped (`«...»`). */
export interface LeanIdent {
  readonly k: "ident"
  readonly parts: readonly string[]
}

/** A Lean literal: string (escaped), number, or boolean. */
export interface LeanLit {
  readonly k: "lit"
  readonly value: string | number | boolean
}

/** Application: `f a b c` (no parentheses around the whole application). */
export interface LeanApp {
  readonly k: "app"
  readonly head: LeanDoc
  readonly args: readonly LeanDoc[]
}

/** Infix operator: `a OP b` — parenthesized when nested inside a higher-precedence context. */
export interface LeanBinop {
  readonly k: "binop"
  readonly op: string
  readonly left: LeanDoc
  readonly right: LeanDoc
}

/** Lambda: `fun x y => body` */
export interface LeanLambda {
  readonly k: "lambda"
  readonly params: readonly string[]
  readonly body: LeanDoc
}

/** `let x := val; body` */
export interface LeanLet {
  readonly k: "let"
  readonly name: string
  readonly value: LeanDoc
  readonly body: LeanDoc
}

/** A `do` block: each statement printed on its own indented line. */
export interface LeanDo {
  readonly k: "do"
  readonly body: readonly LeanDoc[]
}

/** A `match` expression with patterns and arms. */
export interface LeanMatch {
  readonly k: "match"
  readonly subject: LeanDoc
  readonly arms: readonly { readonly pattern: string; readonly body: LeanDoc }[]
}

/** `if cond then thenExpr else elseExpr` */
export interface LeanIf {
  readonly k: "if"
  readonly cond: LeanDoc
  readonly thenExpr: LeanDoc
  readonly elseExpr: LeanDoc
}

/** A structure field projection: `e.field`; `field` is the name in the source (`names.ts#projName` spells it). */
export interface LeanProj {
  readonly k: "proj"
  readonly expr: LeanDoc
  readonly field: string
}

/** A parenthesized expression (explicit grouping). */
export interface LeanParen {
  readonly k: "paren"
  readonly inner: LeanDoc
}

/** A raw Lean text snippet (escape hatch for constructs without a dedicated node). */
export interface LeanRaw {
  readonly k: "raw"
  readonly text: string
}

export type LeanDoc =
  | LeanIdent
  | LeanLit
  | LeanApp
  | LeanBinop
  | LeanLambda
  | LeanLet
  | LeanDo
  | LeanMatch
  | LeanIf
  | LeanProj
  | LeanParen
  | LeanRaw

// -- constructors --

export const ident = (...parts: string[]): LeanIdent => ({ k: "ident", parts })
export const lit = (value: string | number | boolean): LeanLit => ({ k: "lit", value })
export const app = (head: LeanDoc, ...args: readonly LeanDoc[]): LeanApp => ({ k: "app", head, args })
export const binop = (op: string, left: LeanDoc, right: LeanDoc): LeanBinop => ({ k: "binop", op, left, right })
export const lambda = (params: readonly string[], body: LeanDoc): LeanLambda => ({ k: "lambda", params, body })
export const leanLet = (name: string, value: LeanDoc, body: LeanDoc): LeanLet => ({ k: "let", name, value, body })
export const leanDo = (body: readonly LeanDoc[]): LeanDo => ({ k: "do", body })
export const leanMatch = (subject: LeanDoc, arms: readonly { readonly pattern: string; readonly body: LeanDoc }[]): LeanMatch => ({ k: "match", subject, arms })
export const leanIf = (cond: LeanDoc, thenExpr: LeanDoc, elseExpr: LeanDoc): LeanIf => ({ k: "if", cond, thenExpr, elseExpr })
export const proj = (expr: LeanDoc, field: string): LeanProj => ({ k: "proj", expr, field })
export const paren = (inner: LeanDoc): LeanParen => ({ k: "paren", inner })
export const raw = (text: string): LeanRaw => ({ k: "raw", text })

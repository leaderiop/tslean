import type { TsirConst, TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { runConstant, show } from "../../../src/model-run.ts"
import { indexProgram } from "../../../src/program.ts"
import { functionOf, moduleOf } from "../../support/translate-one.ts"

/** TSIR built by hand for the in-process mutation tests of `src/model-run.ts` (T-P2-71). Every node sits at line 3,
 * column 7, so a located message ends in `at 3:7`. */

export const NUM: TsirType = { k: "num" }
export const BOOL: TsirType = { k: "bool" }
export const STR: TsirType = { k: "str" }
export const UNDEF: TsirType = { k: "undef" }
export const NULLT: TsirType = { k: "null" }
export const VOID: TsirType = { k: "void" }
export const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as TsirType
export const arrayT = (elem: TsirType = NUM): TsirType => ({ k: "array", elem, readonly: false }) as TsirType
export const PATH = "input.ts"
export const SPAN = { file: PATH, start: 0, end: 0, line: 3, column: 7 }
export const AT = "3:7"

export const at = (e: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...e }) as unknown as TsirExpr
export const lit = (value: number | string | boolean | null, type?: TsirType): TsirExpr =>
  at({ k: "lit", value }, type ?? (typeof value === "string" ? STR : typeof value === "boolean" ? BOOL : value === null ? NULLT : NUM))
export const big = (v: string): TsirExpr => at({ k: "lit", value: { bigint: v } }, { k: "bigint" } as TsirType)
/** `undefined`, as the library constant reads it. */
export const undef = (): TsirExpr => at({ k: "libConst", model: "lib:es/undefined#value" }, UNDEF)
export const num = (op: string, ...args: readonly TsirExpr[]): TsirExpr => at({ k: "num", op, args }, ["lt", "le", "gt", "ge", "eq", "ne"].includes(op) ? BOOL : NUM)
export const add = (a: TsirExpr, b: TsirExpr): TsirExpr => num("add", a, b)
export const one = (): TsirExpr => add(lit(0), lit(1))
export const eqOf = (l: TsirExpr, r: TsirExpr, negate = false): TsirExpr => at({ k: "eq", l, r, negate }, BOOL)
export const not = (arg: TsirExpr): TsirExpr => at({ k: "not", arg }, BOOL)
export const logic = (op: "and" | "or" | "nullish", l: TsirExpr, r: TsirExpr): TsirExpr => at({ k: "logic", op, l, r }, r.type)
export const cond = (test: TsirExpr, then: TsirExpr, otherwise: TsirExpr): TsirExpr => at({ k: "cond", test, then, else: otherwise }, then.type)
export const arrayOf = (...items: readonly TsirExpr[]): TsirExpr => at({ k: "array", items: items.map((value) => ({ k: "item", value })) }, arrayT())
export const spreadItems = (...items: readonly (TsirExpr | { readonly spread: TsirExpr })[]): TsirExpr =>
  at({ k: "array", items: items.map((i) => ("spread" in i ? { k: "spread", value: i.spread } : { k: "item", value: i })) }, arrayT())
/** The record types the tests of a file build, by their fields: {@link outcome} declares them, since the run asks the emission what is
 * claimed of a record, which reads its declaration (T-P6-232). */
const RECORDS = new Map<string, TsirTypeDecl>()
export const records = (): TsirTypeDecl[] => [...RECORDS.values()]
export const recordT = (fields: Readonly<Record<string, TsirType>>): TsirType => {
  const own = Object.entries(fields).map(([name, type]) => ({ name, type, optional: false }))
  const key = JSON.stringify(own)
  const name = `Rec${RECORDS.size}`
  const decl = RECORDS.get(key) ?? ({ k: "record", id: `t:${PATH}#${name}`, name, fields: own, exact: true } as unknown as TsirTypeDecl)
  RECORDS.set(key, decl)
  return { k: "ref", decl: decl.id } as TsirType
}
export const objectOf = (fields: Readonly<Record<string, TsirExpr>>): TsirExpr => {
  const type = recordT(Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, value.type]))) as Extract<TsirType, { readonly k: "ref" }>
  return at({ k: "object", decl: type.decl, fields: Object.entries(fields).map(([name, value]) => ({ name, value })) }, type)
}
export const field = (obj: TsirExpr, name: string, type: TsirType = NUM, optionalChain = false): TsirExpr => at({ k: "field", obj, name, optionalChain }, type)
export const index = (arr: TsirExpr, i: TsirExpr, type: TsirType = NUM): TsirExpr => at({ k: "index", arr, index: i }, type)
export const local = (name: string, type: TsirType = NUM): TsirExpr => at({ k: "var", ref: `l:${name}` }, type)
export const global = (name: string, type: TsirType = NUM): TsirExpr => at({ k: "var", ref: `v:${PATH}#${name}` }, type)
export const lambda = (params: readonly string[], body: TsirExpr | readonly TsirStmt[], result: TsirType = NUM): TsirExpr =>
  at({ k: "lambda", params: params.map((p) => ({ id: `l:${p}`, name: p, type: NUM })), body, captures: [] }, { k: "fn", params: params.map(() => NUM), result, throws: null } as TsirType)
export const call = (callee: string, ...args: readonly TsirExpr[]): TsirExpr => at({ k: "call", callee: callee.startsWith("l:") ? callee : `v:${PATH}#${callee}`, args })
export const libCall = (form: string | null, receiver: TsirExpr | null, ...args: readonly TsirExpr[]): TsirExpr =>
  at({ k: "libCall", model: `lib:es/test#${form}`, form, receiver, args })
export const typeTest = (op: string, arg: TsirExpr, value?: string): TsirExpr => at({ k: "typeTest", op, arg, ...(value === undefined ? {} : { value }) }, BOOL)

export const stmt = (s: Record<string, unknown>): TsirStmt => s as unknown as TsirStmt
export const ret = (value: TsirExpr | null): TsirStmt => stmt({ k: "return", value })
export const letOf = (name: string, init: TsirExpr | null, type: TsirType = init?.type ?? NUM): TsirStmt => stmt({ k: "let", id: `l:${name}`, name, type, mutable: true, init })
export const assignTo = (name: string, value: TsirExpr): TsirStmt => stmt({ k: "assign", target: { k: "local", local: `l:${name}` }, value })
export const exprStmt = (expr: TsirExpr): TsirStmt => stmt({ k: "expr", expr })
export const ifOf = (c: TsirExpr, then: readonly TsirStmt[], otherwise: readonly TsirStmt[] = []): TsirStmt => stmt({ k: "if", cond: c, then, else: otherwise })
export const forOf = (binding: string, iterable: TsirExpr, body: readonly TsirStmt[], label: string | null = null): TsirStmt => stmt({ k: "forOf", binding: `l:${binding}`, iterable, body, label })
export const brk = (label: string | null = null): TsirStmt => stmt({ k: "break", label })
export const cont = (label: string | null = null): TsirStmt => stmt({ k: "continue", label })

export const constOf = (name: string, value: TsirExpr, type: TsirType = value.type): TsirConst =>
  ({ id: `v:${PATH}#${name}`, name, exported: true, type, value, span: SPAN }) as unknown as TsirConst
export const fnOf = (name: string, body: readonly TsirStmt[], params: Readonly<Record<string, TsirType>> = {}, result: TsirType = NUM) => functionOf(PATH, name, { params, result, body })

export interface Parts {
  readonly functions?: ReturnType<typeof functionOf>[]
  readonly constants?: TsirConst[]
  readonly types?: TsirTypeDecl[]
}

/** The reference run of `value` as the initialiser of a constant `C`, as one line: its value when it completes (what the
 * run counts is `constant-kernel-budget.test.ts`'s),
 * `fails: <why>` or `undecided: <why>` otherwise. */
export function outcome(value: TsirExpr, parts: Parts = {}): string {
  const target = constOf("C", value)
  const mod = moduleOf(PATH, { types: [...records(), ...(parts.types ?? [])], functions: parts.functions ?? [], constants: [...(parts.constants ?? []), target] })
  const { verdict, value: v } = runConstant(target, indexProgram([mod]))
  return verdict.k === "completes" ? show(v!) : `${verdict.k}: ${verdict.why}`
}

/** The run of a function `f` holding `body`, called with no arguments. */
export const body = (stmts: readonly TsirStmt[], result: TsirType = NUM, parts: Parts = {}): string =>
  outcome({ ...call("f"), type: result } as TsirExpr, { ...parts, functions: [fnOf("f", stmts, {}, result), ...(parts.functions ?? [])] })

export const REASON = {
  unsafeNumber: "an integer beyond the safe range ±(2^53 - 1), where JavaScript would round",
  nonIntegral: "a non-integral number, with which the model does not compute",
  signOfZero: "a division by zero, whose result depends on the sign of a zero the model folds",
  unsupported: "an operation the model does not support",
} as const

/** The `fails` line of a model failure. */
export const fails = (what: string, reason: keyof typeof REASON, located = true): string => `fails: ${what} leaves the verified model: ${REASON[reason]}${located ? ` (at ${AT})` : ""}`

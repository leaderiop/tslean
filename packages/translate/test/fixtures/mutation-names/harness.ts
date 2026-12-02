import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"

/** Hand-built TSIR for the `mutation-names*` tests (T-P2-75): every node at one span, numbers only unless a test
 * says otherwise. Nothing here translates; the tests call the module under test. */

export const NUM: TsirType = { k: "num" }
export const BOOL: TsirType = { k: "bool" }
export const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }

export const e = (k: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...k }) as unknown as TsirExpr
export const lit = (value: number): TsirExpr => e({ k: "lit", value })
export const variable = (ref: string): TsirExpr => e({ k: "var", ref })
export const num = (op: string, ...args: TsirExpr[]): TsirExpr => e({ k: "num", op, args })
export const call = (callee: string, ...args: TsirExpr[]): TsirExpr => e({ k: "call", callee, args })

export const letStmt = (id: string, init: TsirExpr | null, mutable = false): TsirStmt =>
  ({ k: "let", id, name: id.slice(2).replace(/#\d+$/, ""), type: NUM, mutable, init }) as unknown as TsirStmt
export const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value }) as unknown as TsirStmt
export const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr }) as unknown as TsirStmt

export type TsirFn = TsirModule["functions"][number]
export type TsirConstDecl = TsirModule["constants"][number]

export function fn(path: string, name: string, params: readonly string[], body: readonly unknown[], mutatesParams: readonly string[] = []): TsirFn {
  return {
    id: `v:${path}#${name}`, name, exported: true, typeParams: [],
    params: params.map((p) => ({ id: p.startsWith("l:") ? p : `l:${p}`, name: p.replace(/^l:/, "").replace(/#\d+$/, ""), type: NUM })),
    result: NUM, throws: null,
    effects: { throws: false, mutatesParams, mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span: SPAN, specs: null,
  } as unknown as TsirFn
}
export const constant = (path: string, name: string, value: TsirExpr): TsirConstDecl =>
  ({ id: `v:${path}#${name}`, name, exported: true, type: NUM, value, span: SPAN }) as unknown as TsirConstDecl
export const mod = (path: string, parts: { functions?: readonly TsirFn[]; constants?: readonly TsirConstDecl[]; types?: readonly unknown[] } = {}): TsirModule =>
  ({ path, types: parts.types ?? [], functions: parts.functions ?? [], constants: parts.constants ?? [], externals: [], assumptions: [] }) as unknown as TsirModule
export const typeDecl = (k: string, id: string, extra: Record<string, unknown> = {}): TsirModule["types"][number] =>
  ({ k, id, name: id.slice(id.indexOf("#") + 1), ...(k === "record" ? { fields: [], exact: true } : {}), ...extra }) as unknown as TsirModule["types"][number]

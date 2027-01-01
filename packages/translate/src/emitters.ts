import { emitExpr } from "./expr.ts"
import { literalElements, literalTerm } from "./model-run.ts"
import type { Emitters } from "./scope.ts"
import { emitStmts } from "./stmt.ts"

/** The emitters every scope hands down ({@link Emitters}). The one place that knows them all: a module that emits a part of another kind
 * asks its scope and does not import this file. */
export const EMITTERS: Emitters = { expr: emitExpr, stmts: emitStmts, text: literalTerm, elements: literalElements }

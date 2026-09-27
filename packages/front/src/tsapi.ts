/**
 * The sole boundary around TypeScript 7's unstable JavaScript API.
 *
 * Keeping these imports here prevents the unstable surface from leaking into
 * the front-end. Extend this adapter only when a front-end task needs another
 * named API member.
 */
import { API } from "typescript/unstable/sync"

export { API, DiagnosticCategory, SymbolFlags, TypeFlags } from "typescript/unstable/sync"
export type {
  Checker,
  CompilerOptions,
  Diagnostic as TypeScriptDiagnostic,
  Program,
} from "typescript/unstable/sync"
export { SyntaxKind } from "typescript/unstable/ast"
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
} from "typescript/unstable/ast"
export { skipTrivia } from "typescript/unstable/ast/scanner"

/** Run one synchronous unit of checker work and release tsgo on every exit path. */
export function withApi<A>(cwd: string, use: (api: API) => A): A {
  const api = new API({ cwd })
  try {
    return use(api)
  } finally {
    api.close()
  }
}

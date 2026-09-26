/**
 * The sole boundary around TypeScript 7's unstable JavaScript API.
 *
 * Keeping these imports here prevents the unstable surface from leaking into
 * the front-end. Extend this adapter only when a front-end task needs another
 * named API member.
 */
export { API } from "typescript/unstable/sync"
export { SyntaxKind } from "typescript/unstable/ast"
export type { Node, SourceFile } from "typescript/unstable/ast"
export { skipTrivia } from "typescript/unstable/ast/scanner"

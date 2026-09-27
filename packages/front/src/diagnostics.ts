import type { Diagnostic } from "@ts-lean/tsir"

import { spanOf } from "./span.ts"
import type { Node, SourceFile } from "./tsapi.ts"

export const CODES = {
  "TSL-E001": {
    block: "loader",
    title: "Ill-typed file",
    hint: "Fix every error-category TypeScript diagnostic before extraction.",
  },
  "TSL-E002": {
    block: "loader",
    title: "Required compiler option missing",
    hint: "Enable strict and every required strictness option in tsconfig.json.",
  },
  "TSL-E003": {
    block: "loader",
    title: "Invalid TypeScript project configuration",
    hint: "Pass an existing, valid tsconfig.json file.",
  },
  "TSL-E004": {
    block: "loader",
    title: "File outside the project",
    hint: "Include the file in the selected TypeScript project or select its owning tsconfig.json.",
  },
  "TSL-E200": {
    block: "expr",
    title: "Loose equality is outside the verified subset",
    hint: "Use strict equality (`===` / `!==`).",
  },
  "TSL-E201": {
    block: "expr",
    title: "The `in` operator is outside the verified subset",
    hint: "Test the property with a record field access or `Object.hasOwn`.",
  },
  "TSL-E202": {
    block: "expr",
    title: "The `delete` operator is outside the verified subset",
    hint: "Rebuild the record without the field (spread the rest).",
  },
  "TSL-E203": {
    block: "expr",
    title: "The `void` operator is outside the verified subset",
    hint: "Use `undefined` directly.",
  },
  "TSL-E204": {
    block: "expr",
    title: "The comma operator is outside the verified subset",
    hint: "Split into separate statements.",
  },
  "TSL-E205": {
    block: "expr",
    title: "Constructor call is outside the registry",
    hint: "Only `new Map(...)` and `new Set(...)` are supported in v0.",
  },
  "TSL-E206": {
    block: "expr",
    title: "Tagged template literals are outside the verified subset",
    hint: "Use an untagged template literal or a function call.",
  },
  "TSL-E207": {
    block: "expr",
    title: "Object.is is outside the verified subset",
    hint: "Use strict equality; NaN comparisons go through the numeric model.",
  },
  "TSL-E208": {
    block: "expr",
    title: "Regular expressions are outside the verified subset",
    hint: "Use string methods (startsWith, endsWith, includes, indexOf).",
  },
  "TSL-E209": {
    block: "expr",
    title: "eval is outside the verified subset",
    hint: "Refactor to direct calls.",
  },
  "TSL-E210": {
    block: "expr",
    title: "The `arguments` object is outside the verified subset",
    hint: "Use a rest parameter (`...args: T[]`).",
  },
  "TSL-E211": {
    block: "expr",
    title: "`this` outside a method is outside the verified subset",
    hint: "Pass the receiver as an explicit parameter.",
  },
  "TSL-E212": {
    block: "expr",
    title: "`+` operand mix has no implicit coercion in v0",
    hint: "Make both operands numbers, or convert explicitly with String(...) or Number(...).",
  },
  "TSL-E213": {
    block: "expr",
    title: "Identifier does not resolve to a local or a collected declaration",
    hint: "Declare the value in the lowered function or at module level.",
  },
  "TSL-E214": {
    block: "expr",
    title: "This expression form is outside the verified subset",
    hint: "Restructure the expression with supported forms.",
  },
  "TSL-E215": {
    block: "expr",
    title: "Assignment expression reached the value lowering",
    hint: "Assignments lower at statement level (compound assignment desugars to assign + arithmetic).",
  },
} as const

export type DiagnosticCode = keyof typeof CODES

/** Build an error-category refusal using the centrally registered code text. */
export function refuse(
  code: DiagnosticCode,
  node: Node,
  sf: SourceFile,
  detail: string,
  repoRoot: string,
): Diagnostic {
  const registered = CODES[code]
  return {
    code,
    category: "error",
    message: detail === "" ? registered.title : `${registered.title}: ${detail}`,
    span: spanOf(node, sf, repoRoot),
    hint: registered.hint,
  }
}

/** Render the stable, grep-friendly CLI diagnostic prefix. */
export function format(diagnostic: Diagnostic): string {
  const { file, line, column } = diagnostic.span
  return `${file}:${line}:${column}: ${diagnostic.code} ${diagnostic.message}`
}

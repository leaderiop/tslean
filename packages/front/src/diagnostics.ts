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
} as const

export type DiagnosticCode = keyof typeof CODES

function containingDirectory(fileName: string): string {
  const file = fileName.replaceAll("\\", "/")
  const separator = file.lastIndexOf("/")
  return separator === -1 ? "." : file.slice(0, separator)
}

/** Build an error-category refusal using the centrally registered code text. */
export function refuse(
  code: DiagnosticCode,
  node: Node,
  sf: SourceFile,
  detail: string,
  repoRoot: string = containingDirectory(sf.fileName),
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

import type { SourceSpan } from "@ts-lean/tsir"

import type { Node, SourceFile } from "./tsapi.ts"

function slash(path: string): string {
  return path.replaceAll("\\", "/").replace(/\/{2,}/g, "/")
}

function withoutTrailingSlash(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path
}

function isAbsolute(path: string): boolean {
  return path.startsWith("/") || /^[A-Za-z]:\//.test(path)
}

/**
 * The repository-relative form of an absolute file name, or `undefined` when the file lies outside `repoRoot`
 * (the one rule `relativeFile` throws on, and the one the loader refuses a project for, TSL-E005). Windows-style
 * paths compare case-insensitively. A relative input has no root to be inside of: callers pass absolute names.
 */
export function relativeToRoot(fileName: string, repoRoot: string): string | undefined {
  const file = slash(fileName)
  const root = withoutTrailingSlash(slash(repoRoot))
  const insensitive = /^[A-Za-z]:\//.test(file) || /^[A-Za-z]:\//.test(root)
  const comparedFile = insensitive ? file.toLowerCase() : file
  const comparedRoot = insensitive ? root.toLowerCase() : root
  // The filesystem root ("/") already ends in the separator; every other root gets one.
  const prefix = comparedRoot.endsWith("/") ? comparedRoot : `${comparedRoot}/`
  const relative = comparedFile.startsWith(prefix) ? file.slice(prefix.length) : undefined
  return relative === "" ? undefined : relative
}

function relativeFile(fileName: string, repoRoot: string): string {
  const file = slash(fileName)

  if (!isAbsolute(file)) {
    if (file === "" || file.split("/").some((part) => part === "..")) {
      throw new Error(`ts-lean internal error: source file is not repository-relative: ${fileName}`)
    }
    return file.replace(/^\.\//, "")
  }

  // Invariant: the loader (project.ts) refuses a project whose source files leave the root (TSL-E005)
  // before any span is built, so no lowering code reaches this throw (project-outside-root.test.ts).
  const relative = relativeToRoot(fileName, repoRoot)
  if (relative === undefined) {
    throw new Error(`ts-lean internal error: source file is outside repository root: ${fileName}`)
  }
  return relative
}

/** Convert a native TypeScript node span to the stable TSIR source contract. */
export function spanOf(node: Node, sf: SourceFile, repoRoot: string): SourceSpan {
  // node.pos includes leading comments and whitespace; getStart is the first token.
  const start = node.getStart(sf)
  const position = sf.getLineAndCharacterOfPosition(start)
  return {
    file: relativeFile(sf.fileName, repoRoot),
    start,
    end: node.end,
    line: position.line + 1,
    column: position.character + 1,
  }
}

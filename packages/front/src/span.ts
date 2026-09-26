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

function relativeFile(fileName: string, repoRoot: string): string {
  const file = slash(fileName)
  const root = withoutTrailingSlash(slash(repoRoot))

  if (!isAbsolute(file)) {
    if (file === "" || file.split("/").some((part) => part === "..")) {
      throw new Error(`ts-lean internal error: source file is not repository-relative: ${fileName}`)
    }
    return file.replace(/^\.\//, "")
  }

  const insensitive = /^[A-Za-z]:\//.test(file) || /^[A-Za-z]:\//.test(root)
  const comparedFile = insensitive ? file.toLowerCase() : file
  const comparedRoot = insensitive ? root.toLowerCase() : root
  const prefix = `${comparedRoot}/`
  if (!comparedFile.startsWith(prefix)) {
    throw new Error(`ts-lean internal error: source file is outside repository root: ${fileName}`)
  }

  return file.slice(root.length + 1)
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

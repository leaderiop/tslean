// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { afterEach, describe, expect, it } from "vitest"

import { format, refuse } from "../src/diagnostics.ts"
import { spanOf } from "../src/span.ts"
import { API, skipTrivia, SyntaxKind } from "../src/tsapi.ts"
import type { Node, SourceFile } from "../src/tsapi.ts"

const tempDirectories: Array<string> = []

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function findIdentifier(sf: SourceFile, name: string): Node {
  let found: Node | undefined
  sf.forEachChild(function visit(node) {
    if (found !== undefined) return
    if (node.kind === SyntaxKind.Identifier && node.getText(sf) === name) {
      found = node
      return
    }
    node.forEachChild(visit)
  })
  if (found === undefined) throw new Error(`identifier not found: ${name}`)
  return found
}

describe("front-end diagnostics", () => {
  it("reports UTF-16 offsets and one-based columns after Unicode text and trivia", () => {
    const repoRoot = mkdtempSync("/tmp/tsl-front-")
    tempDirectories.push(repoRoot)
    const source = "// em—dash → 😀\n  /* em—dash → 😀 */ const target = 1\n"
    const sourcePath = `${repoRoot}/src/input.ts`
    const configPath = `${repoRoot}/tsconfig.json`
    mkdirSync(`${repoRoot}/src`)
    writeFileSync(sourcePath, source, "utf8")
    writeFileSync(configPath, JSON.stringify({ compilerOptions: { strict: true }, files: [sourcePath] }), "utf8")

    const api = new API({ cwd: repoRoot })
    try {
      const snapshot = api.updateSnapshot({ openProjects: [configPath] })
      const project = snapshot.getProject(configPath) ?? snapshot.getProjects()[0]
      if (project === undefined) throw new Error("temporary TypeScript project was not opened")
      const sf = project.program.getSourceFile(sourcePath)
      if (sf === undefined) throw new Error("temporary source file was not loaded")
      const target = findIdentifier(sf, "target")
      const span = spanOf(target, sf, repoRoot)
      const expectedStart = source.indexOf("target")
      const lineStart = source.lastIndexOf("\n", expectedStart) + 1

      expect(span).toEqual({
        file: "src/input.ts",
        start: expectedStart,
        end: expectedStart + "target".length,
        line: 2,
        column: expectedStart - lineStart + 1,
      })
      expect(span.column).toBe(28)
      expect(target.pos).toBeLessThan(span.start)
      expect(skipTrivia(source, target.pos)).toBe(span.start)

      const diagnostic = refuse("TSL-E004", target, sf, "target is not included", repoRoot)
      expect(format(diagnostic)).toBe(
        "src/input.ts:2:28: TSL-E004 File outside the project: target is not included",
      )
    } finally {
      api.close()
    }
  })
})

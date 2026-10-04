import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { findViolations, reachesBehindEntry, specifiers, violationsIn } from "../scripts/check-translate-imports.mjs"

const REPO = resolve(import.meta.dirname, "..")
const GATE = join(REPO, "scripts/check-translate-imports.mjs")

/** An import statement of `spec` (built, so this file holds no import specifier of its own). */
const imp = (spec: string, head = "import x from"): string => `${head} ${JSON.stringify(spec)}\n`

describe("translator interface gate (scripts/check-translate-imports.mjs, check step 84)", () => {
  it("a deep import of the translator's src is caught, by relative path and by repository path", () => {
    const deep = imp("../../../translate/src/oracle.ts", "import { oracleTable } from")
    expect(violationsIn("packages/cli/src/commands/drt.ts", deep)).toEqual([expect.stringMatching(/^packages\/cli\/src\/commands\/drt\.ts:1: imports "\.\.\/\.\.\/\.\.\/translate\/src\/oracle\.ts"/)])
    expect(violationsIn("scripts/x.mjs", imp("../packages/translate/src/lean-names.ts"))).toHaveLength(1)
    expect(violationsIn("scripts/x.mjs", `const m = await import("../packages/translate/src/emit.ts")\n`)).toHaveLength(1)
    expect(violationsIn("tests/x.test.ts", imp("../packages/translate/src/a.ts", "export { a } from"))).toHaveLength(1)
    expect(violationsIn("packages/smt/src/x.ts", imp("../../translate/src/b.ts", "import {\n  a,\n} from"))).toEqual([expect.stringContaining("packages/smt/src/x.ts:3:")])
  })

  it("the package entry is allowed, in every spelling", () => {
    const pairs: [string, string][] = [
      ["scripts/x.mjs", "../packages/translate/src/index.ts"],
      ["packages/cli/src/commands/x.ts", "../../../translate/src/index.ts"],
      ["tests/differential/x.test.ts", "../../packages/translate/src/index.ts"],
      ["packages/cli/src/x.ts", "@ts-lean/translate"],
    ]
    for (const [file, spec] of pairs) expect(violationsIn(file, imp(spec, "import { translate } from")), `${file} ${spec}`).toEqual([])
  })

  it("a comment that mentions a path is not an import", () => {
    const comments = [
      `// packages/translate/src/oracle.ts renders the oracle\n`,
      `/** see \`translate/src/expr.ts#libRow\`: ${imp("../translate/src/expr.ts")} */\n`,
      `/*\n * ${imp("../../translate/src/emit.ts")} */\nexport const z = 1\n`,
      `// ${imp("../../translate/src/emit.ts")}`,
      `const OUT = "packages/translate/src/lean-tokens.ts"\nwriteFileSync(OUT, "")\n`,
    ]
    for (const text of comments) expect(violationsIn("scripts/gen-lean-tokens.mjs", text), text).toEqual([])
  })

  it("the translator's own files are out of scope, and other source is scanned", () => {
    expect(violationsIn("packages/translate/test/a.test.ts", `import "../src/emit.ts"\n`)).toEqual([])
    expect(violationsIn("spec/scripts/x.mjs", `import "../../packages/translate/src/emit.ts"\n`)).toHaveLength(1)
    expect(violationsIn("packages/drt/test/a.test.ts", `import "../../translate/src/emit.ts"\n`)).toHaveLength(1)
  })

  it("specifiers() reads every import form with its line", () => {
    expect(specifiers(`import a from "a"\nimport "b"\nconst c = require("c")\nexport * from "d"\nawait import("e")\n`)).toEqual([
      { spec: "a", line: 1 },
      { spec: "b", line: 2 },
      { spec: "c", line: 3 },
      { spec: "d", line: 4 },
      { spec: "e", line: 5 },
    ])
    expect(reachesBehindEntry("./src/index.ts", "packages/translate/x.ts")).toBe(false)
    expect(reachesBehindEntry("../translate/src", "packages/cli/x.ts")).toBe(true)
  })

  it("the repository passes, and a violating tree exits 1 naming file and line", () => {
    expect(execFileSync(process.execPath, [GATE], { cwd: REPO, encoding: "utf8" })).toContain("ok")
    const root = mkdtempSync(join(tmpdir(), "translate-imports-"))
    const put = (name: string, text: string): void => {
      mkdirSync(dirname(join(root, name)), { recursive: true })
      writeFileSync(join(root, name), text)
    }
    put("packages/translate/src/index.ts", "export {}\n")
    put("packages/cli/src/commands/drt.ts", `// fine\n${imp("../../../translate/src/oracle.ts", "import { oracleTable } from")}`)
    expect(findViolations(root, ["packages/cli/src/commands/drt.ts"])).toEqual([expect.stringContaining("drt.ts:2:")])
    let status = 0
    let stderr = ""
    try {
      execFileSync(process.execPath, [GATE, "--root", root], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
    } catch (error) {
      const e = error as { status?: number; stderr?: string }
      status = e.status ?? -1
      stderr = e.stderr ?? ""
    }
    expect(status).toBe(1)
    expect(stderr).toContain("packages/cli/src/commands/drt.ts:2")
  })
})

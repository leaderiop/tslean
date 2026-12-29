import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { ALLOWLIST, findViolations, reachesFrontExtraction, violationsIn, withoutComments } from "../scripts/check-extract-callers.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

const REPO = resolve(import.meta.dirname, "..")
const GATE = join(REPO, "scripts/check-extract-callers.mjs")

/** T-PIPE-07 (C07.11, D-07): outside `packages/front` nothing imports the untyped `extractProgram`; the type-valid door
 * is `extractTypeValid`. Fixture strings are built from parts, so this file holds no import of its own. */
const NAME = "extract" + "Program"
const imp = (spec: string, names = NAME, head = "import"): string => `${head} { ${names} } from ${JSON.stringify(spec)}\n`

describe("type-valid extraction gate (scripts/check-extract-callers.mjs, check step 85)", () => {
  it("catches the untyped import in every spelling a caller outside the front can use", () => {
    const forms: [string, string, string][] = [
      ["packages/translate/test/a.test.ts", imp("../../front/src/extract.ts"), "relative to extract.ts"],
      ["packages/translate/test/a.test.ts", imp("../../front/src/lower/module.ts"), "relative to lower/module.ts"],
      ["packages/translate/test/a.test.ts", imp("../../front/src/index.ts"), "relative to index.ts"],
      ["packages/cli/test/a.test.ts", imp("@ts-lean/front"), "the package name"],
      ["tests/differential/a.test.ts", imp("../../packages/front/src/extract.ts"), "by repository path"],
      ["scripts/x.mjs", imp("../packages/front/src/index.ts"), "a script"],
      ["packages/smt/src/x.ts", imp("../../front/src/extract.ts", `type Foo, ${NAME}`), "among several names"],
      ["packages/smt/src/x.ts", imp("../../front/src/extract.ts", `${NAME} as run`), "renamed on import"],
      ["packages/cli/src/x.ts", imp("@ts-lean/front", NAME, "export"), "re-exported"],
      ["packages/cli/src/x.ts", `import {\n  a,\n  ${NAME},\n} from "@ts-lean/front"\n`, "a multi-line clause"],
      ["scripts/x.mjs", `const { ${NAME} } = await import("../packages/front/src/extract.ts")\n`, "a dynamic import, destructured"],
      ["scripts/x.mjs", `const { ${NAME}: run } = await import("../packages/front/src/extract.ts")\n`, "a dynamic import, destructured and renamed"],
      ["scripts/x.mjs", `const { ${NAME} } = await import(\`file://\${path.join(ROOT, "packages/front/src/extract.ts")}\`)\n`, "a template literal with a path.join hole"],
      ["scripts/x.mjs", `const { ${NAME} } = await import(\`file://\${ROOT}/packages/front/src/lower/module.ts\`)\n`, "a template literal with a root hole"],
      ["scripts/x.mjs", `const script = \`\n  import { ${NAME} } from "\${repoUrl}/packages/front/src/lower/module.ts"\n\`\n`, "an import written into a generated child script"],
      ["scripts/x.mjs", `const front = await import("../packages/front/src/extract.ts")\nfront.${NAME}("t", {})\n`, "a dynamic import used through the module object"],
      ["packages/cli/test/x.ts", `import * as front from "@ts-lean/front"\nfront.${NAME}("t", {})\n`, "a namespace import used through the namespace"],
      // reviewer probes (T-PIPE-07 review): laundering and evasion forms
      ["packages/cli/test/a.test.ts", imp("@ts-lean/front", `type ${NAME}`), "an inline type modifier (flagged: the name is the untyped door either way)"],
      ["packages/translate/test/support.ts", `export * from "@ts-lean/front"\n`, "a star re-export of the front"],
      ["packages/translate/test/support.ts", `export * as front from "../../front/src/extract.ts"\n`, "a namespace re-export of the front"],
      ["scripts/x.cjs", `const { ${NAME} } = require("../packages/front/src/extract.ts")\n`, "require, destructured"],
      ["scripts/x.cjs", `const front = require("@ts-lean/front")\nfront.${NAME}("t", {})\n`, "require, used through the module object"],
      ["packages/translate/test/a.test.ts", imp("../../front/src"), "the front's src directory"],
      ["scripts/x.mjs", `const p = join(root, "packages/front/src/extract.ts")\nconst { ${NAME} } = await import(pathToFileURL(p).href)\n`, "a computed import next to a front path"],
      ["packages/translate/test/a.test.ts", `const a = "/*"\n${imp("../../front/src/extract.ts")}const b = "*/"\n`, "an import between two strings holding comment delimiters"],
      ["packages/translate/test/a.test.ts", `const t = \`x \${"//"}\`\n${imp("@ts-lean/front")}`, "an import after a template with // in a hole"],
    ]
    for (const [file, text, what] of forms) {
      const found = violationsIn(file, text)
      expect(found, what).toHaveLength(1)
      expect(found[0]!.startsWith(`${file}:`) && found[0]!.includes(`imports ${NAME} from `), what).toBe(true)
    }
  })

  it.each([
    ["an export of the module object by a variable", `const front = await import("../packages/front/src/extract.ts")\nfront[door]("t", {})\n`, 2],
    ["the same through a namespace, only if it is there", `import * as front from "@ts-lean/front"\nfront?.[door]("t", {})\n`, 2],
    ["the same through `require`", `const front = require("@ts-lean/front")\nfront[door]("t", {})\n`, 2],
    ["the same by a name put together", `const front = await import("@ts-lean/front")\nfront["extract" + "Program"]("t", {})\n`, 2],
    ["the same by a template", "const front = await import('@ts-lean/front')\nfront[`extract${rest}`]('t', {})\n", 2],
    ["an export of the import itself", `const run = (await import("@ts-lean/front"))[door]\n`, 1],
    ["an export of `require` itself", `const run = require("@ts-lean/front")[door]\n`, 1],
    ["a computed key in a pattern", `const { [door]: run } = await import("@ts-lean/front")\n`, 1],
    ["all the rest in a pattern", `const { extractTypeValid, ...others } = await import("@ts-lean/front")\n`, 1],
    ["such a pattern on the module object", `const front = await import("@ts-lean/front")\nconst { [door]: run } = front\n`, 2],
    ["the values of the module object", `const front = await import("@ts-lean/front")\nfor (const run of Object.values(front)) run("t", {})\n`, 2],
    ["the module at a computed path beside a path of the front", `const at = join(root, "packages/front/src/extract.ts")\nconst front = await import(pathToFileURL(at).href)\nfront[door]("t", {})\n`, 3],
  ])("finds what takes an export by a name that nobody can read: %s (T-P6-520)", (_, text, line) => {
    expect(violationsIn("scripts/x.mjs", text)).toEqual([expect.stringMatching(new RegExp(`^scripts/x\\.mjs:${line}: takes an export of the front by a name`))])
  })

  it.each([
    ["an export by its name, also in quotes", `const front = await import("@ts-lean/front")\nfront.extractTypeValid("t", {})\nfront["extractTypeValid"]("t", {})\n`],
    ["a computed name of another module", `const other = await import("./other.ts")\nother[name]()\nconst { [name]: run } = other\n`],
    ["a list whose name ends like the module object", `const front = await import("@ts-lean/front")\nconst fronts = []\nfronts[0] = front.extractTypeValid\nall.front[0] = 1\n`],
    ["a program under test beside an import of the type-valid door", `${imp("../packages/front/src/extract.ts", "extractTypeValid")}const program = await import(pathToFileURL(file).href)\nprogram[row.fn](...row.args)\n`],
  ])("but not %s", (_, text) => {
    expect(violationsIn("scripts/x.mjs", text)).toEqual([])
  })

  it("names the line of the import", () => {
    expect(violationsIn("scripts/x.mjs", `// one\n// two\n${imp("../packages/front/src/extract.ts")}`)).toEqual([expect.stringContaining("scripts/x.mjs:3:")])
    expect(violationsIn("packages/smt/src/x.ts", `import {\n  a,\n  ${NAME},\n} from "@ts-lean/front"\n`)).toEqual([expect.stringContaining("packages/smt/src/x.ts:1:")])
  })

  it("the type-valid door and every other import from the front are allowed", () => {
    const allowed: [string, string][] = [
      ["packages/translate/test/a.test.ts", imp("../../front/src/extract.ts", "extractTypeValid")],
      ["packages/cli/test/a.test.ts", imp("@ts-lean/front", "extractTypeValid, ProjectErrors, loaderRefusals")],
      ["packages/cli/src/pipeline/extract.ts", imp("@ts-lean/front", "extractTypeValid as extractTypeValidFront")],
      ["scripts/x.mjs", imp("../packages/cli/src/pipeline/extract.ts", "extractTypeValid")],
      ["scripts/x.mjs", `const { extractTypeValid } = await import("../packages/front/src/extract.ts")\n`],
      ["packages/cli/test/a.test.ts", imp("@ts-lean/front", `${NAME}Like`)],
      // the name from a module that is not the front's extraction (another package may export its own)
      ["packages/smt/src/x.ts", imp("./other.ts")],
      ["packages/smt/src/x.ts", imp("@ts-lean/tsir")],
      ["scripts/x.mjs", `const { ${NAME} } = await import("../vendor/other.ts")\n`],
      ["scripts/x.cjs", `const { ${NAME} } = require("../vendor/other.ts")\n`],
      ["scripts/x.mjs", `export * from "./other.ts"\n`],
      ["scripts/x.mjs", `const m = await import(pathToFileURL(p).href) // no front path, no name\n`],
    ]
    for (const [file, text] of allowed) expect(violationsIn(file, text), `${file}: ${text}`).toEqual([])
  })

  it("a test that asks for the recording of an ill-typed program is held to the list like an importer", () => {
    const helper = `import { recordings } from "./support/recorded-tsir.ts"\nconst recorded = recordings(import.meta.url)\n`
    const asks = `${helper}await recorded("a/tsconfig.json", { illTyped: true })\n`
    expect(violationsIn("packages/translate/test/a.test.ts", asks)).toEqual([expect.stringMatching(/^packages\/translate\/test\/a\.test\.ts:3: asks for the recording of an ill-typed program/)])
    for (const text of [`${helper}await recorded("a/tsconfig.json")\n`, `${helper}// illTyped is for others\n`, `const illTyped = true\n`]) expect(violationsIn("packages/translate/test/a.test.ts", text), text).toEqual([])
    const root = mkdtempSync(join(tmpdir(), "extract-callers-"))
    tempRoots.push(root)
    put(root, "a.test.ts", asks)
    expect(findViolations(root, ["a.test.ts"], [{ file: "a.test.ts", reason: "r" }])).toEqual([])
    put(root, "a.test.ts", helper)
    expect(findViolations(root, ["a.test.ts"], [{ file: "a.test.ts", reason: "r" }])).toEqual([expect.stringContaining("stale allowlist entry")])
  })

  it("a comment or a string that merely mentions the name or a path is not an import", () => {
    const texts = [
      `// ${NAME} is the untyped door: import { ${NAME} } from "@ts-lean/front"\n`,
      `/** see ${NAME}:\n * ${imp("../../front/src/extract.ts")} */\nexport const z = 1\n`,
      `/*\n${imp("@ts-lean/front")}*/\n`,
      `const message = "call ${NAME} on it"\nconst path = "packages/front/src/extract.ts"\n`,
      `expect(text).toMatch(/\\b${NAME}\\b/)\n`,
    ]
    for (const text of texts) expect(violationsIn("packages/cli/test/a.test.ts", text), text).toEqual([])
    // comment delimiters inside strings, templates and regular expressions open no comment
    expect(withoutComments(`const a = "/*"; b(); const c = "*/"`)).toBe(`const a = "/*"; b(); const c = "*/"`)
    expect(withoutComments("const r = /\"/g // c\nconst d = a / b // e")).toBe("const r = /\"/g     \nconst d = a / b     ")
    expect(withoutComments("const t = `a ${ \"//\" + `b ${1} //c` } // d` // real")).toBe("const t = `a ${ \"//\" + `b ${1} //c` } // d`        ")
    expect(withoutComments(`a // x\nb /* y\nz */ c`)).toBe(`a     \nb     \n     c`)
  })

  it("the front's own source and tests, this gate and its self-test, and non-source files are out of scope", () => {
    const text = imp("../src/extract.ts")
    expect(violationsIn("packages/front/test/a.test.ts", text)).toEqual([])
    expect(violationsIn("packages/front/src/x.ts", imp("./extract.ts"))).toEqual([])
    expect(violationsIn("scripts/check-extract-callers.mjs", imp("@ts-lean/front"))).toEqual([])
    expect(violationsIn("tests/check-extract-callers.test.ts", imp("@ts-lean/front"))).toEqual([])
    expect(violationsIn("docs/readme.md", imp("@ts-lean/front"))).toEqual([])
  })

  it("reachesFrontExtraction resolves relative, repository-path, package and templated specifiers", () => {
    expect(reachesFrontExtraction("../../front/src/extract.ts", "packages/translate/test/a.ts")).toBe(true)
    expect(reachesFrontExtraction("../../front/src/extract", "packages/translate/test/a.ts")).toBe(true)
    expect(reachesFrontExtraction("../packages/front/src/lower/module.ts", "scripts/x.mjs")).toBe(true)
    expect(reachesFrontExtraction("@ts-lean/front", "scripts/x.mjs")).toBe(true)
    expect(reachesFrontExtraction("file://${root}/packages/front/src/index.ts", "scripts/x.mjs")).toBe(true)
    expect(reachesFrontExtraction("../../front/src/extract.ts", "packages/translate/test/sub/a.ts")).toBe(false)
    expect(reachesFrontExtraction("../../front/src/write.ts", "packages/translate/test/a.ts")).toBe(false)
    expect(reachesFrontExtraction("@ts-lean/translate", "scripts/x.mjs")).toBe(false)
  })

  it("an allowlisted file passes while it still imports the untyped door; a stale entry is a violation", () => {
    const root = mkdtempSync(join(tmpdir(), "extract-callers-"))
    tempRoots.push(root)
    put(root, "scripts/census.mjs", imp("../packages/front/src/extract.ts"))
    put(root, "scripts/clean.mjs", imp("../packages/cli/src/pipeline/extract.ts", "extractTypeValid"))
    const allowlist = [{ file: "scripts/census.mjs", reason: "owner decision" }]
    expect(findViolations(root, ["scripts/census.mjs"], [])).toEqual([expect.stringContaining("scripts/census.mjs:1:")])
    expect(findViolations(root, ["scripts/census.mjs"], allowlist)).toEqual([])
    // the entry's file stopped importing it
    expect(findViolations(root, ["scripts/clean.mjs"], [{ file: "scripts/clean.mjs", reason: "owner decision" }])).toEqual([expect.stringMatching(/^scripts\/clean\.mjs:1: stale allowlist entry \(owner decision\)/)])
    // the entry's file is gone
    expect(findViolations(root, [], [{ file: "scripts/gone.mjs", reason: "owner decision" }])).toEqual([expect.stringContaining("stale allowlist entry")])
  })

  it("the committed allowlist is frozen, each entry has a recorded reason, and it names real files", () => {
    expect(Object.isFrozen(ALLOWLIST)).toBe(true)
    for (const entry of ALLOWLIST) {
      expect(entry.reason.length, entry.file).toBeGreaterThan(40)
      expect(violationsIn(entry.file, readFileSync(join(REPO, entry.file), "utf8")), `${entry.file} still imports the untyped door`).not.toEqual([])
    }
  })

  it("a violating tree exits 1 naming file and line (a clean one exits 0)", () => {
    const root = mkdtempSync(join(tmpdir(), "extract-callers-"))
    tempRoots.push(root)
    put(root, "packages/front/src/extract.ts", "export const x = 1\n")
    // the committed allowlist's files, as they are (an allowlisted file that is missing is itself a violation)
    for (const entry of ALLOWLIST) put(root, entry.file, readFileSync(join(REPO, entry.file), "utf8"))
    put(root, "packages/translate/test/ok.test.ts", imp("../../front/src/extract.ts", "extractTypeValid"))
    expect(outputOf(process.execPath, [GATE, "--root", root])).toContain("ok")
    put(root, "packages/translate/test/bad.test.ts", `// fine\n${imp("../../front/src/extract.ts")}`)
    const { code, stderr } = runCommand(process.execPath, [GATE, "--root", root])
    expect(code).toBe(1)
    expect(stderr).toContain("packages/translate/test/bad.test.ts:2")
  })
})

const tempRoots: string[] = []
afterEach(() => {
  for (const root of tempRoots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function put(root: string, name: string, text: string): void {
  mkdirSync(dirname(join(root, name)), { recursive: true })
  writeFileSync(join(root, name), text)
}

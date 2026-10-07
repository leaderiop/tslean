import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { catalogueImportFindings, findAll, main, formSpecFindings, idLiteralFindings, lex, parseFormIds, selfTest, SPEC_SOURCES } from "../scripts/check-builtin-ids.mjs"

const REPO = resolve(import.meta.dirname, "..")
const FRONT_FILE = "packages/front/src/registry/index.ts"
const FORMS = "packages/tsir/src/builtins/forms.ts"
const SPEC_014 = "spec/components/014-jsarray-semantics.md"

const roots: string[] = []
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

/** A minimal copy of the repository (the front-end file, the catalogue's forms and the three specs) outside the repo tree. */
function sandbox(): string {
  const root = mkdtempSync(join(tmpdir(), "builtin-ids-"))
  roots.push(root)
  for (const file of [FRONT_FILE, FORMS, ...SPEC_SOURCES.map((s: { file: string }) => s.file)]) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    cpSync(join(REPO, file), join(root, file))
  }
  return root
}

/** The command run in process (the exit status `main` returns is the process exit code of `node scripts/check-builtin-ids.mjs`). */
const run = (...argv: string[]): { status: number; stderr: string; stdout: string } => {
  const out: string[] = []
  const err: string[] = []
  const status = main(argv, { out: (line: string) => out.push(line), err: (line: string) => err.push(line) }) as number
  return { status, stderr: err.join("\n"), stdout: out.join("\n") }
}
const gate = (root: string) => run("--root", root)

describe("built-in id gate (scripts/check-builtin-ids.mjs, check step 83)", () => {
  it("is green on the repository, and its self-test passes", () => {
    const repo = run()
    expect(repo.status, repo.stderr).toBe(0)
    const self = run("--self-test")
    expect(self.status, self.stderr).toBe(0)
    expect(selfTest()).toEqual([])
    expect(findAll(REPO)).toEqual([])
  })

  it("rule (a): an id literal planted in a front-end file exits 1 naming file and line", () => {
    const root = sandbox()
    expect(gate(root).status).toBe(0)
    const file = join(root, FRONT_FILE)
    const lines = readFileSync(file, "utf8").split("\n")
    lines.splice(2, 0, 'export const planted = "x:es/Array#prototype.map"')
    writeFileSync(file, lines.join("\n"))
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toContain(`${FRONT_FILE}:3: id-literal`)
  })

  it("rule (a): every spelling of the idiom is caught, comments and other prefixes are not", () => {
    const f = "packages/cli/src/x.ts"
    const red = [
      'const a = "lib:es/Math#max"',
      "const a = `x:es/${owner}#${member}`",
      "const a = /^(lib|x):es\\/(\\w+)#(prototype\\.)?(\\w+)$/",
      'const a = /#prototype\\./',
      'if (id.endsWith("#constructor")) {}',
      'if (id.includes("#prototype.")) {}',
      "const a = /^Array#/",
      "const a = `${one}${`nested lib:es/ ${two}`}`",
      "function g(id: string) { return /^(lib|x):es\\//.test(id) }",
    ]
    for (const text of red) expect(idLiteralFindings(f, `${text}\n`), text).toHaveLength(1)
    const green = [
      "// x:es/ObjectConstructor#keys",
      "/* lib:es/Math#max, #prototype, #constructor, Array# */",
      '/** `x:es/Array#prototype.push` */ const a = "pkg:effect/Effect#map"',
      'const url = "http://x"\n// "lib:es/"',
      "const half = a / b; const c = 4 / 2 // #prototype",
    ]
    for (const text of green) expect(idLiteralFindings(f, `${text}\n`), text).toEqual([])
    // the catalogue, tests and non-package files spell ids on purpose
    for (const exempt of ["packages/tsir/src/builtins/ref.ts", "packages/front/test/a.test.ts", "scripts/gen.mjs", "tests/a.test.ts"]) {
      expect(idLiteralFindings(exempt, 'const a = "lib:es/Math#max"\n')).toEqual([])
    }
    expect(lex("a / b / c").filter((t: { type: string }) => t.type === "re")).toEqual([])
    expect(lex("x = /a\\/b[/]/g").filter((t: { type: string }) => t.type === "re")).toHaveLength(1)
  })

  it("rule (b): a FormId the specifications no longer name exits 1 naming forms.ts and the id", () => {
    const root = sandbox()
    const spec = join(root, SPEC_014)
    const text = readFileSync(spec, "utf8")
    expect(text).toContain("`Array.reduce:idx`")
    writeFileSync(spec, text.replace("`Array.reduce`, `Array.reduce:idx`", "`Array.reduce`"))
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toMatch(new RegExp(`${FORMS}:\\d+: form-id: FormId \`Array\\.reduce:idx\``))
  })

  it("rule (b): a call form the specification names that is not a FormId exits 1 naming the spec line", () => {
    const root = sandbox()
    const spec = join(root, SPEC_014)
    const text = readFileSync(spec, "utf8")
    writeFileSync(spec, text.replace("`Array.flat` |", "`Array.flat`, `Array.flatten` |"))
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toMatch(new RegExp(`${SPEC_014}:\\d+: form-id: \`Array\\.flatten\``))
  })

  it("rule (b): a sibling section of the same level is not read", () => {
    const forms = [{ id: "Array.map", line: 1 }, { id: "Math.max", line: 2 }]
    const text = ["### 6.3 Rows", "", "`Math.max` is a call form.", "", "### 6.4 Other", "", "`Array.map` is a call form.", ""].join("\n")
    const found = formSpecFindings("forms.ts", forms, [{ file: "s.md", heading: /^###\s+6\.3\b/, text }])
    expect(found).toHaveLength(1)
    expect(found[0]).toContain("`Array.map`")
  })

  it("rule (b): the placeholder row, a missing spec and a missing section are read honestly", () => {
    const forms = parseFormIds(readFileSync(join(REPO, FORMS), "utf8"))
    expect(forms.length).toBeGreaterThan(30)
    const spec = readFileSync(join(REPO, SPEC_014), "utf8")
    const only = (text: string | undefined, heading: RegExp | null) => [{ file: "s.md", heading, text }]
    // the `Array.<member>` row stands for map, filter, find, some and every
    const missing = formSpecFindings("forms.ts", forms, only(spec, /^###\s+6\.3\b/))
    expect(missing.every((m: string) => !/Array\.(map|filter|find|some|every)(:idx)?`/.test(m))).toBe(true)
    expect(formSpecFindings("forms.ts", forms, only(undefined, null))[0]).toContain("missing")
    expect(formSpecFindings("forms.ts", forms, only("# nothing\n", /^###\s+6\.3\b/))[0]).toContain("section")
  })

  it("rule (c): a node:, typescript or effect import inside the catalogue exits 1", () => {
    const root = sandbox()
    const planted = join(root, "packages/tsir/src/builtins/es/planted.ts")
    mkdirSync(dirname(planted), { recursive: true })
    writeFileSync(planted, 'import { readFileSync } from "node:fs"\nexport const x = readFileSync\n')
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toContain("packages/tsir/src/builtins/es/planted.ts:1: catalogue-import")
    expect(catalogueImportFindings("packages/tsir/src/builtins/es/a.ts", 'import ts from "typescript"\nimport { Schema } from "effect"\n')).toHaveLength(2)
    expect(catalogueImportFindings("packages/tsir/src/builtins/es/a.ts", 'import type { Origin } from "../../schema.ts"\n')).toEqual([])
  })
})

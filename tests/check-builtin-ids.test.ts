import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"

import { catalogueImportFindings, findAll, main, formSpecFindings, idLiteralFindings, lex, lexBoth, parseFormIds, selfTest, SPEC_SOURCES } from "../scripts/check-builtin-ids.mjs"
import { run as runStep83, title as step83Title } from "../scripts/check-steps/83-builtin-ids.mjs"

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

  it("rule (a): a regular expression literal after ) or } is a literal, a division is not", () => {
    const f = "packages/cli/src/x.ts"
    const red = [
      "if (ok) /^lib:es\\//.test(id)",
      "while (x) /#prototype\\./.test(s)",
      "for (;;) /x:es\\//.test(s)",
      "for await (const a of b) /x:es\\//.test(a)",
      "with (o) /#constructor/.test(s)",
      "{\n  a()\n}\n/#prototype/.test(s)",
      "const s = `${/^x:es\\//.test(a) ? 1 : 2}`",
      "if (a) {\n  b()\n}\n/^x:es\\//.test(id)",
      "function f() {\n  return 1\n}\n/^x:es\\//.test(id)",
      "class C {\n  m() {}\n}\n/^lib:es\\//.test(id)",
      "if (a) b()\nelse {\n  c()\n}\n/^lib:es\\//.test(id)",
      // a regex literal that holds a quote: read as a division, the quote opens a string that swallows the real id after it
      "if (ok) /[\"']/.test(s); const t = \"lib:es/x\"",
    ]
    for (const text of red) expect(idLiteralFindings(f, `${text}\n`), text).toHaveLength(1)
    // a division is a division: the comment after it must stay a comment (read as a regex, `/ 2 /` would leave `"lib:es/"` as a string)
    const green = [
      "const v = (a + b) / 2 // \"lib:es/\"",
      "const v = (a + b) / 2 / c // \"lib:es/\"",
      "const v = xs[i] / 2 // \"lib:es/\"",
      "const v = ({ a: 1 }).a / 2 // \"lib:es/\"",
      "const v = `${a}` / 2 // \"lib:es/\"",
      "const v = foo(x) / 2 // \"lib:es/\"",
      "if (a) {\n  b = f(x) / 2 // \"lib:es/\"\n}",
      "const w = { a: 1 } / 2 // \"lib:es/\"",
      "return { a: 1 } / 2 // \"lib:es/\"",
      "const w = [{ a: 1 }][0] / 2 // \"lib:es/\"",
      "const w = { ...{ a: 1 } / 2 // \"lib:es/\"\n}",
      "const v = o.if(x) / 2 // \"lib:es/\"",
      "const v = o.for(x) / 2 // \"lib:es/\"",
      "const v = /a/ / 2 // \"lib:es/\"",
    ]
    for (const text of green) expect(idLiteralFindings(f, `${text}\n`), text).toEqual([])
    // a division followed on the same line by a real id string is still exactly one finding
    expect(idLiteralFindings(f, 'const v = (a + b) / 2, s = "lib:es/x"\n')).toHaveLength(1)
    // token level: the slash after `)` of a header opens a regular expression, the slash after any other `)` divides
    const kinds = (text: string) => lex(text).filter((t: { type: string }) => t.type === "re").length
    expect(kinds("if (a) /x/.test(b)")).toBe(1)
    expect(kinds("foo(a) /x/ 2")).toBe(0)
    expect(kinds("if (a) { b }\n/x/.test(c)")).toBe(1)
    expect(kinds("x = { b }\n/x/ 2")).toBe(0)
    expect(lex("x = /a\\/b[/]/gi")[2]).toMatchObject({ type: "re", text: "/a\\/b[/]/gi" })
  })

  it("rule (a): a slash the lexer cannot decide is read both ways, and the gate reports either reading", () => {
    const f = "packages/cli/src/x.ts"
    // `: {` may open a block (`case 1: {`) or an object; the `}` then ends a statement or an expression
    const open = "const k = c ? b : { n: 1 }"
    expect(lexBoth(`${open}\n/ 2 /\n`).alts).toHaveLength(1)
    // found only in the regex reading
    expect(idLiteralFindings(f, `case 1: {\n  go()\n}\n/^x:es\\//.test(s)\n`)).toHaveLength(1)
    // found only in the division reading (fail closed: a backtick inside the would-be regex opens a template there)
    expect(idLiteralFindings(f, `${open}\n/ \` /\n// lib:es/\n`)).toHaveLength(1)
    // found only in the division reading of a SECOND undecided slash: from the first fork on, every undecided slash is a division
    expect(idLiteralFindings(f, `${open}\n/ [ ) / \` /\n// lib:es/\n`)).toHaveLength(1)
    // found in both readings is one finding
    expect(idLiteralFindings(f, `${open}\n/ 2 / "lib:es/x"\n`)).toHaveLength(1)
    // an undecided slash with nothing behind it is clean
    expect(idLiteralFindings(f, `${open}\n/ 2 /\nconst z = 1\n`)).toEqual([])
    // the bound: at most 16 undecided slashes are forked; one more is a finding of its own, never a hang
    const many = (n: number) => `${open}\n/ 2 /\n`.repeat(n)
    expect(lexBoth(many(16)).alts).toHaveLength(16)
    expect(lexBoth(many(16)).truncated).toBe(false)
    expect(lexBoth(many(17)).alts).toHaveLength(16)
    expect(lexBoth(many(17)).truncated).toBe(true)
    expect(idLiteralFindings(f, many(16))).toEqual([])
    const over = idLiteralFindings(f, many(17))
    expect(over).toHaveLength(1)
    expect(over[0]).toMatch(/^packages\/cli\/src\/x\.ts:\d+: id-literal: .*ambiguous/)
  })

  it("lex: stays total on unterminated and hostile input, and never forks more than the bound", () => {
    const hostile = [
      '"unterminated', "'x\n'y", "`open ${ never closed", "`a${`b${`c", "/* never closed", "x = /never closed", "x = /[never closed",
      "}".repeat(20000), ")".repeat(20000), "(".repeat(20000), "${".repeat(5000), "`${".repeat(2000), "{/".repeat(20000), "a ? b : {}\n/".repeat(1000),
      "if(a)/".repeat(10000), "`${".repeat(50000), "`${(}".repeat(5000), "\\".repeat(10001), "/".repeat(30001),
    ]
    for (const text of hostile) {
      const lexed = lexBoth(text)
      expect(Array.isArray(lexed.tokens), text.slice(0, 20)).toBe(true)
      expect(lexed.alts.length).toBeLessThanOrEqual(16)
      expect(idLiteralFindings("packages/cli/src/x.ts", text)).toBeInstanceOf(Array)
    }
    expect(lex("a ? b : {}\n/".repeat(1000)).length).toBeGreaterThan(0)
    // the `}` that closes a `${` closes it even when a `(` is still open inside (malformed code is read, not skipped)
    expect(idLiteralFindings("packages/cli/src/x.ts", "const a = `${(}lib:es/`\n")).toHaveLength(1)
  })

  it("lex: a stray } is undecided, a } inside a ${ closes it only when no { is open there, a multi-line template is one chain", () => {
    const f = "packages/cli/src/x.ts"
    // an unbalanced `}` closes nothing: the slash after it is read both ways (as a division only, the id regex would be hidden)
    expect(idLiteralFindings(f, "}\n/^x:es\\//.test(s)\n")).toHaveLength(1)
    // the `}` of an object literal inside a substitution does not end the substitution: the backtick string inside it is a string
    expect(idLiteralFindings(f, 'const t = `${ ({ a: 1 }), "`", "lib:es/x" }`\n')).toHaveLength(1)
    // a template spread over lines is one chain, reported once at the line of its first chunk
    const multi = idLiteralFindings(f, "const b = `x:${\n  p\n}es/`\n")
    expect(multi).toHaveLength(1)
    expect(multi[0]).toMatch(/^packages\/cli\/src\/x\.ts:1: /)
  })

  it("rule (a): an id split across string pieces is read as assembled", () => {
    const f = "packages/cli/src/x.ts"
    const red = [
      'const a = "lib:" + "es/" + o',
      'const a = "x:" + kind + "es/"',
      "const a = `lib:${p}es/`",
      'const a = "lib:".concat("es/")',
      'const a = ["x:", "es/"].join("")',
      'const a = ["lib:", kind, "es/"].join("")',
      'const a = ["lib:", "es/"].join(sep)',
      'const a = "lib:" + "es" + "/"',
      'const a = o + "lib:" + b + "es/"',
      'const a = "lib:" + f(x, "q") + "es/"',
      'const a = "lib:" + (x ? y : z) + "es/"',
      'const a = "lib:" + o.name + "es/"',
      'const a = "lib:" + xs[0] + "es/"',
      "const a = `lib:` + `es/${o}`",
      'const a = "lib:".concat(x, "es/")',
      'const a = "lib:".concat("e" + "s/")',
      'const a = "x".concat(":").concat("es/")',
      'const a = "#proto" + "type"',
      'const a = "Array" + "#"',
      "const a = `#${kind}constructor`",
      'const a = ["#", "prototype"].join("")',
      'const a = "lib:" + "es/" + "x:" + "es/"',
      'const a = "x:" + `${a}` + "es/"',
      'const a = `lib:${a}` + "es/"',
    ]
    for (const text of red) {
      const found = idLiteralFindings(f, `${text}\n`)
      expect(found.length, text).toBeGreaterThanOrEqual(1)
      for (const line of found) expect(line, text).toContain("assembled")
    }
    // the line of the first piece
    const multi = idLiteralFindings(f, 'const a =\n  "lib:" +\n  kind +\n  "es/"\n')
    expect(multi).toHaveLength(1)
    expect(multi[0]).toMatch(/^packages\/cli\/src\/x\.ts:2: id-literal: `lib:es\/` assembled/)
    expect(idLiteralFindings(f, "const a = 1\nconst b = `x:${p}${q}es/`\n")[0]).toMatch(/^packages\/cli\/src\/x\.ts:2: /)
    expect(idLiteralFindings(f, 'const a = 1\nconst b =\n  ["x:",\n  "es/"].join("")\n')[0]).toMatch(/^packages\/cli\/src\/x\.ts:3: .*assembled/)
    // one chain is one finding, at its first piece, not one more for each later piece it contains
    const chain = idLiteralFindings(f, 'const a = "q" +\n  "lib:" +\n  "es/"\n')
    expect(chain).toHaveLength(1)
    expect(chain[0]).toMatch(/^packages\/cli\/src\/x\.ts:1: /)
    // findings come in line order, whichever check found them
    const order = idLiteralFindings(f, 'const a = "lib:es/x"\nconst b = "x:" + "es/"\nconst c = "x:es/y"\n')
    expect(order.map((line: string) => /:(\d+): /.exec(line)?.[1])).toEqual(["1", "2", "3"])
    // a piece that already holds the fragment is the ordinary finding, once, not also an assembled one
    const whole = idLiteralFindings(f, 'const a = "lib:es/" + o + "x"\n')
    expect(whole).toHaveLength(1)
    expect(whole[0]).not.toContain("assembled")
    const green = [
      'const a = "a" + "b"',
      'const a = "lib:" + name',
      'const a = name + "es/"',
      "const a = `lib:${p}`",
      "// \"lib:\" + \"es/\" + o",
      '/* "x:" + "es/" */ const a = 1',
      'const a = ["lib:", "es/"].join("-")',
      'const a = ["lib:", "es/"]',
      'const a = ["lib:es",].join("/")',
      'const a = ["lib:", "es/"].join()',
      'const a = ["lib:"]; const b = ["es/"].join("")',
      'const a = f("lib:", "es/")',
      'const a = "lib:"; const b = "es/"',
      'const a = "lib:" + "x"; const b = "es/"',
      'const a = "lib:".concat("x")',
      'const a = "lib:" + f("es/")',
      'const a = ["lib:", ["es/"].length].join("")',
      'let s = "lib:"; s += "es/"',
    ]
    for (const text of green) expect(idLiteralFindings(f, `${text}\n`), text).toEqual([])
    // the catalogue spells ids on purpose
    expect(idLiteralFindings("packages/tsir/src/builtins/ref.ts", 'const a = "lib:" + "es/" + o\nconst b = ["x:", "es/"].join("")\n')).toEqual([])
    expect(idLiteralFindings("packages/front/test/a.test.ts", 'const a = "lib:" + "es/"\n')).toEqual([])
    // the assembled text is also read through the stronger lexer: a regex after ) does not hide a split id behind it
    expect(idLiteralFindings(f, 'if (ok) /a/.test(s); const t = "lib:" + "es/"\n')).toHaveLength(1)
  })

  it("rule (a): the assembled-text check runs in a planted file of the sandbox gate", () => {
    const root = sandbox()
    const file = join(root, FRONT_FILE)
    writeFileSync(file, `${readFileSync(file, "utf8")}\nexport const planted = ["lib:", "es/"].join("")\n`)
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toMatch(new RegExp(`${FRONT_FILE}:\\d+: id-literal: .*assembled`))
  })

  it("rule (c): an @effect/ import inside the catalogue exits 1", () => {
    const a = "packages/tsir/src/builtins/es/a.ts"
    for (const text of ['import { Effect } from "@effect/platform"', 'export * from "@effect/vitest"', 'const m = await import("@effect/cli")', 'import "@effect/platform-node"']) {
      expect(catalogueImportFindings(a, `${text}\n`), text).toHaveLength(1)
      expect(catalogueImportFindings(a, `${text}\n`)[0], text).toContain("catalogue-import")
    }
    for (const text of ['import { x } from "@effect-ish/x"', 'import { y } from "effects"', 'import { z } from "@effects/y"', 'const s = "@effect/platform"']) {
      expect(catalogueImportFindings(a, `${text}\n`), text).toEqual([])
    }
    const root = sandbox()
    const planted = join(root, "packages/tsir/src/builtins/es/planted-effect.ts")
    mkdirSync(dirname(planted), { recursive: true })
    writeFileSync(planted, 'import { Effect } from "@effect/platform"\nexport const x = Effect\n')
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toContain('packages/tsir/src/builtins/es/planted-effect.ts:1: catalogue-import: imports "@effect/platform"')
  })

  it("main --self-test: a failing self-test exits 1 and names the failure, a passing one exits 0 and says ok", () => {
    const capture = (deps?: { selfTest(): string[] }) => {
      const out: string[] = []
      const err: string[] = []
      const io = { out: (line: string) => out.push(line), err: (line: string) => err.push(line) }
      const status = (deps === undefined ? main(["--self-test"], io) : main(["--self-test"], io, deps)) as number
      return { status, out, err }
    }
    const failing = capture({ selfTest: () => ["boom", "bang"] })
    expect(failing.status).toBe(1)
    expect(failing.err).toEqual(["check-builtin-ids: self-test: boom", "check-builtin-ids: self-test: bang"])
    expect(failing.out).toEqual([])
    const passing = capture({ selfTest: () => [] })
    expect(passing.status).toBe(0)
    expect(passing.out).toEqual(["check-builtin-ids: self-test ok"])
    expect(passing.err).toEqual([])
    // the default is the real self-test (green today), and the injected one is never consulted outside --self-test
    const real = capture()
    expect(real.status).toBe(0)
    expect(real.out).toEqual(["check-builtin-ids: self-test ok"])
    expect(real.err).toEqual([])
    const io = { out: () => undefined, err: () => undefined }
    expect(main(["--root", sandbox()], io, { selfTest: () => ["never"] })).toBe(0)
  })

  it("check step 83: the module returns the gate's status", () => {
    expect(typeof step83Title).toBe("string")
    expect(step83Title.length).toBeGreaterThan(0)
    const spies = (["log", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined))
    try {
      expect(runStep83([])).toBe(0)
      expect(runStep83()).toBe(0)
      expect(runStep83(["--self-test"])).toBe(0)
      const root = sandbox()
      expect(runStep83(["--root", root])).toBe(0)
      const file = join(root, FRONT_FILE)
      writeFileSync(file, `${readFileSync(file, "utf8")}\nexport const planted = "x:es/Array#prototype.map"\n`)
      expect(runStep83(["--root", root])).toBe(1)
      expect(spies[1]?.mock.calls.flat().join("\n")).toContain(`${FRONT_FILE}:`)
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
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

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"

import { catalogueImportFindings, findAll, main, formSpecFindings, idLiteralFindings, lex, lexBoth, MAX_NEST, MAX_READINGS, parseFormIds, selfTest, SPEC_SOURCES } from "../scripts/check-builtin-ids.mjs"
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
      `${"(".repeat(10000)}"lib:"${")".repeat(10000)} + "es/"`, `${"[".repeat(10000)}"lib:"${"]".repeat(10000)}[0] + "es/"`, "a! / ".repeat(30000), "x++ / 2\n".repeat(30000), "!".repeat(100000) + "/", `${'("x" + '.repeat(2000)}"y"${")".repeat(2000)}`,
      '"a" + '.repeat(100000) + '"b"', "a.".repeat(100000) + "a", `${"f(x)".repeat(20000)} + "es/"`,
      `${"(c ? \"a\" : \"b\") + ".repeat(5000)}"z"`, `${'["a", "b"][i] + '.repeat(20000)}"z"`, "`${".repeat(63) + "\"lib:\"" + "}`".repeat(63) + ' + "es/"',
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

  it("rule (a): a slash after a postfix !, ++ or -- is read as a division or both ways, a prefix operator before a regex is not", () => {
    const f = "packages/cli/src/x.ts"
    // a postfix operator ends an expression, so its slash divides: read as a regex it would swallow the rest of the line up to the next slash
    const hidden = [
      'b! / 2 + "x/y" + "lib:es/m"',
      'x++ / 2 + "a/b" + "x:es/c"',
      'x-- / 2 + "a/b" + "#prototype."',
      'vals[0]! / vals[1]! + "x/y" + "lib:es/m"',
      'f()! / 2 + "x/y" + "lib:es/m"',
      'a!! / 2 + "x/y" + "lib:es/m"',
      'a!++ / 2 + "x/y" + "lib:es/m"',
      '{ a: 1 }.a! / 2 + "x/y" + "lib:es/m"',
      '`a\nb`! / 2 + "x/y" + "lib:es/m"',
      'i++/2 + "x/y" + "lib:es/m"',
      '(a)! / 2 + "x/y" + "lib:es/m"',
    ]
    for (const text of hidden) {
      const found = idLiteralFindings(f, `const v = ${text}\n`)
      expect(found, text).toHaveLength(1)
      expect(found[0], text).toMatch(/^packages\/cli\/src\/x\.ts:\d+: id-literal: /)
    }
    // a prefix operator is a regex position: the regex literal holds the fragment
    const prefix = [
      "!/^lib:es\\//.test(s)",
      "if (ok) !/x:es\\//.test(s)",
      "x = !/#prototype\\./.test(s)",
      "x = !!/#prototype\\./.test(s)",
      "return !/x:es\\//.test(s)",
      "const t = a && !/x:es\\//.test(s)",
      "x\n++/^x:es\\//.test(y)",
      "x\n--/^x:es\\//.test(y)",
      "x\n!/#prototype\\./.test(y)",
      "x\n!!/#prototype\\./.test(y)",
      "a !== /x:es\\//.test(s)",
      "a != /x:es\\//.test(s)",
      "a + +/x:es\\//.test(s)",
      "a - -/x:es\\//.test(s)",
      "a + /x:es\\//.test(s)",
    ]
    for (const text of prefix) expect(idLiteralFindings(f, `${text}\n`), text).toHaveLength(1)
    // no fragment, a trap after the slash: read as a regex, the comment's quotes would become a string holding the fragment
    const divisions = [
      'const v = a! / b! // "lib:es/"',
      'const v = i++ / n // "lib:es/"',
      'const v = i-- / n // "lib:es/"',
      'const v = a !== b / 2 // "lib:es/"',
      'const v = a != b / 2 // "lib:es/"',
      'const v = a!! / 2 // "lib:es/"',
      'const v = f(x)! / 2 // "lib:es/"',
      'const v = xs[0]! / 2 // "lib:es/"',
      'const v = `a\nb`! / 2 // "lib:es/"',
      'const v = x /* c */ ! / 2 // "lib:es/"',
      'const v = Math.floor(vals[0]! / vals[1]!) // "lib:es/"',
    ]
    for (const text of divisions) expect(idLiteralFindings(f, `${text}\n`), text).toEqual([])
    // Decision 2, design (i): a same-line postfix operator is a division in every valid parse, so the slash is not undecided
    // and spends none of the fork budget; a line break makes the operator a prefix one, so only the regex reading is real
    for (const text of ["a! / 2", "i++ / n", "i-- / n", "a!! / 2", "f()! / 2", "x\n++/re/.test(y)", "x\n!/re/.test(y)"]) expect(lexBoth(text).alts, text).toHaveLength(0)
    expect(idLiteralFindings(f, "const r = a! / b!\n".repeat(40))).toEqual([])
    expect(idLiteralFindings(f, "const r = i++ / n\n".repeat(40))).toEqual([])
    expect(lexBoth("const r = a! / b!\n".repeat(40)).truncated).toBe(false)
    // token level: after a same-line postfix operator the slash is punctuation, after a prefix one it opens a regex
    const slash = (text: string) => lex(text).filter((t: { text: string }) => t.text === "/" || t.text.startsWith("/")).map((t: { type: string }) => t.type)
    expect(slash("a! / 2")).toEqual(["p"])
    expect(slash("a++ / 2")).toEqual(["p"])
    expect(slash("a-- / 2")).toEqual(["p"])
    expect(slash("a!! / 2")).toEqual(["p"])
    expect(slash("a\n++ /x/")).toEqual(["re"])
    expect(slash("a\n!/x/")).toEqual(["re"])
    expect(slash("!/x/")).toEqual(["re"])
    expect(slash("a, !/x/")).toEqual(["re"])
    expect(slash("a ? !/x/ : 1")).toEqual(["re"])
    expect(slash("if (a) !/x/.test(b)")).toEqual(["re"])
    expect(slash("a != /x/")).toEqual(["re"])
    expect(slash("a !== /x/")).toEqual(["re"])
    expect(slash("a ++ + /x/")).toEqual(["re"])
    expect(slash("a + +/x/")).toEqual(["re"])
    expect(slash("return !/x/")).toEqual(["re"])
    expect(slash("`a${b}c`! / 2")).toEqual(["p"])
    // `++` and `--` are one token, `!=` is not a postfix `!`
    expect(lex("a++ + b").map((t: { text: string }) => t.text)).toEqual(["a", "++", "+", "b"])
    expect(lex("a-- - b").map((t: { text: string }) => t.text)).toEqual(["a", "--", "-", "b"])
    expect(lex("a + +b").map((t: { text: string }) => t.text)).toEqual(["a", "+", "+", "b"])
    expect(lex("a !== b").map((t: { text: string }) => t.text)).toEqual(["a", "!", "=", "=", "b"])
    // an undecided closer before the operator keeps both readings (the `}` after `: {` may close a block or an object)
    expect(lexBoth("const k = c ? b : { n: 1 }! / 2 /\n").alts).toHaveLength(1)
    // a hidden id behind the second reading of that undecided closer is still reported
    expect(idLiteralFindings(f, 'const k = c ? b : { n: 1 }! / 2 + "x/y" + "lib:es/m"\n')).toHaveLength(1)
  })

  it("rule (a): the repository's own non-null divisions stay green", () => {
    // not named `file`: the purity tripwire follows a repository-relative constant by name through the whole test file
    const reify = "packages/smt/src/reify.ts"
    const text = readFileSync(join(REPO, reify), "utf8")
    expect(idLiteralFindings(reify, text)).toEqual([])
    const lines = text.split("\n")
    for (const line of [441, 444]) expect(lines[line - 1], `line ${line}`).toMatch(/\]! \/ \w+\[\d\]!/)
    const tokens = lex(text) as { type: string; text: string; line: number }[]
    for (const line of [441, 444]) {
      const slashes = tokens.filter((t) => t.line === line && t.text.startsWith("/"))
      expect(slashes, `line ${line}`).toEqual([expect.objectContaining({ type: "p", text: "/" })])
    }
    expect(lexBoth(text).alts.length).toBeLessThanOrEqual(16)
    expect(lexBoth(text).truncated).toBe(false)
  })

  it("rule (a): a literal inside a group, an indexed array or a template substitution is read as assembled", () => {
    const f = "packages/cli/src/x.ts"
    const red = [
      '("x:" + kind) + "es/"',
      '"x:" + (kind + "es/")',
      '"lib:" + ["es/"][0]',
      "`${\"lib:\"}${\"es/\"}`",
      "`#${\"constructor\"}`",
      '("lib:") + ("es/")',
      '["lib:", ("es/")].join("")',
      "`lib:${\"es/\"}`",
      "`${`lib:${\"es/\"}`}`",
      `${"(".repeat(30)}"lib:"${")".repeat(30)} + "es/"`,
      `"lib:" + ${"(".repeat(30)}"es/"${")".repeat(30)}`,
      '(("x:") + (("es/")))',
      '"x:" + (a, "es/")',
      '"lib:" + ["x:", "es/"][1]',
      '"lib:" + ["x:", "es/"][i]',
      '"lib:" + [a, ["es/"][0]][1]',
      '["lib:", `${"es/"}`].join("")',
      '"lib:".concat(("es/"))',
      '("lib:").concat("es/")',
      '("x:" + ((a, b) + kind)) + "es/"',
      'f("a") + ("x:" + g(1)) + ("es/")',
      'x + ("lib:") + y + ("es/") + z',
      '(c ? "x:" : "y:") + "es/"',
      '"lib:" + (c ? "es/" : "a")',
      '(c ? "lib:" : "a") + "es/"',
      '["lib:"][0] + "es/"',
      'foo\n["lib:", "es/"].join("")',
      'export default ("x:" + k) + "es/"',
      'export default ["x:", "es/"].join("")',
      '[...kind + "x:" + "es/"]',
      `"lib:" + (${Array.from({ length: 70 }, (_, k) => `a${k}`).join(", ")}) + (${Array.from({ length: 70 }, (_, k) => `b${k}`).join(", ")}) + "es/"`,
      '(`x:${c ? "" : ""}es/`)',
      '["a", `x:${c ? "" : ""}es/`].join("")',
      '"lib:" + (c ? "a" : "es/")',
      '"lib:" + (c ? "a" : d ? "b" : "es/")',
      '(x || "lib:") + "es/"',
      '"lib:" + (x ?? "es/")',
      '"lib:" + ["es/"].join("")',
      '"lib:" + ["", "es/"].join("")',
      '"lib:" + ["es/"]',
      '`${"lib:" + "e"}${"s/"}`',
      "`${a}${`lib:`}${`${\"es/\"}`}`",
      '[`${"lib:"}`, "es/"].join("")',
      'f(("x:" + k) + "es/")',
      '(a) => ("x:" + k) + "es/"',
      'return ("x:" + k) + "es/"',
    ]
    for (const text of red) {
      const found = idLiteralFindings(f, `const a = ${text}\n`)
      expect(found.length, text).toBeGreaterThanOrEqual(1)
      for (const line of found) expect(line, text).toContain("assembled")
    }
    // the reading goes to the line of the first piece, whichever group it sits in
    const lines = idLiteralFindings(f, 'const a =\n  (\n    "x:" +\n    kind\n  ) +\n  "es/"\n')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^packages\/cli\/src\/x\.ts:3: id-literal: `x:es\/` assembled/)
    const sub = idLiteralFindings(f, "const a = 1\nconst b = `${\n  \"lib:\"\n}${\n  \"es/\"\n}`\n")
    expect(sub).toHaveLength(1)
    expect(sub[0]).toMatch(/^packages\/cli\/src\/x\.ts:2: /)
    // nesting deeper than the bound is a finding of its own, never a stack overflow
    const deep = idLiteralFindings(f, `const a = ${"(".repeat(70)}"lib:"${")".repeat(70)} + "es/"\n`)
    expect(deep.length).toBeGreaterThanOrEqual(1)
    // a lookup table is one operand, not a product of readings: a hundred elements indexed by a variable are green; two such operands are not read
    const table = (n: number) => `[${Array.from({ length: n }, (_, k) => `"v${k}"`).join(", ")}][i]`
    expect(idLiteralFindings(f, `const a = ${table(100)}\n`)).toEqual([])
    expect(idLiteralFindings(f, `const a = ${table(100)} + "x"\n`)).toEqual([])
    expect(idLiteralFindings(f, `const a = "lib:" + ${table(100)}\n`)).toEqual([])
    const crowded = idLiteralFindings(f, `const a = ${table(20)} + ${table(20)}\n`)
    expect(crowded).toHaveLength(1)
    expect(crowded[0]).toMatch(/^packages\/cli\/src\/x\.ts:1: id-literal: .*cannot read/)
    // every conditional operand doubles the readings: six are read, a seventh makes the chain unreadable
    const ternaries = (n: number) => Array.from({ length: n }, () => '(c ? "a" : "b")').join(" + ")
    expect(idLiteralFindings(f, `const a = ${ternaries(6)} + "x:" + "es/"\n`)).toHaveLength(1)
    expect(idLiteralFindings(f, `const a = ${ternaries(6)}\n`)).toEqual([])
    expect(idLiteralFindings(f, `const a = ${ternaries(7)}\n`)[0]).toMatch(/cannot read/)
    const green = [
      '"a" + (b + "c")',
      "`${\"a\"}${\"b\"}`",
      "`${name}es/`",
      "`${f(\"lib:\")}es/`",
      '("a") + ("b")',
      '(kind === "lib:" ? a : b) + "es/"',
      '(f("lib:")) + "es/"',
      '"lib:" + ["x:", "es/"][0]',
      '"lib:" + ["x:", "y"][i]',
      '["lib:"][0] + "x"',
      '"lib:" + ["a", "es/"].length',
      '"lib:" + ("es/").length',
      '"lib:" + (`q${c ? "es/" : "a"}`)',
      '["lib:", `q${c ? "es/" : "a"}`].join("")',
      '"lib:" + ("es/").trim()',
      '"lib:" + [a][0] + "x"',
      '"lib:" + (c ? "a" : "b")',
      '"lib:" + (a, b)',
      '"lib:" + ()',
      '`${"a"}x:${"b"}`',
      '(a ? "x:" : "y:") + (b ? "p" : "q")',
      '"lib:" + (a + b) + "x"',
      '"lib:" + ["es/"][1]',
    ]
    for (const text of green) expect(idLiteralFindings(f, `const a = ${text}\n`), text).toEqual([])
    // a group in a comment, an assembled text in the catalogue
    expect(idLiteralFindings(f, '// ("x:" + kind) + "es/"\n/* `${"lib:"}${"es/"}` */ const a = 1\n')).toEqual([])
    expect(idLiteralFindings("packages/tsir/src/builtins/ref.ts", 'const a = ("x:" + k) + "es/"\nconst b = `${"lib:"}${"es/"}`\nconst c = "lib:" + ["es/"][0]\n')).toEqual([])
    // one finding per chain, not one more for the group inside it, nor one for each branch that reads a fragment
    expect(idLiteralFindings(f, 'const a = ("lib:" + "es/") + x + ("q" + "r")\n')).toHaveLength(1)
    expect(idLiteralFindings(f, 'const a = (c ? "x:" : "y:") + "es/"\n')).toHaveLength(1)
  })

  it("rule (a): the residue is pinned", () => {
    const f = "packages/cli/src/x.ts"
    // the operands the reader does not read: each is green, and the header's residue bullet names exactly these spellings
    const unread = [
      '"lib:" + f("es/")',
      '"lib:" + g("es/").trim()',
      '"lib:".trim() + "es/"',
      '"lib:" + [..."es/"]',
      '"lib:" + { k: "es/" }.k',
      'const a = "es/"; "lib:" + a',
    ]
    for (const text of unread) expect(idLiteralFindings(f, `${text}\n`), text).toEqual([])
    const header = readFileSync(join(REPO, "scripts/check-builtin-ids.mjs"), "utf8").split("\n").filter((line) => /^ \*/.test(line)).map((line) => line.replace(/^ \*\s*/, "")).join(" ")
    const bullet = (start: string, end: string) => header.slice(header.indexOf(start), header.indexOf(end))
    const named = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1])
    const unreadBullet = bullet("- operands the reader does not read", "- outside the gate's reach")
    expect(named(unreadBullet)).toEqual(unread)
    // the idiom the gate does not chase at all (statement-level accumulation, character arithmetic, other string methods)
    const reach = bullet("- outside the gate's reach", "The assembled-text check does not run")
    for (const text of ['let s = "lib:"; s += "es/"', 'const a = "lib:" + String.fromCharCode(101, 115, 47)', 'const a = "/se:bil".split("").reverse().join("")']) {
      expect(idLiteralFindings(f, `${text}\n`), text).toEqual([])
    }
    for (const spelling of ["s += \"es/\"", "String.fromCharCode", ".split().reverse()"]) expect(named(reach), spelling).toContain(spelling)
    // nothing the Goal or the Why lists is in the residue, and the residue no longer says `x++ / 2` is read as a regex
    const residue = bullet("Closed residue", "The assembled-text check does not run")
    for (const covered of ['("x:" + kind) + "es/"', '"lib:" + ["es/"][0]', '`${"lib:"}${"es/"}`', "`#${\"constructor\"}`", "`x++ / 2`", "x++ / 2 + "]) expect(residue, covered).not.toContain(covered)
    expect(residue).not.toContain("postfix")
    // the covered list names the spellings of both gaps
    const covered = bullet("Covered spellings", "Closed residue")
    for (const spelling of ["b! / 2", "x++ / 2", "f()! / 2", '("x:" + kind) + "es/"', '"x:" + (kind + "es/")', '"lib:" + ["es/"][0]', '`${"lib:"}${"es/"}`', '`#${"constructor"}`']) expect(covered, spelling).toContain(spelling)
  })

  it("rule (a): the bounds are exact, a number is an operand of a chain, an unclosed call is read as no call", () => {
    const f = "packages/cli/src/x.ts"
    // review (T-BLT-28): MAX_NEST is the nesting the reader follows; one level more is a finding of its own, on harmless text too
    expect(MAX_NEST).toBe(64)
    expect(MAX_READINGS).toBe(64)
    expect(idLiteralFindings(f, `const a = ${"(".repeat(MAX_NEST)}"x"${")".repeat(MAX_NEST)} + "y"\n`)).toEqual([])
    const deep = idLiteralFindings(f, `const a = ${"(".repeat(MAX_NEST + 1)}"x"${")".repeat(MAX_NEST + 1)} + "y"\n`)
    expect(deep).toHaveLength(1)
    expect(deep[0]).toMatch(/^packages\/cli\/src\/x\.ts:1: id-literal: .*cannot read/)
    // the line of a "cannot read" finding is the line of the operand that made the chain unreadable
    const table = (n: number) => `[${Array.from({ length: n }, (_, k) => `"v${k}"`).join(", ")}][i]`
    const crowded = idLiteralFindings(f, `const a = 1\nconst b = ${table(20)} +\n  ${table(20)}\n`)
    expect(crowded).toHaveLength(1)
    expect(crowded[0]).toMatch(/^packages\/cli\/src\/x\.ts:3: id-literal: .*cannot read/)
    // a number is an operand that reads as empty, like a name: the chain goes on after it
    for (const text of ['"lib:" + 1 + "es/"', '"x:" + 1.5 + "es/"', '"lib:" + 0x10 + n + "es/"']) expect(idLiteralFindings(f, `const a = ${text}\n`), text).toHaveLength(1)
    // a call, a join or a group that is never closed is not a call: total, no finding where no fragment completes
    for (const text of ['"lib:".concat("es/"', '["lib:"].join(', '"lib:".concat(', '"lib:" + ["es/"', '("lib:" + "es/"']) {
      const found = idLiteralFindings(f, `const a = ${text}\n`)
      expect(Array.isArray(found), text).toBe(true)
    }
    expect(idLiteralFindings(f, 'const a = "lib:".concat("es/"\n')).toEqual([])
    expect(idLiteralFindings(f, 'const a = ["lib:"].join(\n')).toEqual([])
  })

  it("rule (a): the new readings run in a planted file of the sandbox gate", () => {
    const plants = [
      'export const g1a = b! / 2 + "x/y" + "lib:es/m"',
      'export const g1b = x++ / 2 + "a/b" + "x:es/c"',
      'export const g1c = x-- / 2 + "a/b" + "#prototype."',
      'export const g1d = vals[0]! / vals[1]! + "x/y" + "lib:es/m"',
      'export const g1e = f()! / 2 + "x/y" + "lib:es/m"',
      'export const g2a = ("x:" + kind) + "es/"',
      'export const g2b = "x:" + (kind + "es/")',
      'export const g2c = "lib:" + ["es/"][0]',
      "export const g2d = `${\"lib:\"}${\"es/\"}`",
      "export const g2e = `#${\"constructor\"}`",
      'export const g2f = (c ? "x:" : "y:") + "es/"',
    ]
    for (const plant of plants) {
      const root = sandbox()
      const file = join(root, FRONT_FILE)
      const before = readFileSync(file, "utf8")
      writeFileSync(file, `${before}\n${plant}\n`)
      const line = before.split("\n").length + 1
      const red = gate(root)
      expect(red.status, plant).toBe(1)
      expect(red.stderr, plant).toContain(`${FRONT_FILE}:${line}: id-literal`)
    }
    // a division followed by a comment that quotes an id is not code: the sandbox gate stays green on it
    const root = sandbox()
    const file = join(root, FRONT_FILE)
    writeFileSync(file, `${readFileSync(file, "utf8")}\nexport const g1f = b! / 2 // "lib:es/m"\nexport const g1g = i++ / n // "x:es/m"\n`)
    expect(gate(root).status).toBe(0)
  })

  it("self-test: every new capability has a red and a green sample", () => {
    const source = readFileSync(join(REPO, "scripts/check-builtin-ids.mjs"), "utf8")
    const samples = [...source.matchAll(/expect\("([^"]+)"/g)].map((m) => m[1])
    for (const name of [
      "a: a slash after a postfix ! is a division",
      "a: a slash after a postfix ++ is a division",
      "a: a division after a postfix operator is not a regex",
      "a: a regex after a prefix ! stays a regex",
      "a: a regex after ++ on a new line stays a regex",
      "a: id split through a group",
      "a: an unrelated group",
      "a: id split through an indexed array",
      "a: the indexed element only",
      "a: id split through template substitutions",
      "a: a substitution that holds a name",
      "a: id split through a conditional",
      "a: a call's arguments are not read",
    ]) expect(samples, name).toContain(name)
    expect(selfTest()).toEqual([])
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

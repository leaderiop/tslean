import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"

import * as builtinIds from "../scripts/check-builtin-ids.mjs"
import { assembledStats, catalogueImportFindings, findAll, main, formSpecFindings, idLiteralFindings, lex, lexBoth, MAX_NEST, ownerAliasFindings, parseFormIds, selfTest, SPEC_SOURCES } from "../scripts/check-builtin-ids.mjs"
import { builtinRef } from "../packages/tsir/src/builtins/ref.ts"
import { run as runStep83, title as step83Title } from "../scripts/check-steps/83-builtin-ids.mjs"
import { present } from "./support/present.ts"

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
    // found by their text, not by number: any edit above them moves them
    const divisions = text.split("\n").flatMap((line, i) => (/\]! \/ \w+\[\d\]!/.test(line) ? [i + 1] : []))
    expect(divisions).toHaveLength(2)
    const tokens = lex(text) as { type: string; text: string; line: number }[]
    for (const line of divisions) {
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
    // T-BLT-30: two lookup tables, and any number of conditional operands, are not a finding (the readings are a set of matcher states, never counted)
    expect(idLiteralFindings(f, `const a = ${table(20)} + ${table(20)}\n`)).toEqual([])
    expect(idLiteralFindings(f, `const a = ${table(20)} + ${table(20)} + "lib:" + "es/"\n`)).toHaveLength(1)
    const ternaries = (n: number) => Array.from({ length: n }, () => '(c ? "a" : "b")').join(" + ")
    expect(idLiteralFindings(f, `const a = ${ternaries(6)} + "x:" + "es/"\n`)).toHaveLength(1)
    expect(idLiteralFindings(f, `const a = ${ternaries(6)}\n`)).toEqual([])
    expect(idLiteralFindings(f, `const a = ${ternaries(7)}\n`)).toEqual([])
    expect(idLiteralFindings(f, `const a = ${ternaries(7)} + "x:" + "es/"\n`)).toHaveLength(1)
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
    // T-BLT-30: the readings bound is gone (readings are a set of matcher states, so nothing can exceed a count); only the nesting bound is a finding
    expect("MAX_READINGS" in builtinIds).toBe(false)
    expect(idLiteralFindings(f, `const a = ${"(".repeat(MAX_NEST)}"x"${")".repeat(MAX_NEST)} + "y"\n`)).toEqual([])
    const deep = idLiteralFindings(f, `const a = ${"(".repeat(MAX_NEST + 1)}"x"${")".repeat(MAX_NEST + 1)} + "y"\n`)
    expect(deep).toHaveLength(1)
    expect(deep[0]).toMatch(/^packages\/cli\/src\/x\.ts:1: id-literal: .*cannot read/)
    // the line of a "cannot read" finding is the line of the operand that made the chain unreadable
    // (the 65th group opens on line 3: the finding names that line, not the line the chain starts on)
    const lined = idLiteralFindings(f, `const a = 1\nconst b = ${"(".repeat(MAX_NEST)}\n  ("x")${")".repeat(MAX_NEST)}\n`)
    expect(lined).toHaveLength(1)
    expect(lined[0]).toMatch(/^packages\/cli\/src\/x\.ts:3: id-literal: .*cannot read/)
    expect(lined[0]).not.toContain("ways")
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

  it("rule (a): a long run of independent conditional or logical values is not a finding, and a fragment behind it still is", () => {
    const f = "packages/cli/src/x.ts"
    const on = '${c ? "ON" : "OFF"}'
    const status = (n: number, before = "", after = "") => `\`${before}${Array.from({ length: n }, (_, k) => `s${k}: ${on};`).join(" ")}${after}\``
    // green: ordinary status lines, 2^n readings each, no fragment anywhere
    for (const n of [7, 30, 200]) {
      expect(idLiteralFindings(f, `const a = ${status(n)}\n`), `${n} conditionals in a template`).toEqual([])
      expect(idLiteralFindings(f, `const a = ${status(n)} + "tail"\n`), `${n} conditionals then a piece`).toEqual([])
    }
    const element = (k: number) => [`c${k} ? "x" : "y"`, `p${k} || "x"`, `q${k} ?? "y"`, `c${k} && "z"`][k % 4]
    for (const n of [10, 100]) expect(idLiteralFindings(f, `const a = [${Array.from({ length: n }, (_, k) => element(k)).join(", ")}]\n`), `${n} elements`).toEqual([])
    const operands = (n: number) => Array.from({ length: n }, (_, k) => (k % 2 === 0 ? `(p${k} || "x")` : `(q${k} ?? "y")`)).join(" + ")
    expect(idLiteralFindings(f, `const a = "a" + ${operands(80)}\n`)).toEqual([])
    // green: the shape of each of the five external expressions that went red under T-BLT-28 (one expression each, never their text)
    const shapes = [
      // deepseek-harness scripts/check-workspace-constraints.ts:222: an array of spread conditionals
      `const files = [\n  "lib/index.js",\n  ...m.exports?.["./invariant"] ? ["lib/invariant.js"] : [],\n  ...m.bin ? ["lib/bin.js"] : [],\n${Array.from({ length: 10 }, (_, k) => `  ...pick(m, "./s${k}") === "./lib/s${k}.js" ? ["lib/s${k}.js"] : [],`).join("\n")}\n  ...extras,\n]`,
      // deepseek-harness scripts/persistence-changes.ts:643: strings and templates with a conditional each
      `const lines = ['---', \`description: \${JSON.stringify(zh ? 'a' : 'b')}\`, 'kind: x', '', \`# \${c.id}\`, zh ? \`[E](\${c.id}.md) | z\` : \`E | [z](\${c.id}.zh.md)\`, \`- [\${zh ? 'a' : 'b'}](#d)\`, \`- [\${comp}](#c)\`, \`## \${zh ? 'a' : 'b'}\`, p?.a ?? PLACEHOLDER, '## ' + (zh ? 'a' : 'b'), p?.b ?? OTHER, \`## \${zh ? 'c' : 'd'}\`, zh ? 'n' : 'm'].join('\\n')`,
      // better-auth packages/better-auth/src/api/routes/error.ts:24: a template with a logical default in every declaration
      `const html = \`<style>\n${Array.from({ length: 12 }, (_, k) => `  --v${k}: \${custom?.k${k}?.x || "d${k}"};`).join("\n")}\n</style>\``,
      // opentui packages/examples/src/core-plugin-slots-demo.ts:159: an array of templates, each with an ON / OFF conditional
      `const content = [\n  "Demo",\n  "",\n${Array.from({ length: 9 }, (_, k) => `  \`Plugin ${k}: \${enabled${k} ? "ON" : "OFF"} (press ${k})\`,`).join("\n")}\n  "Press x to reset.",\n].join("\\n")`,
      // Sanofi genai-front-web src/lib/pdf.ts:152: a stylesheet template with a conditional declaration per rule
      `const css = \`\n${Array.from({ length: 14 }, (_, k) => `  .r${k} { color: red; \${printOptimized ? 'page-break-inside: avoid;' : ''} }`).join("\n")}\n  \${customCSS}\`;`,
    ]
    for (const [k, shape] of shapes.entries()) expect(idLiteralFindings(f, `${shape}\n`), `external shape ${k + 1}`).toEqual([])
    // red: the same runs with a piece that completes a fragment before, after or inside them, at the right line and as "assembled"
    const redLine = (text: string, label: string) => {
      const found = idLiteralFindings(f, `const x = 1\n${text}\n`)
      expect(found, label).toHaveLength(1)
      expect(found[0], label).toMatch(/^packages\/cli\/src\/x\.ts:2: id-literal: .* assembled/)
    }
    for (const n of [7, 30, 200]) {
      redLine(`const a = "lib:" + ${status(n, "es/")}`, `${n} conditionals after a piece, fragment completed by the template start`)
      redLine(`const a = ${status(n, "", " lib:")} + "es/"`, `${n} conditionals before a piece`)
      redLine(`const a = \`lib:${Array.from({ length: n }, (_, k) => `\${c${k} ? "a" : ""}`).join("")}es/\``, `${n} conditionals between the pieces of one template`)
    }
    redLine(`const a = "lib:" + [${Array.from({ length: 100 }, (_, k) => `c${k} ? "es/" : "q"`).join(", ")}].join("") + "x"`, "fragment inside an array of 100 conditionals")
    redLine(`const a = "lib:" + [${Array.from({ length: 100 }, (_, k) => (k === 0 ? 'c ? "es/" : "q"' : element(k))).join(", ")}]`, "array of 100 conditionals, the first completes")
    redLine(`const a = "lib:" + ${operands(80)} + "es/"`, "80 logical operands between the pieces")
    redLine(`const a = ${Array.from({ length: 100 }, () => '(c ? "a" : "b")').join(" + ")} + "lib:" + (c ? "es/" : "")`, "a completing conditional after 100 independent ones")
    // a fragment reachable through exactly one of 2^n readings is found without enumerating them
    const pad = Array.from({ length: 100 }, () => '(c ? "q" : "r")').join(" + ")
    redLine(`const a = ${pad} + (c0 ? "li" : "x") + (c1 ? "b:" : "y") + (c2 ? "e" : "z") + (c3 ? "s/" : "w")`, "exactly one of 2^104 readings")
    redLine(`const a = ${[..."lib:es/"].map((ch, k) => `(c${k} ? "${ch}" : "0")`).join(" + ")}`, "one character per conditional, exactly one of 2^7 readings")
    redLine(`const a = ${pad} + ${[..."x:es/"].map((ch, k) => `(c${k} ? "${ch}" : "0")`).join(" + ")} + ${pad}`, "exactly one reading, padding on both sides")
    // the completed flag is sticky and the matcher state survives separators: a fragment found early is not lost by later, longer readings
    redLine(`const a = "lib:" + "es/" + ${Array.from({ length: 100 }, () => '(c ? "a" : "b")').join(" + ")}`, "a fragment completed early stays found")
    // 100 conditionals that can never read empty keep the halves of a fragment apart
    expect(idLiteralFindings(f, `const a = (c ? "lib:" : "") + ${pad} + (c ? "es/" : "")\n`)).toEqual([])
    // nesting is the only thing that cannot be read: 65 levels is a finding on the right line, 64 levels is green
    expect(idLiteralFindings(f, `const a = ${"(".repeat(MAX_NEST)}"x"${")".repeat(MAX_NEST)} + "y"\n`)).toEqual([])
    const deep = idLiteralFindings(f, `const x = 1\nconst a = ${"(".repeat(MAX_NEST + 1)}"x"${")".repeat(MAX_NEST + 1)} + "y"\n`)
    expect(deep).toHaveLength(1)
    expect(deep[0]).toMatch(/^packages\/cli\/src\/x\.ts:2: id-literal: .*cannot read/)
    expect(deep[0]).not.toMatch(/ways|readings/)
    // the same bound for template substitutions and array elements: 64 nested levels are read, the 65th is a finding
    const nested: [string, (n: number) => string][] = [
      ["arrays", (n) => `${"[".repeat(n)}"x"${"]".repeat(n)}`],
      ["groups in arrays", (n) => `${"[(".repeat(Math.floor(n / 2))}"x"${")]".repeat(Math.floor(n / 2))}`],
      // (the lexer reads a template nested deeper than 64 levels as text, so substitutions share the bound with the groups inside them)
      ["substitutions and groups", (n) => `${"`${".repeat(n / 2)}${"(".repeat(n / 2)}"x"${")".repeat(n / 2)}${"}`".repeat(n / 2)}`],
    ]
    for (const [name, make] of nested) {
      expect(idLiteralFindings(f, `const a = ${make(MAX_NEST)} + "y"\n`), `${name}: ${MAX_NEST} levels`).toEqual([])
      const over = idLiteralFindings(f, `const a = ${make(MAX_NEST + 2)} + "y"\n`)
      expect(over, `${name}: ${MAX_NEST + 2} levels`).toHaveLength(1)
      expect(over[0], name).toMatch(/cannot read/)
    }
    // a condition before `?` is not a value, and `?.5` is a conditional, not an optional chain
    expect(idLiteralFindings(f, 'const a = ("lib:" + c ?.5 : "x") + "es/"\n')).toEqual([])
    expect(idLiteralFindings(f, 'const a = ("lib:" + c?.d : "x") + "es/"\n')).toHaveLength(1)
  })

  it("rule (a): the cost is linear in the nesting, on every hostile shape", () => {
    const shapes: Record<string, (n: number) => string> = {
      'nested "a" + (': (n) => `${'"a" + ('.repeat(n)}"b"${")".repeat(n)}`,
      "nested conditional in a chain": (n) => `"a" + ${'(c ? "a" : '.repeat(n)}"b"${")".repeat(n)}`,
      "nested [..].join": (n) => `${"[".repeat(n)}"a"${'].join("")'.repeat(n)}`,
      "nested ${": (n) => `${"`${".repeat(n)}"a"${"}`".repeat(n)}`,
      "nested f(": (n) => `${"f(".repeat(n)}"a"${")".repeat(n)}`,
      "flat chain": (n) => `${'"a" + '.repeat(n)}"b"`,
      "flat chain of non-null operands": (n) => `${'"a" + x! + '.repeat(n)}"b"`,
      "flat chain of unary operands": (n) => `${'"a" + -x + !y + typeof z + '.repeat(n)}"b"`,
      "long array joined by a long separator": (n) => `[${'"a", '.repeat(n)}"b"].join(${'"s" + '.repeat(50)}"t")`,
    }
    for (const [name, make] of Object.entries(shapes)) {
      const sizes = name.startsWith("long array") ? [2000, 4000, 8000] : [1500, 3000, 6000]
      const [n1, n2, n4] = sizes.map((n) => assembledStats(make(n)).steps)
      const tokens = (lex(make(sizes[0]!)) as unknown[]).length
      // the counter is live and proportional to the input: at least one step per token pair, at most a small constant per token
      expect(n1, name).toBeGreaterThan(tokens / 4)
      expect(n1, name).toBeLessThan(tokens * 6)
      // doubling the input at most about doubles the work, quadrupling at most about quadruples it
      expect(present(n2) / present(n1), `${name}: 2n / n`).toBeLessThan(2.5)
      expect(present(n4) / present(n1), `${name}: 4n / n`).toBeLessThan(5)
    }
    // the work per token does not grow with the nesting depth either: 6000 levels cost no more per token than 1500
    const per = (n: number) => assembledStats(present(shapes['nested "a" + ('])(n)).steps / n
    expect(per(6000) / per(1500)).toBeLessThan(1.5)
  })

  it("rule (a): a unary, postfix, typeof, void, await, new or optional-chain operand does not end the chain", () => {
    const f = "packages/cli/src/x.ts"
    const red = [
      '"lib:" + kind! + "es/"',
      '"lib:" + x++ + "es/"',
      '"lib:" + !x + "es/"',
      '"lib:" + -x + "es/"',
      '"lib:" + void 0 + "es/"',
      '"lib:" + await x + "es/"',
      '"lib:" + new Foo() + "es/"',
      '"lib:" + x?.y + "es/"',
      '"lib:" + (x)! + "es/"',
      '"lib:" + x.y!.z + "es/"',
      '"lib:" + typeof x + "es/"',
      // the other prefix and postfix operators
      '"lib:" + ~x + "es/"',
      '"lib:" + +x + "es/"',
      '"lib:" + ++x + "es/"',
      '"lib:" + --x + "es/"',
      '"lib:" + x-- + "es/"',
      '"lib:" + delete o.k + "es/"',
      '"lib:" + - -x + "es/"',
      '"lib:" + + +x + "es/"',
      '"lib:" + x?.[0] + "es/"',
      '"lib:" + x?.(1) + "es/"',
      '"lib:" + x?.y?.z! + "es/"',
      '"lib:" + this.k + "es/"',
      '"lib:" + /re/.source + "es/"',
      '"lib:" + `${x}`.length + "es/"',
      '"lib:" + tag`t` + "es/"',
      '"lib:" + x! + "es/" + y!',
      // a product operand reads as empty and the chain goes on (Decision 3: * / % ** belong to the operand and make it opaque)
      '"lib:" + x * 2 + "es/"',
      '"lib:" + x / 2 + "es/"',
      '"lib:" + x % 2 + "es/"',
      '"lib:" + x ** 2 + "es/"',
      '"lib:" + 2 * -x! + "es/"',
      '"lib:" + { k: 1 }.k + "es/"',
      '"lib:" + function () { return "es/" }() + "es/"',
      '"lib:" + class {} + "es/"',
      '"lib:" + a! + b?.c + "es/"',
      // the operand is a literal or a group behind an assertion: still read
      '"lib:" + "es/"!',
      '"lib:" + ("es/")!',
      '"lib:"! + "es/"',
      // inside a template substitution, a group, .concat and .join arguments
      "`lib:${kind!}es/`",
      "`lib:${-x}es/`",
      "`lib:${x?.y}es/`",
      '("lib:" + kind! + "es/")',
      '(c ? "lib:" + kind! + "es/" : "")',
      '"lib:".concat(kind!, "es/")',
      '"lib:".concat(x?.y + "es/")',
      '["lib:", kind!, "es/"].join("")',
      '["lib:", -x, "es/"].join("")',
      '["lib:", "es/"].join(kind!)',
      '"lib:" + ["es/", kind!][0]',
      '"lib:" + (kind! + "es/")',
      '"lib:" + (x?.y) + "es/"',
      // a chain inside a bracket the reader does not follow is still a chain of its own
      'f("lib:" + "es/")',
      '("x:" + "es/").length',
      '({ k: "lib:" + "es/" })',
      '!("lib:" + "es/")',
      'x * ("lib:" + "es/")',
      '[1, "lib:" + "es/"][0]',
      'function () { return "lib:" + "es/" }',
      // the left operand of ?? is a value too, a long first piece does not hide the end it leaves
      '("lib:" ?? x) + "es/"',
      `"${"x".repeat(100)} lib:" + "es/"`,
      `"${"x".repeat(100)}" + "lib:" + "es/"`,
      // a separator that reads several ways is applied to every state
      '["lib:", "es/"].join(c ? "" : "-")',
      '[c ? "li" : "x", "b:", "es/"].join(d ? "" : "-")',
      '["l", "i", "b", ":", "e", "s", "/"].join(c ? "" : "-")',
    ]
    for (const text of red) {
      const found = idLiteralFindings(f, `const a = ${text}\n`)
      expect(found, text).toHaveLength(1)
      expect(found[0], text).toMatch(/^packages\/cli\/src\/x\.ts:1: id-literal: .* assembled/)
    }
    // the line is the line of the first piece
    const lined = idLiteralFindings(f, 'const a = 1\nconst b =\n  "lib:" +\n  kind! +\n  "es/"\n')
    expect(lined).toHaveLength(1)
    expect(lined[0]).toMatch(/^packages\/cli\/src\/x\.ts:3: /)
    const green = [
      '"a" + kind! + "b"',
      '"a" + x++ + "b"',
      '"a" + !x + "b"',
      '"a" + typeof x + "b"',
      `"a" + ${Array.from({ length: 50 }, (_, k) => ["kind!", "x++", "!x", "-x", "void 0", "await x", "new Foo()", "x?.y", "(x)!", "typeof x"][k % 10]).join(" + ")} + "b"`,
      // the call-argument residue stays: a call's arguments are never read
      '"lib:" + f("es/")',
      '"lib:" + f(x)! + "x"',
      '"lib:" + x(1).y("es/") + "x"',
      '"lib:" + new Foo("es/") + "x"',
      // a lower-precedence operator ends the chain
      '"lib:" + x - "es/"',
      '"lib:" - x + "es/"',
      '"lib:" + x < "es/"',
      '"lib:" + x == "es/"',
      '"lib:" + x && "es/"',
      '"lib:" + x ? "es/" : "q"',
      '"lib:" + x, "es/"',
      'y = "lib:" + x; z = "es/"',
      '"lib:" + x\n++y\nconst w = "es/"',
      'f("lib:" + x != "es/")',
      '"lib:" + x! != "es/"',
      's += "lib:"; s += "es/"',
    ]
    for (const text of green) expect(idLiteralFindings(f, `const a = ${text}\n`), text).toEqual([])
    // a prefix `++` on a new line starts a new statement: the chain ended before it
    expect(idLiteralFindings(f, 'const a = "lib:" + x\n++y\n+ "es/"\n')).toEqual([])
    // `+ +x` is a binary plus then a unary plus; `x++ + y` a postfix then a binary plus
    expect(idLiteralFindings(f, 'const a = "lib:" + +x + "es/"\n')).toHaveLength(1)
    expect(idLiteralFindings(f, 'const a = "lib:" + x++ + "es/"\n')).toHaveLength(1)
    expect(idLiteralFindings(f, 'const a = "lib:" + x ++ + "es/"\n')).toHaveLength(1)
  })

  it("rule (a): a word after a dot is a property name, and export default starts a regular expression", () => {
    const f = "packages/cli/src/x.ts"
    const red = [
      "export default /x:es\\//.test(s)",
      'o.in / 2 + "x/y" + "lib:es/m"',
      'a?.in / 2 + "x/y" + "lib:es/m"',
      ...["of", "void", "typeof", "new", "delete", "await", "yield", "else", "return", "default", "in", "case", "throw", "instanceof", "do"].map((word) => `o.${word} / 2 + "x/y" + "lib:es/m"`),
      ...["in", "of", "return", "typeof"].map((word) => `a?.${word} / 2 + "x/y" + "lib:es/m"`),
      'o.in! / 2 + "x/y" + "lib:es/m"',
      'o.return++ / 2 + "x/y" + "lib:es/m"',
      'o.typeof(a) / 2 + "x/y" + "lib:es/m"',
      'o.if(a) / 2 + "x/y" + "lib:es/m"',
      'class A extends ns.default {\n}\n/x:es\\//.test(s)',
      // the keywords that must keep reading a regular expression
      "return /x:es\\//.test(s)",
      "typeof /x:es\\//",
      "case 1: /x:es\\//",
      "else /x:es\\//.test(s)",
      "a ? b : /x:es\\//.test(s)",
      "void /x:es\\//",
      "throw /x:es\\//",
      "x = a in /x:es\\//",
      "export default /x:es\\//",
      "switch (a) { default: /x:es\\//.test(s) }",
      "...[/x:es\\//]",
      "a?.b + /x:es\\//.test(s)",
    ]
    for (const text of red) {
      const found = idLiteralFindings(f, `${text}\n`)
      expect(found.length, text).toBeGreaterThanOrEqual(1)
      expect(found[0], text).toMatch(/^packages\/cli\/src\/x\.ts:\d+: id-literal: /)
    }
    // false reds: the slash after a property name divides, and the comment stays a comment
    const green = [
      'o.return / 2 // "lib:es/"',
      'o.in / 2 // "x:es/m"',
      'a?.in / 2 // "lib:es/"',
      'o.of / 2 // "lib:es/"',
      'o.typeof / 2 // "lib:es/"',
      'o.default / 2 // "lib:es/"',
      'o.if (x) / 2 // "lib:es/"',
      'o.while (x) / 2 // "lib:es/"',
      'o.for (x) / 2 // "lib:es/"',
      'o.with (x) / 2 // "lib:es/"',
      'o.in++ / 2 // "lib:es/"',
      'o?.return / 2 // "lib:es/"',
      // a conditional whose true branch is the number .5 is not an optional chain, and the number divides
      'a ?.5 / 2 : 1 // "lib:es/"',
      'a ?.5 : 1 / 2 // "lib:es/"',
      // a spread of a keyword-looking name still reads its expression
      'f(...await g() / 2) // "lib:es/"',
    ]
    for (const text of green) expect(idLiteralFindings(f, `const v = ${text}\n`), text).toEqual([])
    // token level: the slash after a property name is punctuation, after a keyword a regular expression
    const slashKinds = (text: string) => (lex(text) as { type: string; text: string }[]).filter((t) => t.text.startsWith("/")).map((t) => t.type)
    expect(slashKinds("o.in / 2")).toEqual(["p"])
    expect(slashKinds("a?.in / 2")).toEqual(["p"])
    expect(slashKinds("o.default / 2")).toEqual(["p"])
    expect(slashKinds("a ?.5 : 1 / 2")).toEqual(["p"])
    expect(slashKinds("x in /a/")).toEqual(["re"])
    expect(slashKinds("export default /a/")).toEqual(["re"])
    expect(slashKinds("[...in / 2]")).toEqual(["re"])
    // the optional chain is two tokens, `?.5` is a conditional and a number
    expect((lex("a ?.5 : 1") as { text: string }[]).map((t) => t.text)).toEqual(["a", "?", ".", "5", ":", "1"])
    expect((lex("a?.in") as { text: string }[]).map((t) => t.text)).toEqual(["a", "?", ".", "in"])
    // a header keyword after a dot opens no header, and a block keyword after a dot opens no block
    expect(slashKinds("o.if (a) /x/ 2")).toEqual(["p", "p"])
    expect(slashKinds("if (a) /x/.test(b)")).toEqual(["re"])
  })

  it("rule (a): the lexer misreads that remain are fixed or listed in the header, and each is pinned", () => {
    // the verdict of the TypeScript 5.9 parser (the regular-expression literals it reads) for each spelling, and the lexer's
    const regexes = (text: string) => (lex(text) as { type: string; text: string }[]).filter((t) => t.type === "re").map((t) => t.text)
    const fixed: [string, string[]][] = [
      // a function or class expression is an expression: its `}` ends an expression, so the slash divides
      ["x = async function () {}\n/re/.test(x)", []],
      ["x = function () {}\n/re/.test(x)", []],
      ["x = async function () {} / 2 / 3", []],
      ["x = function () {} / 2 / 3", []],
      ["x = function f() {} / 2 / 3", []],
      ["x = class {} / 2 / 3", []],
      ["x = class A {} / 2 / 3", []],
      ["x = class A extends B {} / 2 / 3", []],
      ["(function () {} / 2 / 3)", []],
      ["f(function () {} / 2 / 3)", []],
      ["x = [function () {} / 2 / 3]", []],
      ["x = a || function () {} / 2 / 3", []],
      ["return function () {} / 2 / 3", []],
      ["new function () {} / 2 / 3", []],
      ["new class {} / 2 / 3", []],
      ["x = function (): { a: number } {} / 2 / 3", []],
      ["x = function <T extends { a: 1 }>(): T {} / 2 / 3", []],
      ["x = class A<T extends { a: 1 }> {} / 2 / 3", []],
      ["x = class extends mixin({ a: 1 }) {} / 2 / 3", []],
      ["x = { m() {} } / 2 / 3", []],
      // a declaration ends a statement: the next line may start a regular expression
      ["function f() {}\n/re/.test(x)", ["/re/"]],
      ["function () {}\n/re/.test(x)", ["/re/"]],
      ["async function () {}\n/re/.test(x)", ["/re/"]],
      ["async function f() {}\n/re/.test(x)", ["/re/"]],
      ["class {} / 2 / 3", ["/ 2 /"]],
      ["class A {} / 2 / 3", ["/ 2 /"]],
      ["class A {}\n/re/.test(x)", ["/re/"]],
      ["export default async function () {}\n/re/.test(x)", ["/re/"]],
      ["export default function () {}\n/re/.test(x)", ["/re/"]],
      ["export default class {}\n/re/.test(x)", ["/re/"]],
      ["export default function () {} / 2 / 3", ["/ 2 /"]],
      ["export default (function () {}) / 2 / 3", []],
      ["if (a) function f() {}\n/re/.test(x)", ["/re/"]],
      ["export async function f() {}\n/re/.test(x)", ["/re/"]],
      ["abstract class A {}\n/re/.test(x)", ["/re/"]],
      ["declare function f(): void\n/re/.test(x)", ["/re/"]],
      ["function f(): { a: number } {}\n/re/.test(x)", ["/re/"]],
      ["{}\nfunction g() {}\n/re/.test(x)", ["/re/"]],
      // yield and await are keywords in a generator, an async function and every module
      ["function* g() { yield /re/ }", ["/re/"]],
      ["async function f() { await /re/ }", ["/re/"]],
      ["const f = async () => await /re/", ["/re/"]],
    ]
    for (const [text, want] of fixed) expect(regexes(text), text).toEqual(want)
    // the lexer cannot know: a function after `:` is an expression (`k: function`, `a ? b : function`) or a declaration (`case 1: function`)
    for (const text of ["x = a ? b : function () {} / 2 / 3", "o = { k: function () {} / 2 / 3 }", "x = a ? b : class {} / 2 / 3"]) {
      expect(lexBoth(text).alts, text).toHaveLength(1)
    }
    expect(lexBoth("case 1: function f() {}\n/re/.test(x)").alts).toHaveLength(1)
    // a keyword that never gets a body (an overload signature) leaves nothing pending for the next statement
    expect(lexBoth("lab: function f(): void;\nif (x) {}\n/re/.test(x)").alts).toHaveLength(0)
    // ... and a fragment behind either reading is found
    expect(idLiteralFindings("packages/cli/src/x.ts", "x = a ? b : function () {}\n/x:es\\//.test(s)\n")).toHaveLength(1)
    // the residue: yield and await as plain identifiers (a script, never a module) are read as keywords
    const residue: [string, string[], string[]][] = [
      ["yield / 2 / 3", ["/ 2 /"], []],
      ["await / 2 / 3", ["/ 2 /"], []],
      ["of / 2 / 3", ["/ 2 /"], []],
    ]
    for (const [text, got, parser] of residue) {
      expect(regexes(text), text).toEqual(got)
      expect(regexes(text), text).not.toEqual(parser)
    }
    // the header names exactly the residue and none of the fixed spellings
    const header = readFileSync(join(REPO, "scripts/check-builtin-ids.mjs"), "utf8").split("\n").filter((line) => /^ \*/.test(line)).map((line) => line.replace(/^ \*\s*/, "")).join(" ")
    const bullet = (start: string, end: string) => header.slice(header.indexOf(start), header.indexOf(end))
    const named = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1])
    const keywordBullet = bullet("- the words yield, await and of", "- operands the reader does not read")
    expect(named(keywordBullet)).toEqual(["yield / 2", "await / 2", "of / 2"])
    expect(residue.map(([text]) => text.replace(/ \/ 3$/, ""))).toEqual(named(keywordBullet))
    const residueText = bullet("Closed residue", "The assembled-text check does not run")
    for (const fixedSpelling of ["x = class {} / 2", "x = function () {} / 2", "async function () {}", "export default /", "o.in / 2", "o.return"]) expect(residueText, fixedSpelling).not.toContain(fixedSpelling)
    // the covered list names the new capabilities
    const covered = bullet("Covered spellings", "Closed residue")
    for (const spelling of ['"lib:" + kind! + "es/"', "o.in / 2", "export default /re/", "x = class {} / 2", "x = function () {} / 2"]) expect(covered, spelling).toContain(spelling)
  })

  it("rule (a): review pins: a fragment completed through a failure link or after a long piece, a numeric index of two digits, and a declaration after a line end", () => {
    const f = "packages/cli/src/x.ts"
    const red = (text: string) => expect(idLiteralFindings(f, `const a = ${text}\n`), text).toHaveLength(1)
    // the matcher falls back along a failure link: `lib:es` cannot continue with a backslash, its suffix `:es` can (`:es\/`)
    red(String.raw`"lib:es" + "\/"`)
    red(String.raw`"x:es:es" + "\/"`)
    // only the last characters of a long piece matter, and all of the fragment prefix that is there: `#proto` is six, the piece is 24
    red('"zzzzzzzzzzzzzzzzzz#proto" + "type"')
    red('`zzzzzzzzzzzzzzzzzz#constr${"uctor"}`')
    // `new.target` is a member of a meta property, not the prefix operator `new`
    red('"lib:" + new.target + "es/"')
    // an index of two digits picks one element, it is not read as "every element"
    const table = (index: number) => `"lib:" + ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "es/", "x"][${index}]`
    red(table(10))
    expect(idLiteralFindings(f, `const a = ${table(11)}\n`)).toEqual([])
    // a function declaration after a line end (`]`, or a property named like a keyword) is a statement: the slash after its body is a regex
    for (const text of ["[1]\nfunction f() {}\n/x:es\\//.test(s)", "o.return\nfunction f() {}\n/x:es\\//.test(s)"]) expect(idLiteralFindings(f, `${text}\n`), text).toHaveLength(1)
  })


  it("rule (a): the new readings run in a planted file of the sandbox gate", () => {
    const conditionals = (n: number) => Array.from({ length: n }, () => '(c ? "a" : "b")').join(" + ")
    const red = [
      'export const h1 = "lib:" + kind! + "es/"',
      'export default /x:es\\//.test(s)',
      'export const h3 = o.in / 2 + "x/y" + "lib:es/m"',
      `export const h4 = ${conditionals(100)} + "lib:" + (c ? "es/" : "")`,
      'export const h5 = "lib:" + typeof x + "es/"',
      'export const h6 = a?.return / 2 + "x/y" + "lib:es/m"',
    ]
    for (const plant of red) {
      const root = sandbox()
      const file = join(root, FRONT_FILE)
      const before = readFileSync(file, "utf8")
      writeFileSync(file, `${before}\n${plant}\n`)
      const line = before.split("\n").length + 1
      const result = gate(root)
      expect(result.status, plant).toBe(1)
      expect(result.stderr, plant).toContain(`${FRONT_FILE}:${line}: id-literal`)
    }
    const green = [
      `export const k1 = \`${Array.from({ length: 30 }, (_, k) => `s${k}: \${c ? "ON" : "OFF"}`).join(" ")}\``,
      'export const k2 = o.return / 2 // "lib:es/"',
      'export const k3 = "a" + kind! + "b"',
      `export const k4 = [${Array.from({ length: 100 }, (_, k) => `c${k} ? "x" : "y"`).join(", ")}]`,
    ]
    const root = sandbox()
    const file = join(root, FRONT_FILE)
    writeFileSync(file, `${readFileSync(file, "utf8")}\n${green.join("\n")}\n`)
    const result = gate(root)
    expect(result.status, result.stderr).toBe(0)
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
      "a: many independent conditionals are not a finding",
      "a: a fragment behind many conditionals is found",
      "a: id split through a non-null operand",
      "a: id split through a unary operand",
      "a: a lower-precedence operator ends the chain",
      "a: a keyword after a dot is a property name",
      "a: a division after a keyword property name",
      "a: export default starts a regular expression",
      "a: a function expression is an expression",
      "a: a class expression is an expression",
      "a: a function declaration is a statement",
      "d: an owner compared with an alias",
      "d: an owner compared with its canonical name",
      "d: a case of a switch over an owner",
      "d: a member key of an alias",
      "d: a member key of a canonical owner",
      "d: a checker reference name",
      "d: a spelled owner",
    ]) expect(samples, name).toContain(name)
    expect(selfTest()).toEqual([])
  })

  it("rule (d): the two copies T-TRK-49 removed exit 1 naming file and line (C03.3)", () => {
    const root = sandbox()
    expect(gate(root).status).toBe(0)
    const planted = join(root, "packages/front/src/lower/planted.ts")
    mkdirSync(dirname(planted), { recursive: true })
    writeFileSync(planted, [
      'if (call === undefined || (call.ref.owner !== "Map" && call.ref.owner !== "ReadonlyMap") || call.ref.member !== "get") return undefined',
      "const member = `${call.ref.owner}#${call.ref.member}`",
      'if (member === "Map#get" || member === "ReadonlyMap#get") ok = initialisers.has(e)',
      "",
    ].join("\n"))
    const red = gate(root)
    expect(red.status).toBe(1)
    expect(red.stderr).toContain("packages/front/src/lower/planted.ts:1: owner-alias: `ReadonlyMap` is compared with an `owner`")
    expect(red.stderr).toContain("packages/front/src/lower/planted.ts:3: owner-alias: `ReadonlyMap#get` is a key of a non-canonical owner")
    expect(red.stderr).toContain("2 finding(s)")
  })

  it("rule (d): every spelling of the idiom is caught", () => {
    const f = "packages/translate/src/x.ts"
    const red = [
      'const b = call.ref.owner === "ReadonlyArray"',
      'const b = ref?.owner !== "ReadonlySet"',
      "const b = ref!.owner! == 'ReadonlyMap'",
      'const b = ref.owner != "NumberConstructor"',
      "const b = owner === `ReadonlyMap`",
      'const b = "ReadonlyMap" === ref.owner',
      'const b = "ReadonlyMap" !== builtinRef(id)!.owner',
      'const b = "ReadonlyMap" === refs[0]?.owner && c',
      'const b = "ReadonlyMap" === ref.owner ? 1 : 2',
      'const b = "ReadonlyMap" === get?.(id).owner',
      'const b = "CallableFunction" === load(id).owner || c',
      'switch (call.ref.owner) {\n  case "Map": { f(); break }\n  case "ReadonlyMap": g()\n}',
      'switch (owner) { default: switch (kind) { case "ReadonlySet": f() } case "MapConstructor": g() }',
      'switch (ref.owner!) { case "ReadonlyMap": f() }',
      'const k = "ReadonlyArray#prototype.map"',
      'const keys = new Set(["Map#get", "MapConstructor#new"])',
      "const k = `ReadonlyMap#${member}`",
      'const k = "ReadonlySet#" + member',
      // an undecidable slash is read both ways: the reading that divides holds the key
      'const o = { a: { b: 1 } / 2, k: "ReadonlyMap#get" }',
    ]
    for (const text of red) {
      const found = ownerAliasFindings(f, `${text}\n`)
      expect(found, text).toHaveLength(1)
      expect(found[0], text).toContain(": owner-alias: ")
    }
    expect(ownerAliasFindings(f, 'switch (call.ref.owner) {\n  case "Map":\n  case "ReadonlyMap": g()\n}\n')[0]).toContain(`${f}:3: `)
    // findings come in line order, whatever check found them
    const lines = ownerAliasFindings(f, 'switch (r.owner) {\n  case g("ReadonlySet#has"):\n  case "ReadonlyMap": h()\n}\n').map((m: string) => m.split(":")[1])
    expect(lines).toEqual(["2", "3"])
  })

  it("rule (d): checker names, spelled owners, canonical owners and prose are not findings", () => {
    const f = "packages/front/src/types/x.ts"
    const green = [
      'if (refName === "Map" || refName === "ReadonlyMap") f()',
      'return name === "ReadonlyArray"',
      'const label = ref.spelledOwner === "ObjectConstructor" ? "Object." : "."',
      'const b = "ReadonlyMap" === owner.name',
      'const b = "ReadonlyMap" === ownerOf(ref)',
      'const b = "ReadonlyMap" === owner(ref)',
      'const b = ref.owner === "Map" && name === "ReadonlyMap"',
      'const b = ref.owner === "Constructor"',
      'const b = ref.owner === "ReadonlyMapLike"',
      'const b = ref.owner === "ReadonlyDate"',
      'const b = ref.owner === "MyReadonlyMap"',
      'name = "ReadonlyMap"\nowner = 2',
      'switch (ref.owner) { case "Map": name = "ReadonlyMap" }',
      'switch (name) { case "Map": o.switch(ref.owner); case "ReadonlyMap": f() }',
      'switch (name) { case "Map": switch (ref.owner) { case "Set": f() } case "ReadonlyMap": g() }',
      'const row = { owner: "ReadonlyMap" }',
      'owner = "ReadonlyMap"',
      'const b = owner >= "ReadonlyMap"',
      "const b = owner === `ReadonlyMap${suffix}`",
      'switch (refName) { case "ReadonlyMap": f() }',
      'switch (ref.owner) { case "Map": switch (name) { case "ReadonlyMap": f() } }',
      'switch (ref.owner) { case "Map": f() }\nswitch (name) { case "ReadonlyMap": g() }',
      'const k = "Map#get"',
      'const k = "Constructor#get"',
      'const k = "MyReadonlyMap#get"',
      'const m = "ReadonlyMap#get is refused"',
      'const m = "see ReadonlyMap#get"',
      "const m = `${owner}ReadonlyMap#get`",
      "// owner === \"ReadonlyMap\"",
      "/* \"ReadonlyMap#get\" */",
      // the stated residue
      'const b = ["Map", "ReadonlyMap"].includes(ref.owner)',
      'const b = new Set(["ReadonlyMap"]).has(ref.owner)',
      "const b = /^ReadonlyMap#/.test(member)",
      'const b = (ref.owner) === "ReadonlyMap"',
      'const b = (ref.owner as string) === "ReadonlyMap"',
      'const b = ref["owner"] === "ReadonlyMap"',
      'const alias = "ReadonlyMap"; const b = ref.owner === alias',
    ]
    for (const text of green) expect(ownerAliasFindings(f, `${text}\n`), text).toEqual([])
    const copy = 'const b = ref.owner === "ReadonlyMap"\n'
    expect(ownerAliasFindings(f, copy)).toHaveLength(1)
    for (const exempt of ["packages/tsir/src/builtins/ref.ts", "packages/tsir/src/builtins/es/array.ts", "packages/front/test/a.test.ts", "scripts/gen.mjs"]) {
      expect(ownerAliasFindings(exempt, copy), exempt).toEqual([])
    }
  })

  it("rule (d): the owners it refuses are exactly those ref.ts rewrites", () => {
    const owners = [
      "Array", "ReadonlyArray", "Map", "ReadonlyMap", "Set", "ReadonlySet", "Function", "CallableFunction", "NewableFunction",
      "Object", "ObjectConstructor", "Number", "NumberConstructor", "Date", "DateConstructor", "Intl.CollatorConstructor", "Constructor",
      "Uint8Array", "Uint8ArrayConstructor", "MapIterator", "Generator", "IteratorObject", "PromiseLike", "WeakMap", "ReadonlyDate", "globalThis",
    ]
    for (const owner of owners) {
      const rewritten = builtinRef(["x:es/", owner, "#prototype.m"].join(""))!.owner !== owner
      expect(ownerAliasFindings("packages/front/src/x.ts", `const b = ref.owner === "${owner}"\n`).length, owner).toBe(rewritten ? 1 : 0)
      expect(ownerAliasFindings("packages/front/src/x.ts", `const k = "${owner}#m"\n`).length, owner).toBe(rewritten ? 1 : 0)
    }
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

  it("rule (b): EL-COMP-006 §4 names the Number predicate forms, both ways (T-P2-26)", () => {
    const SPEC_006 = "spec/components/006-jsnum-semantics.md"
    expect(SPEC_SOURCES.map((s: { file: string }) => s.file)).toContain(SPEC_006)
    const root = sandbox()
    expect(gate(root).status).toBe(0)
    const spec = join(root, SPEC_006)
    const text = readFileSync(spec, "utf8")
    const paragraph = "The call forms `Number.isInteger`, `Number.isSafeInteger`, `Number.isFinite` and `Number.isNaN` are"
    expect(text).toContain(paragraph)
    // the table row `Number.isNaN(a)` does not name the form: only the call-forms paragraph does
    writeFileSync(spec, text.replace(paragraph, "The call forms `Number.isInteger`, `Number.isSafeInteger`, `Number.isFinite` and isNaN are"))
    const unnamed = gate(root)
    expect(unnamed.status).toBe(1)
    expect(unnamed.stderr).toMatch(new RegExp(`${FORMS}:\\d+: form-id: FormId \`Number\\.isNaN\` is named in none of .*${SPEC_006}`))
    // a backticked Number.isWhole, which no standard has, in the call-forms paragraph claims a form the catalogue does not have
    writeFileSync(spec, text.replace(paragraph, "The call forms `Number.isInteger`, `Number.isSafeInteger`, `Number.isFinite`, `Number.isWhole` and `Number.isNaN` are"))
    const claimed = gate(root)
    expect(claimed.status).toBe(1)
    expect(claimed.stderr).toMatch(new RegExp(`${SPEC_006}:\\d+: form-id: \`Number\\.isWhole\` is a call form of the specification but not a FormId`))
    // the same paragraph outside §4 is not read
    const moved = text.replace(paragraph, "The call forms isInteger, isSafeInteger, isFinite and isNaN are").replace("## 5. Conversion and display", `## 5. Conversion and display\n\n${paragraph} call forms.\n`)
    writeFileSync(spec, moved)
    const outside = gate(root)
    expect(outside.status).toBe(1)
    expect(outside.stderr).toContain("4 finding(s)")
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

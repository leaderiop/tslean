#!/usr/bin/env node
/**
 * The built-in id gate (T-BLT-09, D-03 "Consequences", D-10 §2; check step 83).
 *
 * `packages/tsir/src/builtins/ref.ts` is the only parser and speller of `lib:es/…` / `x:es/…` ids. Three rules keep
 * it so; every finding is one `file:line: rule: detail` line and the exit status is 1.
 *
 * (a) `id-literal`: no `packages/*` source file outside `packages/tsir/src/builtins/**` holds, in code, the text
 *     `lib:es/`, `x:es/`, `#prototype`, `#constructor` or `Array#` (an id literal, an id-shape regex fragment, an
 *     `endsWith("#constructor")` / `includes("#prototype.")` test). Code means the tokens of the file as the
 *     TypeScript parser reads them: string, template and regular-expression literals count; comments never do, so a
 *     comment may cite `x:es/ObjectConstructor#keys`. Tests, goldens and scripts are not scanned (they spell real ids to test
 *     the parser). `pkg:` ids are not covered (Effect adapter rows spell them).
 * (b) `form-id`: `FORM_IDS` (`packages/tsir/src/builtins/forms.ts`) and the specifications agree both ways. Every
 *     `FormId` is named in backticks in EL-COMP-014 §6.3, EL-COMP-015 or EL-COMP-012 §6 (`Array.<member>[:variant]`
 *     in a table row stands for each backticked member name of that row's first cell); every backticked token of
 *     those texts that is a call form (a token shaped `<Owner>.<member>[:variant]` whose owner has a `FormId`, in
 *     a `Form` / `FormId`s table column or in a paragraph about "call form"s) is a `FormId`.
 * (c) `catalogue-import`: `packages/tsir/src/builtins/**` imports no `node:` module, no `typescript` and no
 *     `effect` / `@effect/*` module: the catalogue is data both the front end and the translator read.
 *
 * Usage:
 *   node scripts/check-builtin-ids.mjs              exit 0 clean, 1 findings
 *   node scripts/check-builtin-ids.mjs --self-test  run rules (a)-(c) on in-memory samples
 *   node scripts/check-builtin-ids.mjs --root <dir> scan <dir> (a tree shaped like the repository)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const FORMS_FILE = "packages/tsir/src/builtins/forms.ts"
export const SPEC_SOURCES = [
  { file: "spec/components/014-jsarray-semantics.md", heading: /^###\s+6\.3\b/ },
  { file: "spec/components/015-jscollections-semantics.md", heading: null },
  { file: "spec/components/012-jsstring-semantics.md", heading: /^##\s+6\.\s/ },
]
const BUILTINS_DIR = "packages/tsir/src/builtins/"
const SOURCE = /\.(?:ts|mts|tsx)$/
const ID_FRAGMENTS = ["lib:es/", "x:es/", ":es/", ":es\\/", "#prototype", "#constructor", "Array#"]

const isPackageSource = (file) => /^packages\/[^/]+\/src\//.test(file) && SOURCE.test(file) && !file.endsWith(".d.ts")
const lineOf = (text, offset) => text.slice(0, offset).split("\n").length

const REGEX_AFTER_WORD = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "yield", "await", "instanceof"])

/**
 * A small TypeScript lexer (the way `check-lean-axioms` lexes Lean, not a line regex): comments are dropped; string,
 * template (each chunk, nested `${ }` code re-lexed) and regular-expression literals, identifiers, numbers and
 * punctuation are tokens with their 1-based line. A `/` starts a regular expression unless the previous token ends an
 * expression (an identifier that is not a keyword, a number, a literal, `)`, `]` or `}`).
 */
export function lex(text) {
  const tokens = []
  const starts = [0]
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1)
  const lineAt = (offset) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (starts[mid] <= offset) low = mid
      else high = mid - 1
    }
    return low + 1
  }
  const push = (type, start, end) => tokens.push({ type, text: text.slice(start, end), line: lineAt(start) })
  /** Lexes code from `i`; with `untilBrace`, stops after the `}` that closes the enclosing `${`. */
  function code(i, untilBrace) {
    let depth = 0
    while (i < text.length) {
      const c = text[i]
      const next = text[i + 1]
      if (c === "/" && next === "/") { while (i < text.length && text[i] !== "\n") i++; continue }
      if (c === "/" && next === "*") { const end = text.indexOf("*/", i + 2); i = end < 0 ? text.length : end + 2; continue }
      if (/\s/.test(c)) { i++; continue }
      if (c === '"' || c === "'") {
        let j = i + 1
        while (j < text.length && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1
        push("str", i, Math.min(j + 1, text.length)); i = j + 1; continue
      }
      if (c === "`") { i = template(i); continue }
      if (c === "/") {
        const prev = tokens[tokens.length - 1]
        const divides = prev !== undefined && (prev.type === "num" || prev.type === "str" || prev.type === "tpl" || prev.type === "re" ||
          (prev.type === "id" && !REGEX_AFTER_WORD.has(prev.text)) || (prev.type === "p" && [")", "]", "}"].includes(prev.text)))
        if (!divides) {
          let j = i + 1
          let inClass = false
          while (j < text.length && text[j] !== "\n" && (inClass || text[j] !== "/")) {
            if (text[j] === "\\") j++
            else if (text[j] === "[") inClass = true
            else if (text[j] === "]") inClass = false
            j++
          }
          j++
          while (j < text.length && /[A-Za-z]/.test(text[j])) j++
          push("re", i, j); i = j; continue
        }
      }
      if (/[A-Za-z_$#]/.test(c)) { let j = i + 1; while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++; push("id", i, j); i = j; continue }
      if (/[0-9]/.test(c)) { let j = i + 1; while (j < text.length && /[0-9A-Za-z_.]/.test(text[j])) j++; push("num", i, j); i = j; continue }
      if (untilBrace) {
        if (c === "{") depth++
        else if (c === "}") { if (depth === 0) return i + 1; depth-- }
      }
      push("p", i, i + 1); i++
    }
    return i
  }
  /** Lexes a template literal starting at its backtick; returns the index after the closing backtick. */
  function template(start) {
    let i = start + 1
    let chunk = start
    while (i < text.length && text[i] !== "`") {
      if (text[i] === "\\") { i += 2; continue }
      if (text[i] === "$" && text[i + 1] === "{") {
        push("tpl", chunk, i)
        i = code(i + 2, true)
        chunk = i
        continue
      }
      i++
    }
    push("tpl", chunk, Math.min(i + 1, text.length))
    return i + 1
  }
  code(0, false)
  return tokens
}

/** The literal tokens of `text` (comments are never tokens), with their lines. */
function literalTokens(text) {
  return lex(text).filter((token) => token.type === "str" || token.type === "tpl" || token.type === "re")
}

/** Rule (a): `file:line: rule` findings for one source file (repository-relative). */
export function idLiteralFindings(file, text) {
  if (!isPackageSource(file) || file.startsWith(BUILTINS_DIR)) return []
  const out = []
  for (const token of literalTokens(text)) {
    const fragment = ID_FRAGMENTS.find((candidate) => token.text.includes(candidate))
    if (fragment !== undefined) {
      out.push(`${file}:${token.line}: id-literal: \`${fragment}\` in code; ids are parsed and spelled only by packages/tsir/src/builtins/ref.ts (builtinRef, builtinRefOfOrigin, constructorOriginName, constructorModelId, canonicalModelId)`)
    }
  }
  return out
}

/** The module specifiers a file imports, re-exports, `import()`s or `require()`s, with their lines. */
function moduleSpecifiers(text) {
  const tokens = lex(text)
  const out = []
  const unquote = (token) => token.text.slice(1, -1)
  tokens.forEach((token, i) => {
    const prev = tokens[i - 1]
    const next = tokens[i + 1]
    const word = token.type === "id" ? token.text : ""
    if (word === "from" && next?.type === "str") out.push({ spec: unquote(next), line: next.line })
    else if (word === "import" && next?.type === "str") out.push({ spec: unquote(next), line: next.line })
    else if ((word === "import" || word === "require") && next?.text === "(" && tokens[i + 2]?.type === "str" && prev?.text !== ".") out.push({ spec: unquote(tokens[i + 2]), line: tokens[i + 2].line })
  })
  return out
}

/** Rule (c): `file:line: rule` findings for one file of `packages/tsir/src/builtins/**`. */
export function catalogueImportFindings(file, text) {
  if (!file.startsWith(BUILTINS_DIR) || !SOURCE.test(file)) return []
  return moduleSpecifiers(text)
    .filter(({ spec }) => spec.startsWith("node:") || spec === "typescript" || spec.startsWith("typescript/") || spec === "effect" || spec.startsWith("effect/") || spec.startsWith("@effect/"))
    .map(({ spec, line }) => `${file}:${line}: catalogue-import: imports "${spec}"; the catalogue is data: no node:, typescript or effect module`)
}

/** The `FORM_IDS` array of forms.ts: `[{ id, line }]`. */
export function parseFormIds(text) {
  const start = text.indexOf("FORM_IDS")
  const open = start < 0 ? -1 : text.indexOf("[", start)
  const close = open < 0 ? -1 : text.indexOf("] as const", open)
  if (close < 0) return []
  const out = []
  for (const match of text.slice(open, close).matchAll(/"([^"]+)"/g)) out.push({ id: match[1], line: lineOf(text, open + match.index) })
  return out
}

/** The lines of the section a source names: from its heading to the next heading of the same or a higher level. */
function sectionOf(text, heading) {
  const lines = text.split("\n")
  if (heading === null) return { first: 1, lines }
  const begin = lines.findIndex((line) => heading.test(line))
  if (begin < 0) return { first: 1, lines: [] }
  const level = /^#+/.exec(lines[begin])[0].length
  let end = lines.length
  for (let i = begin + 1; i < lines.length; i++) {
    const hashes = /^(#+)\s/.exec(lines[i])
    if (hashes !== null && hashes[1].length <= level) { end = i; break }
  }
  return { first: begin + 1, lines: lines.slice(begin, end) }
}

const backticked = (line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1])
const FORM_SHAPE = /^([A-Z][A-Za-z0-9]*)\.([A-Za-z][A-Za-z0-9]*|<member>)(:[A-Za-z]+)?$/
const splitCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|")
const isTableLine = (line) => /^\s*\|/.test(line)

/**
 * The backticked tokens of one spec section: `named` (every backticked token, placeholders expanded, for "is this
 * `FormId` named") and `claimed` (the call-form tokens: in a `Form` / `FormId`s table column, or a paragraph that
 * mentions call forms), each with its 1-based line.
 */
export function specTokens(section) {
  const named = []
  const claimed = []
  const expand = (token, rowMembers) => {
    if (!token.includes("<member>")) return [token]
    return rowMembers.map((member) => token.replace("<member>", member))
  }
  // paragraphs and tables
  let formColumns = null // column indexes of the current table that hold forms
  let paragraph = []
  const flush = () => {
    if (paragraph.length > 0 && /call forms?\b/i.test(paragraph.map((p) => p.text).join(" "))) {
      for (const { text, line } of paragraph) for (const token of backticked(text)) if (FORM_SHAPE.test(token)) claimed.push({ token, line })
    }
    paragraph = []
  }
  let header = null
  section.lines.forEach((text, index) => {
    const line = section.first + index
    if (isTableLine(text)) {
      flush()
      const cells = splitCells(text)
      if (header === null) {
        header = cells
        formColumns = cells.map((cell, i) => (/^\s*(?:`?FormId`?s?|Form)\s*$/.test(cell) ? i : -1)).filter((i) => i >= 0)
        for (const token of backticked(text)) named.push({ token, line })
        return
      }
      if (/^\s*:?-{2,}/.test(cells[0] ?? "")) return
      const members = backticked(cells[0] ?? "").filter((t) => /^[A-Za-z][A-Za-z0-9]*$/.test(t))
      cells.forEach((cell, i) => {
        for (const raw of backticked(cell)) {
          for (const token of expand(raw, members)) {
            named.push({ token, line })
            if (formColumns.includes(i) && FORM_SHAPE.test(raw)) claimed.push({ token, line })
          }
        }
      })
      return
    }
    header = null
    formColumns = null
    for (const token of backticked(text)) named.push({ token, line })
    if (text.trim() === "") flush()
    else paragraph.push({ text, line })
  })
  flush()
  return { named, claimed }
}

/**
 * Rule (b): both directions between `forms` (`parseFormIds`) and the spec sources (`[{ file, text, heading }]`);
 * a source whose text is `undefined` is reported missing.
 */
export function formSpecFindings(formsFile, forms, sources) {
  const out = []
  const ids = new Set(forms.map((f) => f.id))
  const owners = new Set(forms.map((f) => f.id.split(".")[0]))
  const named = new Set()
  const claimed = []
  for (const source of sources) {
    if (source.text === undefined) { out.push(`${source.file}:1: form-id: specification file is missing`); continue }
    const section = sectionOf(source.text, source.heading)
    if (section.lines.length === 0) { out.push(`${source.file}:1: form-id: the section the gate reads is missing`); continue }
    const tokens = specTokens(section)
    for (const { token } of tokens.named) named.add(token)
    for (const { token, line } of tokens.claimed) claimed.push({ file: source.file, token, line })
  }
  for (const { id, line } of forms) {
    if (!named.has(id)) out.push(`${formsFile}:${line}: form-id: FormId \`${id}\` is named in none of ${sources.map((s) => s.file).join(", ")}`)
  }
  for (const { file, token, line } of claimed) {
    const owner = token.split(".")[0]
    if (owners.has(owner) && !ids.has(token)) out.push(`${file}:${line}: form-id: \`${token}\` is a call form of the specification but not a FormId of ${formsFile}`)
  }
  return out
}

const walk = (root, dir) =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (["node_modules", ".lake", ".tmp", "dist"].includes(entry.name)) return []
    const rel = `${dir}/${entry.name}`
    return entry.isDirectory() ? walk(root, rel) : [rel]
  })

/** Every finding under `root` (a tree shaped like the repository). */
export function findAll(root) {
  const out = []
  const packagesDir = path.join(root, "packages")
  const files = existsSync(packagesDir)
    ? readdirSync(packagesDir, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(path.join(packagesDir, e.name, "src"))).flatMap((e) => walk(root, `packages/${e.name}/src`))
    : []
  for (const file of files.filter((f) => SOURCE.test(f)).sort()) {
    const text = readFileSync(path.join(root, file), "utf8")
    out.push(...idLiteralFindings(file, text), ...catalogueImportFindings(file, text))
  }
  const formsPath = path.join(root, FORMS_FILE)
  if (!existsSync(formsPath)) return [...out, `${FORMS_FILE}:1: form-id: FORM_IDS file is missing`]
  const forms = parseFormIds(readFileSync(formsPath, "utf8"))
  if (forms.length === 0) out.push(`${FORMS_FILE}:1: form-id: FORM_IDS was not found or is empty`)
  const sources = SPEC_SOURCES.map(({ file, heading }) => ({ file, heading, text: existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : undefined }))
  out.push(...formSpecFindings(FORMS_FILE, forms, sources))
  return out
}

/** In-memory samples: each rule is red on its plant and green on its clean counterpart. */
export function selfTest() {
  const failures = []
  const expect = (name, got, want) => { if (got !== want) failures.push(`${name}: expected ${want}, got ${got}`) }
  const A = "packages/front/src/x.ts"
  expect("a: x:es literal", idLiteralFindings(A, `const id = "x:es/Array#prototype.map"\n`).length > 0, true)
  expect("a: lib:es template", idLiteralFindings(A, "const id = `lib:es/${o}#${m}`\n").length > 0, true)
  expect("a: id grammar regex", idLiteralFindings(A, `const g = /^(lib|x):es\\/([A-Za-z]+)#/\n`).length, 1)
  expect("a: regex fragment", idLiteralFindings(A, `const r = /#prototype\\.(\\w+)$/\n`).length > 0, true)
  expect("a: constructor suffix test", idLiteralFindings(A, `id.endsWith("#constructor")\n`).length > 0, true)
  expect("a: prototype includes", idLiteralFindings(A, `id.includes("#prototype.")\n`).length > 0, true)
  expect("a: Array# fragment", idLiteralFindings(A, `const r = /^Array#/\n`).length > 0, true)
  expect("a: line numbers", idLiteralFindings(A, `const a = 1\nconst b = "lib:es/Math#max"\n`)[0]?.startsWith(`${A}:2:`), true)
  expect("a: line comment", idLiteralFindings(A, `// x:es/ObjectConstructor#keys\nconst a = 1\n`).length, 0)
  expect("a: block comment", idLiteralFindings(A, `/** \`lib:es/Math#max\` and #prototype */\nconst a = 1\n`).length, 0)
  expect("a: slash in string is not a comment", idLiteralFindings(A, `const u = "http://x"; const v = "lib:es/Math#max"\n`).length, 1)
  expect("a: pkg ids are not covered", idLiteralFindings(A, `const id = "pkg:effect/Effect#map"\n`).length, 0)
  expect("a: catalogue is exempt", idLiteralFindings("packages/tsir/src/builtins/ref.ts", `const g = /^(lib|x):es\\//; const s = "lib:es/"\n`).length, 0)
  expect("a: tests are not scanned", idLiteralFindings("packages/front/test/x.test.ts", `const id = "lib:es/Math#max"\n`).length, 0)
  const B = "packages/tsir/src/builtins/es/x.ts"
  expect("c: node import", catalogueImportFindings(B, `import { readFileSync } from "node:fs"\n`).length, 1)
  expect("c: typescript import", catalogueImportFindings(B, `import ts from "typescript"\n`).length, 1)
  expect("c: effect import", catalogueImportFindings(B, `import { Schema } from "effect"\nexport type { X } from "effect/Schema"\n`).length, 2)
  expect("c: dynamic import", catalogueImportFindings(B, `const m = await import("node:path")\n`).length, 1)
  expect("c: relative import is clean", catalogueImportFindings(B, `import type { Origin } from "../../schema.ts"\n`).length, 0)
  expect("c: comment is clean", catalogueImportFindings(B, `// import ts from "typescript"\nconst effect = 1\n`).length, 0)
  expect("c: outside the catalogue", catalogueImportFindings("packages/tsir/src/schema.ts", `import { Schema } from "effect"\n`).length, 0)
  const forms = [{ id: "Array.map", line: 1 }, { id: "Array.map:idx", line: 2 }, { id: "Math.max", line: 3 }]
  const spec = [
    "# S", "", "### 6.3 Rows", "", "| Row | `FormId`s |", "| --- | --- |", "| `map` | `Array.<member>`, `Array.<member>:idx` |", "", "`Math.max` is a call form.", "", "## 7. Next", "", "`Array.bogus` is a call form.",
  ].join("\n")
  const sources = (text) => [{ file: "s.md", heading: /^###\s+6\.3\b/, text }]
  expect("b: green", formSpecFindings("forms.ts", forms, sources(spec)).length, 0)
  expect("b: a FormId the spec does not name", formSpecFindings("forms.ts", forms, sources(spec.replace("`Array.<member>:idx`", ""))).length, 1)
  expect("b: a spec form that is not a FormId", formSpecFindings("forms.ts", forms, sources(spec.replace("`Math.max` is", "`Math.max` and `Math.nope` are"))).length, 1)
  expect("b: text after the section is not read", formSpecFindings("forms.ts", forms, sources(spec)).length, 0)
  expect("b: missing source", formSpecFindings("forms.ts", forms, [{ file: "s.md", heading: null, text: undefined }]).length > 0, true)
  expect("b: parseFormIds", parseFormIds(`export const FORM_IDS = [\n  "A.b",\n  "A.c:d",\n] as const\n`).map((f) => `${f.id}@${f.line}`).join(), "A.b@2,A.c:d@3")
  return failures
}

/** The command: returns the exit status; `io` receives the stdout / stderr lines (default: the console). */
export function main(argv, io = { out: (line) => console.log(line), err: (line) => console.error(line) }) {
  if (argv.includes("--self-test")) {
    const failures = selfTest()
    for (const failure of failures) io.err(`check-builtin-ids: self-test: ${failure}`)
    if (failures.length === 0) io.out("check-builtin-ids: self-test ok")
    return failures.length === 0 ? 0 : 1
  }
  const rootIndex = argv.indexOf("--root")
  const root = rootIndex >= 0 ? path.resolve(argv[rootIndex + 1]) : path.resolve(import.meta.dirname, "..")
  const findings = findAll(root)
  if (findings.length === 0) {
    io.out("check-builtin-ids: ok (ids are parsed only by packages/tsir/src/builtins; every FormId is named by the specifications and no spec form is unknown)")
    return 0
  }
  for (const finding of findings) io.err(`check-builtin-ids: ${finding}`)
  io.err(`check-builtin-ids: ${findings.length} finding(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))

/**
 * What a TypeScript or JavaScript file loads when it runs, read from TypeScript's own tokens (T-P6-415): `import` and `export …
 * from` of values, `import()`, `require()`, `createRequire(…)()`, `import x = require()`, and `importActual` / `importMock` of
 * vitest. A comment, a string or a line break between the words changes nothing. An import of types only loads nothing; one of
 * `{ type X }` loads the module, as Node does it. `new URL(…)`, `new Worker(…)` and a module that another process loads are not
 * read.
 */
import { readFileSync, statSync } from "node:fs"
import path from "node:path"
import { SyntaxKind as K } from "typescript/unstable/ast"
import { createScanner } from "typescript/unstable/ast/scanner"

/** After one of these a `/` divides; after anything else it starts a regular expression. */
const ENDS_VALUE = new Set([K.Identifier, K.NumericLiteral, K.BigIntLiteral, K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateTail, K.RegularExpressionLiteral, K.CloseParenToken, K.CloseBracketToken, K.CloseBraceToken, K.ThisKeyword, K.SuperKeyword, K.NullKeyword, K.TrueKeyword, K.FalseKeyword, K.PlusPlusToken, K.MinusMinusToken])

function tokensOf(text) {
  const scanner = createScanner(true, 0, text)
  const out = []
  /** For each open `{`: whether it is the hole of a template. */
  const open = []
  /** `x! / 2` divides, `!/x/` does not. */
  const divides = (i) => ENDS_VALUE.has(out[i]?.kind) || (out[i]?.kind === K.ExclamationToken && ENDS_VALUE.has(out[i - 1]?.kind))
  for (let kind = scanner.scan(); kind !== K.EndOfFile; kind = scanner.scan()) {
    if ((kind === K.SlashToken || kind === K.SlashEqualsToken) && !divides(out.length - 1)) kind = scanner.reScanSlashToken()
    if (kind === K.OpenBraceToken) open.push(false)
    if (kind === K.TemplateHead) open.push(true)
    if (kind === K.CloseBraceToken && open.pop() === true) {
      kind = scanner.reScanTemplateToken(false)
      if (kind === K.TemplateMiddle) open.push(true)
    }
    // The scanner stands still at what is no token here: then this reading of the file is wrong, and nothing is said of it.
    if (scanner.getTokenEnd() === scanner.getTokenStart()) throw new Error(`cannot be read at line ${text.slice(0, scanner.getTokenStart()).split("\n").length}`)
    out.push({ kind, value: scanner.getTokenValue(), text: scanner.getTokenText(), at: scanner.getTokenStart() })
  }
  return out
}

/** `{ name, at }` for each module the file loads, `at` the position in the text; `name` is null where it is computed. */
export function moduleLoads(text) {
  const tokens = tokensOf(text)
  const is = (i, ...kinds) => kinds.includes(tokens[i]?.kind)
  const isName = (i, name) => tokens[i]?.text === name && !is(i, K.StringLiteral, K.NoSubstitutionTemplateLiteral)
  /** The position after the `)` that closes the `(` at `i`. */
  const closed = (i) => {
    let depth = 0
    do {
      if (is(i, K.OpenParenToken)) depth += 1
      if (is(i, K.CloseParenToken)) depth -= 1
      i += 1
    } while (depth > 0 && i < tokens.length)
    return i
  }
  const loads = []
  const add = (i, name) => loads.push({ name, at: tokens[i].at })
  /** The first argument of the call whose `(` is at `i`: a text, or texts with `+` between them. */
  const argument = (i) => {
    let name = ""
    for (let j = i + 1; is(j, K.StringLiteral, K.NoSubstitutionTemplateLiteral); j += 2) {
      name += tokens[j].value
      if (is(j + 1, K.CloseParenToken, K.CommaToken)) return name
      if (!is(j + 1, K.PlusToken)) return null
    }
    return null
  }
  /** Where the type arguments of a call end (`importActual<typeof import("./x.ts")>(…)`), or `i` when there are none. */
  const afterTypes = (i) => {
    if (!is(i, K.LessThanToken)) return i
    let depth = 0
    do {
      if (is(i, K.LessThanToken)) depth += 1
      else if (is(i, K.GreaterThanToken)) depth -= 1
      i = is(i, K.OpenParenToken) ? closed(i) : i + 1
    } while (depth > 0 && i < tokens.length)
    return i
  }
  /** The names that hold what `createRequire` gave. */
  const requires = new Set(["require"])
  for (let i = 0; i < tokens.length; i += 1) {
    if (isName(i, "createRequire") && is(i + 1, K.OpenParenToken)) {
      const start = is(i - 1, K.DotToken) ? i - 2 : i
      if (is(start - 1, K.EqualsToken) && is(start - 2, K.Identifier)) requires.add(tokens[start - 2].text)
    }
  }
  for (let i = 0; i < tokens.length; i += 1) {
    const member = is(i - 1, K.DotToken, K.QuestionDotToken)
    if (is(i, K.ImportKeyword) && !member) {
      if (is(i + 1, K.OpenParenToken)) {
        // `typeof import("x")`, and `import("x").T` where a type stands, load nothing; only the first can be told from here.
        if (!is(i - 1, K.TypeOfKeyword)) add(i, argument(i + 1))
      } else if (is(i + 1, K.StringLiteral)) add(i, tokens[i + 1].value)
      else if (!is(i + 1, K.DotToken)) from(i)
    } else if (is(i, K.ExportKeyword) && !member) {
      if (is(i + 1, K.AsteriskToken, K.OpenBraceToken) || (is(i + 1, K.TypeKeyword) && is(i + 2, K.AsteriskToken, K.OpenBraceToken))) from(i)
    } else if (tokens[i].kind === K.Identifier || is(i, K.RequireKeyword)) {
      if (isName(i, "createRequire") && is(i + 1, K.OpenParenToken)) {
        const next = closed(i + 1)
        if (is(next, K.OpenParenToken)) add(i, argument(next))
      } else if (isName(i, "importActual") || isName(i, "importMock")) {
        const call = afterTypes(i + 1)
        if (is(call, K.OpenParenToken)) add(i, argument(call))
      } else if (!member && requires.has(tokens[i].text) && is(i + 1, K.OpenParenToken)) add(i, argument(i + 1))
    }
  }
  return loads

  /** A declaration `import … from "x"` or `export … from "x"` that starts at `i`; `import x = require("x")` is a `require`. */
  function from(i) {
    const type = is(i + 1, K.TypeKeyword) && !is(i + 2, K.FromKeyword, K.CommaToken, K.EqualsToken)
    let j = type ? i + 2 : i + 1
    if (type && is(j + 1, K.EqualsToken) && isName(j + 2, "require")) {
      tokens[j + 2] = { ...tokens[j + 2], kind: K.Unknown }
      return
    }
    while (is(j, K.Identifier, K.CommaToken, K.AsteriskToken, K.AsKeyword, K.OpenBraceToken, K.TypeKeyword) || (tokens[j] !== undefined && !is(j, K.FromKeyword, K.EqualsToken, K.SemicolonToken))) {
      if (is(j, K.OpenBraceToken)) while (j < tokens.length && !is(j, K.CloseBraceToken)) j += 1
      j += 1
    }
    if (is(j, K.FromKeyword) && is(j + 1, K.StringLiteral) && !type) add(i, tokens[j + 1].value)
  }
}

const isFile = (file) => {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

/** The file of the repository `root` that `name` means in `from`, or null: a package of others, or nothing there. */
export function loadedFile(root, from, name) {
  if (name.startsWith(".")) {
    const base = path.posix.join(path.posix.dirname(from), name)
    return [base, `${base}.ts`, `${base}.mjs`, base.replace(/\.m?js$/, ".ts"), path.posix.join(base, "index.ts")].find((file) => !file.startsWith("..") && isFile(path.join(root, file))) ?? null
  }
  const [, own, rest] = /^@ts-lean\/([^/]+)(\/.*)?$/.exec(name) ?? []
  const manifest = own === undefined ? "" : path.join(root, "packages", own, "package.json")
  const target = isFile(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).exports?.[`.${rest ?? ""}`] : undefined
  return typeof target === "string" ? path.posix.join("packages", own, target) : null
}

/** What `file` loads, itself included, at any distance: `files`, and `computed`, the places `file:line` whose module name only a
 * run knows. `known` keeps what was read, for the next call. */
export function loadedBy(root, file, known = new Map()) {
  const files = new Set([file])
  const computed = []
  for (const from of files) {
    if (!known.has(from)) {
      const text = /\.[cm]?[jt]s$/.test(from) && isFile(path.join(root, from)) ? readFileSync(path.join(root, from), "utf8") : ""
      try {
        known.set(from, moduleLoads(text).map(({ name, at }) => (name === null ? { at: `${from}:${text.slice(0, at).split("\n").length}` } : { file: loadedFile(root, from, name) })))
      } catch (error) {
        throw new Error(`${from}: ${error.message}`)
      }
    }
    for (const load of known.get(from)) {
      if (load.at !== undefined) computed.push(load.at)
      else if (load.file !== null) files.add(load.file)
    }
  }
  return { files, computed }
}

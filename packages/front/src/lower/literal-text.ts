import type { Node, SourceFile } from "../tsapi.ts"
import { SyntaxKind } from "../tsapi.ts"

/* The exact value of a string or template literal (T-P2-47).
 *
 * The TS 7 API hands a node's `text` over a WTF-8 wire and decodes it with a
 * `TextDecoder` built without `ignoreBOM` (typescript@7.0.2
 * `dist/api/node/wtf8.js`, `node.js:285`): a U+FEFF at the start of a decoded
 * segment is dropped, so `"﻿"` arrives as `""` and `"\uD800﻿"` as
 * `"\uD800"` — a silent change of the program's value. The source text of the
 * literal is decoded once per file, so its body is exact; cooking it here
 * (ECMA-262 §12.9.4.1 SV, §13.2.8.6 TV) gives the value JavaScript gives. */

/** The exact value of a `StringLiteral`, `NoSubstitutionTemplateLiteral` or
 * template head/middle/tail node: its source text, cooked. Falls back to the
 * API's `text` only for a legacy octal escape (not cooked here). */
export function exactLiteralText(sf: SourceFile, node: Node): string {
  const reported = (node as unknown as { readonly text: string }).text
  const raw = sf.text.slice(node.getStart(sf), node.end)
  const body = literalBody(node.kind, raw)
  if (body === undefined) return reported
  return cook(body, node.kind !== SyntaxKind.StringLiteral) ?? reported
}

/** The key JavaScript gives a NON-computed property name (ECMA-262 §13.2.5.4
 * PropName): an identifier's name (the API cooks its `\u` escapes; no
 * identifier holds U+FEFF or a lone surrogate), a string literal's exact value
 * (never the API's `text`, which drops a leading U+FEFF), a numeric literal's
 * `Number::toString` — or `undefined`: a computed name (its key is its
 * expression's VALUE, never its text; T-P2-50), a bigint name, or a numeric
 * name whose JavaScript key is not the checker's property name for it (the
 * checker names `123456789012345678901234567890` by its digits, JavaScript by
 * `1.2345678901234568e+29`). */
export function staticPropertyKey(sf: SourceFile, name: Node): string | undefined {
  switch (name.kind) {
    case SyntaxKind.Identifier:
    case SyntaxKind.PrivateIdentifier: {
      const text = (name as unknown as { readonly text?: unknown }).text
      return typeof text === "string" && text !== "" ? text : undefined
    }
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral:
      return exactLiteralText(sf, name)
    case SyntaxKind.NumericLiteral:
      return numericLiteralKey(name)
    default:
      return undefined
  }
}

/** A numeric literal's property key, when JavaScript's key (the value's
 * `Number::toString`) is the checker's name for it: the API's text of a
 * numeric literal, which the scanner normalizes (a fraction, an exponent, a
 * radix prefix, separators) except for a plain integer's digits. */
export function numericLiteralKey(node: Node): string | undefined {
  const text = (node as unknown as { readonly text?: unknown }).text
  if (typeof text !== "string") return undefined
  const key = String(Number(text))
  return key === text ? key : undefined
}

/** The value of a string literal given as its SOURCE text (`"a\"b"`,
 * `'\uD800'`), cooked as `exactLiteralText` cooks a node; `undefined` when
 * `raw` is not one whole quoted literal, or holds a legacy octal escape. For
 * declaration text read without a node (the Schema initializer text of
 * T-P1-15/17), where the body between the quotes is not the value: `"\uD800"`
 * is one code unit, not six characters (T-P2-48). */
export function cookQuotedLiteral(raw: string): string | undefined {
  const quote = raw[0]
  if ((quote !== '"' && quote !== "'") || raw.length < 2 || raw[raw.length - 1] !== quote) return undefined
  const body = raw.slice(1, -1)
  // One literal: no unescaped quote of its own kind, no raw line break, and
  // the closing quote not escaped (a trailing lone `\` fails in `cook`).
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\") i++
    else if (body[i] === quote || body[i] === "\n" || body[i] === "\r") return undefined
  }
  return cook(body, false)
}

/** The characters between a literal's delimiters (quotes, backticks, `}` and
 * `${`), or `undefined` when `raw` does not have the node kind's shape. */
function literalBody(kind: SyntaxKind, raw: string): string | undefined {
  const cut = (open: string, close: string): string | undefined =>
    raw.length >= open.length + close.length && raw.startsWith(open) && raw.endsWith(close) ? raw.slice(open.length, raw.length - close.length) : undefined
  switch (kind) {
    case SyntaxKind.StringLiteral: return raw.startsWith("'") ? cut("'", "'") : cut('"', '"')
    case SyntaxKind.NoSubstitutionTemplateLiteral: return cut("`", "`")
    case SyntaxKind.TemplateHead: return cut("`", "${")
    case SyntaxKind.TemplateMiddle: return cut("}", "${")
    case SyntaxKind.TemplateTail: return cut("}", "`")
    default: return undefined
  }
}

const SINGLE: Readonly<Record<string, string>> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" }
const isHex = (s: string): boolean => /^[0-9a-fA-F]+$/.test(s)

/** Cook a literal body. A template normalizes a raw CR or CRLF to LF
 * (§13.2.8.6); a string literal cannot hold a raw line terminator other than
 * LS/PS, which stay. `undefined` on a legacy octal escape or a malformed one
 * (the checker already rejected those in a well-typed program). */
function cook(body: string, template: boolean): string | undefined {
  let out = ""
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!
    if (c !== "\\") {
      if (template && c === "\r") {
        out += "\n"
        if (body[i + 1] === "\n") i++
      } else {
        out += c
      }
      continue
    }
    const e = body[++i]
    if (e === undefined) return undefined
    if (e in SINGLE) out += SINGLE[e]!
    else if (e === "0" && !/[0-9]/.test(body[i + 1] ?? "")) out += "\0"
    else if (/[0-9]/.test(e)) return undefined
    else if (e === "x") {
      const h = body.slice(i + 1, i + 3)
      if (h.length !== 2 || !isHex(h)) return undefined
      out += String.fromCharCode(parseInt(h, 16))
      i += 2
    } else if (e === "u") {
      if (body[i + 1] === "{") {
        const close = body.indexOf("}", i + 2)
        const h = close < 0 ? "" : body.slice(i + 2, close)
        if (!isHex(h) || parseInt(h, 16) > 0x10ffff) return undefined
        out += String.fromCodePoint(parseInt(h, 16))
        i = close
      } else {
        const h = body.slice(i + 1, i + 5)
        if (h.length !== 4 || !isHex(h)) return undefined
        out += String.fromCharCode(parseInt(h, 16))
        i += 4
      }
    } else if (e === "\r") {
      if (body[i + 1] === "\n") i++
    } else if (e === "\n" || e === " " || e === " ") {
      // a line continuation contributes nothing
    } else {
      out += e
    }
  }
  return out
}

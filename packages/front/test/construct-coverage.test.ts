import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { SyntaxKind } from "../src/tsapi.ts"

const SPEC = fileURLToPath(new URL("../../../spec/components/016-construct-coverage.md", import.meta.url))

interface Row {
  construct: string
  status: string
}

function parseTable(source: string): Row[] {
  const rows: Row[] = []
  for (const line of source.split("\n")) {
    const match = /^\| `([A-Za-z]+)` \| ([^|]+) \|/.exec(line)
    if (match !== null) rows.push({ construct: match[1]!, status: match[2]!.trim() })
  }
  return rows
}

/** Every SyntaxKind the lowering dispatches on (lower/expr.ts and
 * lower/stmt.ts switch cases and kind guards). A kind missing from the
 * coverage table means a construct reached the lowering without a v0 status. */
const DISPATCHED_KINDS = [
  "EmptyStatement",
  "VariableStatement",
  "ExpressionStatement",
  "IfStatement",
  "DoStatement",
  "WhileStatement",
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "ContinueStatement",
  "BreakStatement",
  "ReturnStatement",
  "WithStatement",
  "SwitchStatement",
  "LabeledStatement",
  "ThrowStatement",
  "TryStatement",
  "DebuggerStatement",
  "YieldExpression",
  "NumericLiteral",
  "BigIntLiteral",
  "StringLiteral",
  "RegularExpressionLiteral",
  "TemplateHead",
  "TemplateMiddle",
  "TemplateTail",
  "TemplateExpression",
  "NoSubstitutionTemplateLiteral",
  "Identifier",
  "FalseKeyword",
  "NullKeyword",
  "TrueKeyword",
  "ThisKeyword",
  "SuperKeyword",
  "ArrayLiteralExpression",
  "ObjectLiteralExpression",
  "PropertyAccessExpression",
  "ElementAccessExpression",
  "CallExpression",
  "NewExpression",
  "TaggedTemplateExpression",
  "TypeAssertionExpression",
  "ParenthesizedExpression",
  "FunctionExpression",
  "ArrowFunction",
  "DeleteExpression",
  "TypeOfExpression",
  "VoidExpression",
  "AwaitExpression",
  "PrefixUnaryExpression",
  "PostfixUnaryExpression",
  "BinaryExpression",
  "ConditionalExpression",
  "ClassExpression",
  "AsExpression",
  "NonNullExpression",
  "SatisfiesExpression",
  "FunctionDeclaration",
  "ClassDeclaration",
  "EnumDeclaration",
  "InterfaceDeclaration",
  "TypeAliasDeclaration",
]

const STATUSES = ["modelled", "refused", "n/a"]

describe("construct coverage (EL-COMP-016, TSL-C4)", () => {
  const source = readFileSync(SPEC, "utf8")
  const rows = parseTable(source)

  it("parses a non-empty table", () => {
    expect(rows.length).toBeGreaterThan(60)
  })

  it("every listed construct is a runtime SyntaxKind member", () => {
    const unknown = rows.filter((row) => !(row.construct in SyntaxKind))
    expect(unknown.map((row) => row.construct)).toEqual([])
  })

  it("every status is one of the registered vocabularies", () => {
    const invalid = rows.filter(
      (row) => !STATUSES.some((status) => row.status.startsWith(status)),
    )
    expect(invalid.map((row) => row.status)).toEqual([])
  })

  it("every lowering-dispatched kind has a coverage row", () => {
    const listed = new Set(rows.map((row) => row.construct))
    const missing = DISPATCHED_KINDS.filter((kind) => !listed.has(kind))
    expect(missing).toEqual([])
  })

  it("every dispatched kind actually exists in the runtime enumeration", () => {
    const missing = DISPATCHED_KINDS.filter((kind) => !(kind in SyntaxKind))
    expect(missing).toEqual([])
  })

  it("refused constructs name their registered TSL-E code", () => {
    const refusals = rows.filter((row) => row.status.startsWith("refused"))
    const withoutCode = refusals.filter((row) => !/TSL-E\d{3}/.test(row.status))
    expect(withoutCode).toEqual([])
  })
})

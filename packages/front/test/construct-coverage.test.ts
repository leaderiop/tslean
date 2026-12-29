import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { SyntaxKind } from "../src/tsapi.ts"
import { PARTS, REPO, type Sample, codesOfProject, samplesOf } from "./support/construct-samples.ts"
import { REFUSAL_PROJECTS, WITHOUT_A_PROGRAM } from "./support/refusal-projects.ts"
import { INSTEAD, LEGACY, PAGE, pageOf, titleOf } from "./support/unsupported-page.ts"

const SPEC = readFileSync(join(REPO, "spec/components/016-construct-coverage.md"), "utf8")

interface Row {
  construct: string
  status: string
  opaque: string
}

function parseTable(source: string): Row[] {
  return source.split("\n").flatMap((line) => {
    const [, construct, status, opaque] = /^\| `([A-Za-z]+)` \| ([^|]+) \| ([^|]+) \| /.exec(line) ?? []
    return construct === undefined ? [] : [{ construct, status: status!.trim(), opaque: opaque!.trim() }]
  })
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

/** What the table has to say of a construct with these samples. */
function rowOf(construct: string, samples: readonly Sample[]): Row {
  const codes = [...new Set(samples.flatMap(({ is }) => is.match(/TSL-E\d{3}/g) ?? []))].sort().join(", ")
  const accepted = samples.some(({ is }) => /^(?:modelled|opaque)$/.test(is))
  const opaque = [...new Set(samples.flatMap(({ externals }) => externals))].sort().map((name) => `\`${name}\``).join(", ")
  return { construct, status: samples.length === 0 ? "n/a" : codes === "" ? "modelled" : `${accepted ? "partial" : "refused"} (${codes})`, opaque: opaque === "" ? "—" : opaque }
}

/** The TypeScript files below `folder`, with their texts. */
const sourcesOf = (folder: string): { file: string; text: string }[] => readdirSync(join(REPO, folder), { withFileTypes: true }).flatMap((entry) => {
  const file = `${folder}/${entry.name}`
  if (entry.isDirectory()) return sourcesOf(file)
  return file.endsWith(".ts") ? [{ file, text: readFileSync(join(REPO, file), "utf8") }] : []
})

const rows = parseTable(SPEC)
const samples: Sample[] = []
const projects = new Map<string, readonly string[]>()
beforeAll(async () => {
  for (const part of PARTS) samples.push(...(await samplesOf(part)))
  for (const code of Object.keys(REFUSAL_PROJECTS)) projects.set(code, await codesOfProject(code))
}, 120_000)

describe("construct coverage (EL-COMP-016, TSL-C4)", () => {
  it("every listed construct is a runtime SyntaxKind member, and has one row", () => {
    expect(rows.length).toBeGreaterThan(110)
    expect(rows.filter(({ construct }) => !(construct in SyntaxKind))).toEqual([])
    expect(new Set(rows.map(({ construct }) => construct)).size).toBe(rows.length)
  })

  it("every lowering-dispatched kind exists and has a coverage row", () => {
    const listed = new Set(rows.map(({ construct }) => construct))
    expect(DISPATCHED_KINDS.filter((kind) => !(kind in SyntaxKind))).toEqual([])
    expect(DISPATCHED_KINDS.filter((kind) => !listed.has(kind))).toEqual([])
  })
})

describe("what becomes of each sample (T-P6-329)", () => {
  it("is what the comment above it says", () => {
    expect(samples.length).toBeGreaterThan(300)
    expect(samples.filter(({ says, is }) => says !== is).map(({ at, says, is }) => `${at} says ${says}, and it is ${is}`)).toEqual([])
  })

  it("is what the table says of its construct: change a row by hand, and this is red", () => {
    const shown = new Map(Map.groupBy(samples.filter(({ part }) => part !== "codes"), ({ row }) => row))
    // In a program without type errors nothing with `with` is left to refuse: the project of TSL-E234 has the row.
    const expected = rows.map(({ construct }) => (construct === "WithStatement" ? { construct, status: `refused (${projects.get("TSL-E234")!.join()})`, opaque: "—" } : rowOf(construct, shown.get(construct) ?? [])))
    expect(rows).toEqual(expected)
    expect([...shown.keys()].filter((row) => !rows.some(({ construct }) => construct === row)), "samples of a construct without a row").toEqual([])
  })

  it("only what no program has is n/a: every kind that the lowering takes has a sample", () => {
    expect(rows.filter(({ construct, status }) => status === "n/a" && DISPATCHED_KINDS.includes(construct))).toEqual([])
  })

  it("what is refused for good leaves the other declarations of its file and those that use them", () => {
    const permanent = samples.filter(({ part }) => part === "permanent")
    expect(permanent.filter(({ is }) => is.startsWith("refused")).map(({ is }) => is).sort()).toEqual(["refused TSL-E100", "refused TSL-E205", "refused TSL-E209", "refused TSL-E310"])
    expect(permanent.filter(({ is }) => is === "modelled").map(({ at }) => at.replace(/^.*\/|:\d+$/g, ""))).toEqual(["other.ts", "refused.ts"])
  })
})

describe("every code that can refuse", () => {
  const shown = () => new Set(samples.flatMap(({ is }) => is.match(/TSL-E\d{3}/g) ?? []))

  it("has a program, or the reason why there is none", () => {
    // The registries are quoted text too, and so is what gives a code without a row in them.
    const sources = ["packages/front/src", "packages/translate/src"].flatMap(sourcesOf)
    const named = [...new Set(sources.flatMap(({ text }) => [...text.matchAll(/"(TSL-E\d{3})"/g)].map(([, code]) => code!)))].sort()
    expect(named.length).toBeGreaterThan(110)
    const known = new Set([...shown(), ...projects.keys()])
    expect(named.filter((code) => !known.has(code))).toEqual(Object.keys(WITHOUT_A_PROGRAM).sort())
    expect(Object.keys(WITHOUT_A_PROGRAM).filter((code) => known.has(code)), "has a program now").toEqual([])
    const given = sources.filter(({ file }) => !/\/(?:diagnostics|codes|refusal)\.ts$/.test(file)).map(({ text }) => text).join("\n")
    for (const [code, why] of Object.entries(WITHOUT_A_PROGRAM)) if (why === "no source gives it") expect(given, code).not.toContain(`"${code}"`)
  })

  it("refuses its project with that code and no other", () => {
    expect([...projects]).toEqual(Object.entries(REFUSAL_PROJECTS).map(([code, { also = [] }]) => [code, [code, ...also].sort()]))
  })

  it("stands in the page for users with its program and what to write instead", () => {
    const page = readFileSync(join(REPO, PAGE), "utf8")
    const legacy = page.indexOf(`\n${LEGACY}\n`)
    expect(legacy).toBeGreaterThan(0)
    expect(page, "node --experimental-strip-types scripts/gen-unsupported-features.mjs").toBe(pageOf(samples, page.slice(legacy + 1)))
    for (const code of [...shown(), ...projects.keys()]) expect(page).toContain(`### ${code}: ${titleOf(code)}\n\nInstead: `)
    expect(Object.keys(INSTEAD).filter((code) => !page.includes(`### ${code}:`))).toEqual([])
  })
})

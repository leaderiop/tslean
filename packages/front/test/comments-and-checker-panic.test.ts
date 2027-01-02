import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { scanSpecAnnotations } from "../src/specs.ts"
import { InfiniteLiteralTypeError, SyntaxKind, certain } from "../src/tsapi.ts"
import type { CheckerAdapter, Node, SourceFile, TypeRef } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-326. Two refusals of programs that have nothing wrong: a comment that carries the tag of another tool was read as a
 * specification (`//@ts-ignore`, `TSL-E260`/`TSL-E261`), and the TypeScript 7.0.2 checker panics on the type of an empty array
 * literal that is an empty tuple (`(s.match(/a/g) ?? []).length`, `TSL-E241`). */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/comments-and-checker-panic"
const extracted = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: root }))

async function outcomesOf(file: string): Promise<Record<string, string>> {
  const { outcomes } = await extracted()
  const prefix = `v:${DIR}/${file}#`
  return Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(prefix)).map((o) => [o.decl.slice(prefix.length), [o.status, ...o.codes].join(" ")]))
}

// The scanner of TypeScript stays at such a sign for ever, so this is asked in a process with a limit.
it("the comments of a file with a `#` that begins no name are read to its end", () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-stray-sign-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", strict: true, types: [] }, files: ["a.ts"] }))
    writeFileSync(join(dir, "a.ts"), "// @ts-ignore\nexport const f = (n: number): number => n + 1\n# \n// @ts-expect-error\n")
    const script = `import { withProject } from ${JSON.stringify(new URL("../src/project.ts", import.meta.url).href)}
import { commentsOf } from ${JSON.stringify(new URL("../src/comments.ts", import.meta.url).href)}
withProject({ repoRoot: ${JSON.stringify(dir)}, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => console.log(JSON.stringify([...commentsOf(sourceFiles.find(({ fileName }) => fileName.endsWith("/a.ts"))).lines])))`
    expect(JSON.parse(outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script], { processorMs: 60_000 }))).toEqual([0, 63])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe("only the documented tags are read as a specification", () => {
  const read = (line: string): string => {
    const blocks = scanSpecAnnotations("f.ts", `${line}\nexport function f(x: number): number { return x }\n`, () => true)
    return blocks.length === 0 ? "comment" : blocks[0]!.malformed.length > 0 ? "malformed" : "specification"
  }

  it.each([
    "//@ts-ignore", "//@ts-expect-error a reason", "//@ts-check", "//@TS-IGNORE", "  //@ts-ignore", "//@jsx h", "//@flow", "//@internal", "//@todo x > 0",
    "//@Input() name", "//@Component({ a: 1 })", "//@scope/pkg", "//@__PURE__", "//@été", "//@react", "//@param x", "// @ts-ignore", "// @requires x > 0",
  ])("%s is a comment", (line) => {
    expect(read(line)).toBe("comment")
  })

  it.each(["//@ requires x > 0", "//@requires x > 0", "//@\tensures __result > 0", "//@ensures __result > 0", "//@ exact x", "//@exact x"])("%s is a specification", (line) => {
    expect(read(line)).toBe("specification")
  })

  it.each([
    // The documented form: whatever follows the space is meant as a tag.
    "//@ ensure x", "//@ pre x > 0", "//@ ts-ignore", "//@", "//@ ",
    // No space: a letter dropped, added, replaced or swapped, another case, and text run into the tag.
    "//@ensure x", "//@require x > 0", "//@reqiures x > 0", "//@esnures x", "//@ensrue x", "//@exatc x", "//@exat x", "//@exect x", "//@Requires x > 0", "//@ENSURES x",
    "//@ensures(x > 0)", "//@ensures__result > 0", "//@requiresx > 0", "//@ensure(x)", "//@requires", "//@exact x y",
    // No name after the `@`.
    "//@(requires x)", "//@@requires x",
  ])("%s is malformed, never dropped", (line) => {
    expect(read(line)).toBe("malformed")
  })

  it("a comment between two annotations and one below them leave the block whole", () => {
    const [block, ...rest] = scanSpecAnnotations("f.ts", "//@ requires x > 0\n//@ts-ignore\n//@ ensures __result > 0\n//@internal\nexport function f(x: number): number { return x }\n", () => true)
    expect(rest).toEqual([])
    expect(block?.lines.map((l) => [l.kind, l.line])).toEqual([["requires", 1], ["ensures", 3]])
    expect(block?.span.line).toBe(1)
  })

  it("the program has no diagnostic of a specification, keeps its one specification, and still records every use of @ts-ignore", async () => {
    const { program } = await extracted()
    expect(await outcomesOf("comments.ts")).toEqual({ ignored: "refused TSL-E254", above: "extracted", between: "extracted", tagged: "extracted" })
    const mod = program.modules.find((m) => m.path === `${DIR}/comments.ts`)!
    expect(program.diagnostics.filter((d) => /^TSL-E26/.test(d.code))).toEqual([])
    expect(mod.functions.filter((f) => f.specs !== null).map((f) => [f.name, f.specs?.requires.length, f.specs?.ensures.length])).toEqual([["between", 1, 1]])
    expect(mod.assumptions.filter((a) => a.k === "tsIgnore").map((a) => a.span.line)).toEqual([3, 8, 14])
  })
})

/** The nodes of `file`, in source order. */
function nodesOf(file: SourceFile): Node[] {
  const out: Node[] = []
  const visit = (node: Node): void => {
    out.push(node)
    node.forEachChild(visit)
  }
  file.forEachChild(visit)
  return out
}

function withQueries<A>(use: (adapter: CheckerAdapter, find: (text: string, kind: SyntaxKind, last?: boolean) => Node, nodes: readonly Node[]) => A): A {
  return withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles, errors }) => {
    expect(errors).toEqual([])
    const file = sourceFiles.find((f) => f.fileName.endsWith("/comments-and-checker-panic/queries.ts"))!
    const nodes = nodesOf(file)
    const find = (text: string, kind: SyntaxKind, last = false): Node => {
      const found = nodes.filter((n) => n.kind === kind && n.getText(file) === text)
      const node = last ? found.at(-1) : found[0]
      if (node === undefined) throw new Error(`no node ${text}`)
      return node
    }
    return use(adapter, find, nodes)
  })
}

/** Every query is asked through `certain`, so a panic that is only contained fails the row. */
describe("the type of an empty tuple literal has an answer", () => {
  const isEmptyTuple = (adapter: CheckerAdapter, type: TypeRef | undefined): boolean =>
    type !== undefined && certain(() => adapter.typeFacts(type).has("tuple")) && certain(() => adapter.tupleElements(type))?.length === 0

  it("at every node, one by one and in one batch", () => {
    withQueries((adapter, _find, nodes) => {
      const alone = nodes.map((node) => certain(() => adapter.typeAt(node)))
      const batch = certain(() => adapter.typesAt(nodes))
      expect(batch.map((type) => type && adapter.typeText(type))).toEqual(alone.map((type) => type && adapter.typeText(type)))
      const literals = nodes.filter((node) => node.kind === SyntaxKind.ArrayLiteralExpression && node.getText() === "[]")
      expect(literals).toHaveLength(9)
      expect(literals.filter((node) => !isEmptyTuple(adapter, certain(() => adapter.typeAt(node))))).toEqual([])
    })
  })

  it("of a member that holds one", () => {
    withQueries((adapter, find) => {
      const symbol = certain(() => adapter.symbolAt(find("none", SyntaxKind.Identifier, true)))!
      expect(isEmptyTuple(adapter, certain(() => adapter.typeOfSymbol(symbol)))).toBe(true)
    })
  })

  it("as the context of another literal, and without its nil", () => {
    withQueries((adapter, find, nodes) => {
      const rightOf = (name: string): Node => {
        const at = nodes.indexOf(find(name, SyntaxKind.Identifier))
        return nodes.slice(at).filter((n) => n.kind === SyntaxKind.ArrayLiteralExpression)[1]!
      }
      expect(isEmptyTuple(adapter, certain(() => adapter.contextualType(rightOf("sameContext"))))).toBe(true)
      const nilable = certain(() => adapter.contextualType(rightOf("context")))!
      expect(certain(() => adapter.unionParts(nilable))).toHaveLength(2)
      expect(isEmptyTuple(adapter, certain(() => adapter.nonNullable(nilable)))).toBe(true)
    })
  })

  it("as a member of a union and of a tuple, whose other members are answered too", () => {
    withQueries((adapter, find) => {
      const texts = (types: readonly TypeRef[] | undefined): readonly string[] | undefined => types?.map((t) => adapter.typeText(t))
      const union = certain(() => adapter.typeAt(find("pair ?? []", SyntaxKind.BinaryExpression)))!
      expect(texts(certain(() => adapter.unionParts(union)))?.toSorted()).toEqual(["[]", "[string]"])
      const nested = certain(() => adapter.typeAt(find("[[], [1]]", SyntaxKind.ArrayLiteralExpression)))!
      expect(texts(certain(() => adapter.typeArguments(nested)))).toEqual(["[]", "[number]"])
      const elements = certain(() => adapter.tupleElements(nested))
      expect(elements?.map((e) => [e.kind, adapter.typeText(e.type)])).toEqual([["required", "[]"], ["required", "[number]"]])
    })
  })

  it("read from the node `[]` itself, past `readonly []` and a tuple with a member; no other panic is given it", () => {
    withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.own-promise.json` }, ({ adapter, sourceFiles, errors }) => {
      expect(errors).toEqual([])
      const nodes = nodesOf(sourceFiles.find((f) => f.fileName.endsWith("/own-promise.ts"))!)
      const literal = nodes.find((n) => n.kind === SyntaxKind.ArrayLiteralExpression)!
      expect(adapter.typeText(certain(() => adapter.typeAt(literal))!)).toBe("[]")
      const infinite = nodes.find((n) => n.kind === SyntaxKind.NumericLiteral)!
      expect(() => certain(() => adapter.typeAt(infinite))).toThrow(InfiniteLiteralTypeError)
    })
  })

  it("but none where the library writes no type `[]`: the declaration is refused, and only it", async () => {
    const { outcomes, program } = await extractProgram(`${DIR}/tsconfig.no-promise.json`, { repoRoot: root })
    expect(program.diagnostics.map((d) => d.message)).toEqual([expect.stringContaining("the checker panicked on `typeAt`")])
    expect(outcomes.map((o) => [o.decl.split("#")[1], o.status, ...o.codes])).toEqual([["count", "refused", "TSL-E241"], ["ok", "extracted"]])
  })
})

describe("an empty list beside an array", () => {
  it("adds nothing to the array; beside anything else it is refused as before", async () => {
    expect(await outcomesOf("lists.ts")).toEqual({
      counted: "extracted", byOr: "extracted", nullable: "extracted", parenthesized: "extracted", neverList: "extracted",
      written: "extracted", writtenNever: "extracted", optional: "extracted", besideText: "extracted",
      onlyEmpty: "refused TSL-E115", returned: "refused TSL-E115", besideTuple: "refused TSL-E115", besideRecord: "refused TSL-E115",
      besideTwoArrays: "refused TSL-E103", besideSubclass: "refused TSL-E103", twoEmpty: "refused TSL-E103",
      besidePair: "refused TSL-E103", besideRefused: "refused TSL-E103",
    })
  })

  it("beside a match array the program has given a member, which is no list, it stays a member", async () => {
    const { outcomes } = await extractProgram(`${DIR}/tsconfig.augmented.json`, { repoRoot: root })
    expect(outcomes.filter((o) => o.decl.startsWith("v:")).map((o) => [o.decl.split("#")[1], o.status, ...o.codes])).toEqual([["alone", "refused", "TSL-E104"], ["beside", "refused", "TSL-E104"]])
  })

  it("the union is the array itself", async () => {
    const { program } = await extracted()
    const mod = program.modules.find((m) => m.path === `${DIR}/lists.ts`)!
    // What was mapped to see whether a member is an array leaves no declaration behind when it is none (`besideRefused`).
    expect(mod.types.map((t) => t.id)).toEqual([expect.stringContaining("StringOrArray")])
    const param = (name: string): unknown => mod.functions.find((f) => f.name === name)?.params[0]?.type
    expect(param("written")).toEqual({ k: "array", elem: { k: "num" }, readonly: false })
    expect(param("writtenNever")).toEqual({ k: "array", elem: { k: "num" }, readonly: false })
    expect(param("optional")).toEqual({ k: "option", some: { k: "array", elem: { k: "num" }, readonly: true }, none: "undef" })
  })
})

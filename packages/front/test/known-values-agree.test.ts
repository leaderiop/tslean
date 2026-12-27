import { initialisersIn, walkExpr, walkStmts, writtenValues, type TsirExpr } from "@ts-lean/tsir"
import { beforeAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { knownValues } from "../src/lower/expr/constant-value.ts"
import { extractCached } from "./support/extract-cache.ts"
import { SyntaxKind, withApi, type Node } from "../src/tsapi.ts"

/** T-P6-407: the value of an expression is asked of the source (`knownValues`) and of its TSIR (`writtenValues`). One may know less
 * than the other; two that both know must give the same values, or the front end admits a call for a value the translator does not name. */
const DIR = "packages/front/test/fixtures/value-of-a-claimed-literal/both"
const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

type Values = readonly unknown[] | "not known"
/** What each of the two says of the initialiser of `v` in the function of each name. */
const said = new Map<string, { readonly source: Values; readonly tsir: Values }>()
const source = new Map<string, Values>()

beforeAll(async () => {
  withApi(repoRoot, (session) => {
    const { program, adapter } = session.openProject(`${repoRoot}/${DIR}/tsconfig.json`)!
    const visit = (node: Node, owner: string): void => {
      const { name, initializer } = node as unknown as { readonly name?: { readonly text?: string }; readonly initializer?: Node }
      const declared = node.kind === SyntaxKind.VariableDeclaration ? name?.text : undefined
      if (declared === "v") {
        const values = knownValues({ adapter }, initializer!)
        source.set(owner, "why" in values ? "not known" : values)
      }
      node.forEachChild((child: Node) => visit(child, declared !== undefined && owner === "" ? declared : owner))
    }
    visit(program.getSourceFile(`${repoRoot}/${DIR}/input.ts`)! as unknown as Node, "")
  })
  const { program } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot })
  const constants = new Map(program.modules.flatMap((module) => module.constants).map((constant) => [String(constant.id), constant.value]))
  for (const fn of program.modules.flatMap((module) => module.functions)) {
    let init: TsirExpr | null = null
    walkStmts(fn.body, { stmt: (s) => { if (s.k === "let" && s.name === "v") init = s.init } })
    if (init !== null) said.set(fn.name, { source: source.get(fn.name)!, tsir: writtenValues(init, initialisersIn(fn, (id) => constants.get(id))) ?? "not known" })
  }
})

describe("the value of an expression, asked of the source and of its TSIR", () => {
  it.each<[string, readonly unknown[]]>([
    ["literal", [3]], ["text", ["a"]], ["negative", [-3]], ["zero", [0]], ["minusZero", [-0]], ["nothing", [undefined]],
    ["constOfConst", [1]], ["imported", [2]], ["importedZero", [-0]], ["cast", [1]], ["asConst", [1]], ["satisfied", [1]],
    ["conditional", [1, 2]], ["or", [1]], ["and", ["x"]], ["nullish", ["x"]], ["oneAsks", [2, 3]], ["twoZeros", [0, -0]], ["notAsked", [1]], ["flag", [true]], ["nil", [null]], ["negatedName", [-1]], ["twiceNegated", [1]], ["variable", [1]], ["named", ["a", "b"]], ["local", [1, undefined]], ["shadowed", [2]],
  ])("%s: both know it", (name, values) => {
    expect(said.get(name)).toEqual({ source: values, tsir: values })
  })

  it.each(["claimed", "parameter", "writtenLater", "called", "oneSide", "field", "notANumber"])("%s: only a type says it, and neither takes it", (name) => {
    expect(said.get(name)).toEqual({ source: "not known", tsir: "not known" })
  })

  it.each<[string, Values, Values]>([
    ["member", [2], "not known"], ["memberByKey", [2], "not known"],
  ])("%s: one of them says less", (name, source, tsir) => {
    expect(said.get(name)).toEqual({ source, tsir })
  })

  it.each(["writtenInClosure", "writtenByPattern", "writtenByList", "countedUp", "signedText"])("%s: a `let` that is written, and the sign of a text, have no value", (name) => {
    expect(source.get(name)).toBe("not known")
  })
})

/** The expressions of real programs. Each node of the TSIR is asked with the source it came from. */
describe("every expression of the corpus", () => {
  it("has the same values on both sides, where both know them", { timeout: 120000 }, async () => {
    const { program: tsir } = await extractCached("fixtures/tsconfig.json", repoRoot)
    const constants = new Map(tsir.modules.flatMap((module) => module.constants).map((constant) => [String(constant.id), constant.value]))
    const different: string[] = []
    let compared = 0
    withApi(repoRoot, (session) => {
      const { program, adapter } = session.openProject(`${repoRoot}/fixtures/tsconfig.json`)!
      const files = new Map<string, ReadonlyMap<string, Node>>()
      const nodesOf = (file: string): ReadonlyMap<string, Node> => {
        const known = files.get(file)
        if (known !== undefined) return known
        const nodes = new Map<string, Node>()
        const source = program.getSourceFile(`${repoRoot}/${file}`)! as unknown as Node
        const visit = (node: Node): void => {
          const at = `${node.getStart(source as never)}:${node.end}`
          if (!nodes.has(at)) nodes.set(at, node)
          node.forEachChild(visit)
        }
        visit(source)
        files.set(file, nodes)
        return nodes
      }
      for (const owner of tsir.modules.flatMap((module) => [...module.functions, ...module.constants])) {
        const initialiser = initialisersIn(owner, (id) => constants.get(id))
        const visitor = {
          expr: (e: TsirExpr): void => {
            const values = writtenValues(e, initialiser)
            const node = values === undefined ? undefined : nodesOf(e.span.file).get(`${e.span.start}:${e.span.end}`)
            const known = node === undefined ? undefined : knownValues({ adapter }, node)
            if (values === undefined || known === undefined || "why" in known) return
            compared += 1
            if (values.length !== known.length || !values.every((value) => known.some((other) => Object.is(other, value)))) different.push(`${e.span.file}:${e.span.line}`)
          },
        }
        if ("body" in owner) walkStmts(owner.body, visitor)
        else walkExpr(owner.value, visitor)
      }
    })
    expect(different).toEqual([])
    expect(compared).toBeGreaterThan(400)
  })
})

import { readFileSync, writeFileSync, rmSync } from "node:fs"
import type { TsirType } from "@ts-lean/tsir"
import { describe, expect, it } from "vitest"
import { SyntaxKind, checkerAdapter } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectSpecAnnotations, materializeSpecFile, lowerSpecExpression } from "../src/specs.ts"
import { collectTypeDecls } from "../src/types.ts"
import { bindLocal, withLocalScope, type LowerContext } from "../src/lower/context.ts"
import { lowerExpr } from "../src/lower/expr.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const FIXTURE_DIR = "packages/front/test/fixtures/specs"
const TS_CONFIG = `${FIXTURE_DIR}/tsconfig.json`

interface LoweredSynthetic {
  expr?: { k: string; op?: string; value?: unknown }
  refusal?: { code: string; message: string }
}

function renderType(type: TsirType): string {
  if (type.k === "num") return "number"
  if (type.k === "str") return "string"
  if (type.k === "bool") return "boolean"
  return "number"
}

async function specsFixture<A>(
  fnName: string,
  use: (fixture: { lowerSynthetic: (kind: "requires" | "ensures") => LoweredSynthetic }) => A,
): Promise<A> {
  const registry = await libraryRegistry
  const sourcePath = `${FIXTURE_DIR}/input.ts`
  const sourceText = readFileSync(sourcePath, "utf8")
  const annotations = collectSpecAnnotations(sourceText, fnName)
  const parameterTypes = [{ name: "n", type: { k: "num" } as TsirType }]
  const synthetic = materializeSpecFile(fnName, parameterTypes, annotations, renderType)

  const tsconfigPath = `${FIXTURE_DIR}/tsconfig.json`
  const tsconfig = JSON.parse(readFileSync(tsconfigPath, "utf8")) as { files: string[] }
  const previousFiles = tsconfig.files
  tsconfig.files = [...previousFiles, synthetic.fileName]
  writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2) + "\n")
  writeFileSync(`${FIXTURE_DIR}/${synthetic.fileName}`, synthetic.content)

  try {
    return await withProject(
      { repoRoot: repositoryRoot(), tsconfig: tsconfigPath },
      ({ checker, sourceFiles }) => {
        const syntheticSource = sourceFiles.find((file) =>
          file.fileName.endsWith(synthetic.fileName),
        )
        if (syntheticSource === undefined) throw new Error("synthetic spec file not loaded")
        const typesCtx = {
          checker,
          sourceFile: syntheticSource,
          sourceFiles,
          repoRoot: repositoryRoot(),
          decls: new Map(),
          ids: new Map(),
          aliases: new Map(),
          refusedEnums: new Set<string>(),
          diagnostics: [],
        }
        collectTypeDecls(typesCtx, sourceFiles)
        const ctx: LowerContext = {
          checker,
          adapter: checkerAdapter(checker),
          program: undefined as never,
          sf: syntheticSource,
          sourceFiles,
          repoRoot: repositoryRoot(),
          locals: new Map(),
          declIds: new Set(),
          diagnostics: [],
          assumptions: [],
          registry: registry as never,
          types: typesCtx,
          assumeCounter: { n: 0 },
          genDepth: { value: 0 },
        }
        const lowerSynthetic = (kind: "requires" | "ensures"): LoweredSynthetic => {
          const wrapperName = synthetic.functions.find((fn) => fn.includes(`_${kind}_`))
          if (wrapperName === undefined) throw new Error(`wrapper for ${kind} not found`)
          let expression: Node | undefined
          let wrapper: Node | undefined
          syntheticSource.forEachChild(function visit(node: Node) {
            if (expression !== undefined) return
            const fnName = (node as unknown as { name?: { text?: string } }).name?.text
            if (fnName === wrapperName) {
              wrapper = node
              const body = (node as unknown as {
                body?: { statements?: readonly { expression?: Node }[] }
              }).body
              const returnStatement = body?.statements?.find(
                (inner) => (inner as unknown as { expression?: Node }).expression !== undefined,
              )
              expression = (returnStatement as unknown as { expression?: Node } | undefined)?.expression
            }
            if (expression === undefined) node.forEachChild(visit)
          })
          if (expression === undefined) throw new Error(`spec expression for ${kind} not found`)
          // The wrapper's parameters (`__result`, then the function's) are the
          // spec's bindings, by the checker's symbol like any local.
          const found = expression
          return withLocalScope(ctx, () => {
            for (const parameter of (wrapper as unknown as { parameters: readonly { name: Node }[] }).parameters) {
              bindLocal(ctx, parameter.name, (parameter.name as unknown as { text: string }).text)
            }
            return lowerSpecExpression(ctx, found)
          })
        }
        return use({ lowerSynthetic })
      },
    )
  } finally {
    tsconfig.files = previousFiles
    writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2) + "\n")
    rmSync(`${FIXTURE_DIR}/${synthetic.fileName}`, { force: true })
  }
}

describe("spec annotations (route a: synthetic file in project scope)", () => {
  it("collects the //@ requires and //@ ensures lines above a function", () => {
    const sourceText = readFileSync(sourcePathText(), "utf8")
    const annotations = collectSpecAnnotations(sourceText, "pos")
    expect(annotations.requires).toEqual(["n > 0"])
    expect(annotations.ensures).toEqual(["__result > 0"])
    expect(collectSpecAnnotations(sourceText, "nonexistent").requires).toEqual([])

    function sourcePathText(): string {
      return `${FIXTURE_DIR}/input.ts`
    }
  })

  it("materializes a synthetic spec file with typed wrapper functions", () => {
    const synthetic = materializeSpecFile(
      "pos",
      [{ name: "n", type: { k: "num" } }],
      { requires: ["n > 0"], ensures: ["__result > 0"] },
      renderType,
    )
    expect(synthetic.fileName).toBe("__specs_pos.ts")
    expect(synthetic.functions).toEqual(["__spec_pos_requires_0", "__spec_pos_ensures_0"])
    expect(synthetic.content).toContain(
      "export function __spec_pos_requires_0(__result: number, n: number): boolean { return (n > 0) }",
    )
  })

  it("lowers the materialized spec expressions through the expression lowering", async () => {
    await specsFixture("pos", ({ lowerSynthetic }) => {
      const requires = lowerSynthetic("requires")
      if ("refusal" in requires) {
        throw new Error(`requires refused: ${JSON.stringify(requires.refusal)}`)
      }
      expect((requires as { expr: { k: string; op: string } }).expr).toMatchObject({
        k: "num",
        op: "gt",
      })
      const ensures = lowerSynthetic("ensures")
      expect(ensures).toHaveProperty("expr")
    })
  })

  it("refuses calls inside spec expressions (side-effect free specs)", async () => {
    await specsFixture("specWithCall", ({ lowerSynthetic }) => {
      const refused = lowerSynthetic("requires") as { refusal?: { code: string } }
      expect(refused.refusal?.code).toBe("TSL-E213")
    })
  })
})

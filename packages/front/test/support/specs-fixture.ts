import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TsirType } from "@ts-lean/tsir"
import type { Node } from "../../src/tsapi.ts"
import { collectSpecAnnotations, materializeSpecFile, lowerSpecExpression } from "../../src/specs.ts"
import { collectTypeDecls, createTypeMapContext } from "../../src/types.ts"
import { bindLocal, withLocalScope } from "../../src/lower/context.ts"
import { makeLowerContext } from "../../src/lower/lowerers.ts"
import { libraryRegistry } from "../../src/registry/index.ts"
import { withProject } from "../../src/project.ts"

/** The committed fixture, read only. The helper never writes inside the repository: it works in a private temp dir. */
const FIXTURE_DIR = decodeURIComponent(new URL("../fixtures/specs", import.meta.url).pathname)

export interface LoweredSynthetic {
  expr?: { k: string; op?: string; value?: unknown }
  refusal?: { code: string; message: string }
}

export function renderType(type: TsirType): string {
  if (type.k === "num") return "number"
  if (type.k === "str") return "string"
  if (type.k === "bool") return "boolean"
  return "number"
}

export async function specsFixture<A>(
  fnName: string,
  use: (fixture: { lowerSynthetic: (kind: "requires" | "ensures") => LoweredSynthetic }) => A,
  /** Replace the committed fixture's `input.ts` text (T-BLT-23: a spec the shared fixture must not carry). */
  sourceOverride?: string,
): Promise<A> {
  const registry = await libraryRegistry
  const sourceText = sourceOverride ?? readFileSync(join(FIXTURE_DIR, "input.ts"), "utf8")
  const annotations = collectSpecAnnotations(sourceText, fnName)
  const parameterTypes = [{ name: "n", type: { k: "num" } as TsirType }]
  const synthetic = materializeSpecFile(fnName, parameterTypes, annotations, renderType)

  // A private copy of the fixture (T-TRK-04): the committed fixtures/specs files are never modified, and
  // no whole-tree walker (front-hygiene) can see the synthetic file. The temp dir is also the project's
  // `repoRoot`: the program, the type-map context and the lower context all name files relative to it.
  const dir = mkdtempSync(join(tmpdir(), "specs-fixture-"))
  const tsconfig = JSON.parse(readFileSync(join(FIXTURE_DIR, "tsconfig.json"), "utf8")) as { files: string[] }
  const tsconfigPath = join(dir, "tsconfig.json")
  const root = dir
  try {
    writeFileSync(join(dir, "input.ts"), sourceText)
    writeFileSync(join(dir, synthetic.fileName), synthetic.content)
    writeFileSync(tsconfigPath, JSON.stringify({ ...tsconfig, files: [...tsconfig.files, synthetic.fileName] }, null, 2) + "\n")
    return await withProject(
      { repoRoot: root, tsconfig: tsconfigPath },
      ({ adapter, program, sourceFiles }) => {
        const syntheticSource = sourceFiles.find((file) =>
          file.fileName.endsWith(synthetic.fileName),
        )
        if (syntheticSource === undefined) throw new Error("synthetic spec file not loaded")
        const typesCtx = createTypeMapContext({ adapter, sourceFile: syntheticSource, sourceFiles, repoRoot: root })
        collectTypeDecls(typesCtx, sourceFiles)
        const ctx = makeLowerContext({
          adapter,
          program,
          sf: syntheticSource,
          sourceFiles,
          repoRoot: root,
          declIds: new Set(),
          diagnostics: [],
          assumptions: [],
          registry: registry as never,
          types: typesCtx,
        })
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
    rmSync(dir, { recursive: true, force: true })
  }
}


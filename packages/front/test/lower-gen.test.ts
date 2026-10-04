import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { SyntaxKind, checkerAdapter } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectTypeDecls } from "../src/types.ts"
import { bindLocal, valueDeclId, type LowerContext } from "../src/lower/context.ts"
import { lowerExpr } from "../src/lower/expr.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface GenFixture {
  ctx: LowerContext
  lowerConstInitializer: (name: string) => TsirExpr
  lowerNode: (node: Node) => TsirExpr
  diagnostics: readonly { code: string }[]
}

async function genFixture<A>(
  tsconfig: string,
  markerFile: string,
  use: (fixture: GenFixture) => A,
): Promise<A> {
  const registry = await libraryRegistry
  return withProject({ repoRoot: repositoryRoot(), tsconfig }, ({ checker, program, sourceFiles }) => {
    const sourceFile = sourceFiles.find((file) => file.fileName.endsWith(markerFile))
    if (sourceFile === undefined) throw new Error(`fixture ${markerFile} not found`)
    const typesCtx = {
      checker,
      sourceFile,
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
      program,
      sf: sourceFile,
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
    const lowerConstInitializer = (name: string): TsirExpr => {
      let hit: Node | undefined
      sourceFile.forEachChild(function visit(node: Node) {
        if (hit !== undefined) return
        if (node.kind !== SyntaxKind.VariableStatement) {
          node.forEachChild(visit)
          return
        }
        const statement = node as unknown as {
          declarationList?: { declarations?: readonly { name?: { text?: string }; initializer?: Node }[] }
        }
        const declaration = statement.declarationList?.declarations?.[0]
        const declarationName = (declaration?.name as unknown as { text?: string } | undefined)?.text
        if (declarationName !== name || declaration?.initializer === undefined) {
          node.forEachChild(visit)
          return
        }
        hit = declaration.initializer
      })
      if (hit === undefined) throw new Error(`fixture const ${name} not found`)
      return lowerExpr(ctx, hit) as unknown as TsirExpr
    }
    return use({
      ctx,
      lowerConstInitializer,
      lowerNode: (node) => lowerExpr(ctx, node) as unknown as TsirExpr,
      diagnostics: ctx.diagnostics,
    })
  })
}

describe("lowerExpr generator blocks", () => {
  it("lowers Effect.gen to a libCall whose generator argument wraps a genBlock", async () => {
    const registry = await libraryRegistry
    await withProject(
      { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/gen/tsconfig.json" },
      ({ checker, program, sourceFiles }) => {
        const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/gen/input.ts"))
        if (sourceFile === undefined) throw new Error("fixture input.ts not found")
        const typesCtx = {
          checker,
          sourceFile,
          sourceFiles,
          repoRoot: repositoryRoot(),
          decls: new Map(),
          ids: new Map(),
          aliases: new Map(),
          refusedEnums: new Set<string>(),
          diagnostics: [],
        }
        collectTypeDecls(typesCtx, sourceFiles)
        // Module-level function declarations become value declaration ids so
        // calls inside the generator body resolve (makeReceipt, lookupBalance…).
        const declIds = new Set<`v:${string}#${string}`>()
        sourceFile.forEachChild(function visitModuleDecl(node: Node) {
          if (node.kind === SyntaxKind.FunctionDeclaration) {
            const fnName = (node as unknown as { name?: { text?: string } }).name?.text
            if (fnName !== undefined) declIds.add(valueDeclId(repositoryRoot(), sourceFile.fileName, fnName))
          }
          if (node.kind === SyntaxKind.VariableStatement) {
            const statement = node as unknown as {
              declarationList?: {
                declarations?: readonly {
                  name?: { text?: string }
                  initializer?: { kind?: number }
                }[]
              }
            }
            const declaration = statement.declarationList?.declarations?.[0]
            const valueName = (declaration?.name as unknown as { text?: string } | undefined)?.text
            const initKind = declaration?.initializer?.kind
            if (
              valueName !== undefined &&
              initKind !== undefined &&
              (initKind === 219 || initKind === 220)
            ) {
              declIds.add(valueDeclId(repositoryRoot(), sourceFile.fileName, valueName))
            }
          }
          node.forEachChild(visitModuleDecl)
        })
        // The enclosing arrow's parameters bind before the generator body
        // lowers (the generator references them as captures).
        const ctx: LowerContext = {
          checker,
          adapter: checkerAdapter(checker),
          program,
          sf: sourceFile,
          sourceFiles,
          repoRoot: repositoryRoot(),
          locals: new Map(),
          declIds,
          diagnostics: [],
          assumptions: [],
          registry: registry as never,
          types: typesCtx,
          assumeCounter: { n: 0 },
        genDepth: { value: 0 },
        }
        bindParameters(ctx, sourceFile, ["accounts", "from", "to", "amount"])
        let initializer: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (initializer !== undefined) return
          if (node.kind !== SyntaxKind.VariableStatement) {
            node.forEachChild(visit)
            return
          }
          const statement = node as unknown as {
            declarationList?: { declarations?: readonly { name?: { text?: string }; initializer?: Node }[] }
          }
          const declaration = statement.declarationList?.declarations?.[0]
          if ((declaration?.name as unknown as { text?: string })?.text === "simple") {
            initializer = declaration?.initializer
          }
        })
        if (initializer === undefined) throw new Error("simple not found")
        const call = lowerExpr(ctx, initializer) as unknown as Record<string, unknown>
        // The block-owner lowering returns the owner's libCall (typed as the
        // Effect, T-P5-02) whose one argument is the generator lambda; the
        // lambda's body is the genBlock statement wrapping the lowered
        // generator statements.
        expect(call.k).toBe("libCall")
        expect(call.model).toBe("pkg:effect/Effect#gen")
        expect((call.type as { model?: string }).model).toBe("pkg:effect/Effect#Effect")
        const expr = (call.args as Record<string, unknown>[])[0]!
        expect(expr.k).toBe("lambda")
        expect(expr.params).toEqual([])
        const statements = expr.body as TsirStmt[]
        expect(statements).toHaveLength(1)
        const genBlock = statements[0] as unknown as {
          k: string
          lib: string
          body: TsirStmt[]
        }
        expect(genBlock.k).toBe("genBlock")
        expect(genBlock.lib).toBe("pkg:effect/Effect#gen")
        const rendered = JSON.stringify(genBlock.body)
        expect(rendered).toContain("yieldStar")
      },
    )
  })

  it("refuses generators outside registered block owners (TSL-E251)", async () => {
    await genFixture("packages/front/test/fixtures/gen/tsconfig.json", "/fixtures/gen/input.ts", ({ lowerConstInitializer }) => {
      expect(lowerConstInitializer("unowned")).toHaveProperty("code", "TSL-E251")
    })
  })

  it("refuses bare yield inside a generator block (TSL-E252)", async () => {
    await genFixture("packages/front/test/fixtures/gen/tsconfig.json", "/fixtures/gen/input.ts", ({ lowerConstInitializer, diagnostics }) => {
      expect(lowerConstInitializer("bareYieldGen")).toHaveProperty("code", "TSL-E252")
      expect(diagnostics.map((d) => d.code)).toContain("TSL-E252")
    })
  })

  // T-M0-21: opens the whole fixtures corpus as a checker project (the
  // callback-scoped withProject cannot be shared); measured 2.3 s wall at
  // load 95, 6.2 s at load 145. Explicit budget, global 5 s untouched.
  it("lowers the ledger-service Effect.gen body into a genBlock (corpus parity)", { timeout: 30000 }, async () => {
    const registry = await libraryRegistry
    await withProject(
      { repoRoot: repositoryRoot(), tsconfig: "fixtures/tsconfig.json" },
      ({ checker, program, sourceFiles }) => {
        const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("ledger-service.ts"))
        if (sourceFile === undefined) throw new Error("ledger-service.ts not found")
        const typesCtx = {
          checker,
          sourceFile,
          sourceFiles,
          repoRoot: repositoryRoot(),
          decls: new Map(),
          ids: new Map(),
          aliases: new Map(),
          refusedEnums: new Set<string>(),
          diagnostics: [],
        }
        collectTypeDecls(typesCtx, sourceFiles)
        // Module-level function declarations become value declaration ids so
        // calls inside the generator body resolve (makeReceipt, lookupBalance…).
        const declIds = new Set<`v:${string}#${string}`>()
        sourceFile.forEachChild(function visitModuleDecl(node: Node) {
          if (node.kind === SyntaxKind.FunctionDeclaration) {
            const fnName = (node as unknown as { name?: { text?: string } }).name?.text
            if (fnName !== undefined) declIds.add(valueDeclId(repositoryRoot(), sourceFile.fileName, fnName))
          }
          if (node.kind === SyntaxKind.VariableStatement) {
            const statement = node as unknown as {
              declarationList?: {
                declarations?: readonly {
                  name?: { text?: string }
                  initializer?: { kind?: number }
                }[]
              }
            }
            const declaration = statement.declarationList?.declarations?.[0]
            const valueName = (declaration?.name as unknown as { text?: string } | undefined)?.text
            const initKind = declaration?.initializer?.kind
            if (
              valueName !== undefined &&
              initKind !== undefined &&
              (initKind === 219 || initKind === 220)
            ) {
              declIds.add(valueDeclId(repositoryRoot(), sourceFile.fileName, valueName))
            }
          }
          node.forEachChild(visitModuleDecl)
        })
        // The enclosing arrow's parameters bind before the generator body
        // lowers (the generator references them as captures).
        const ctx: LowerContext = {
          checker,
          adapter: checkerAdapter(checker),
          program,
          sf: sourceFile,
          sourceFiles,
          repoRoot: repositoryRoot(),
          locals: new Map(),
          declIds,
          diagnostics: [],
          assumptions: [],
          registry: registry as never,
          types: typesCtx,
          assumeCounter: { n: 0 },
        genDepth: { value: 0 },
        }
        bindParameters(ctx, sourceFile, ["accounts", "from", "to", "amount"])
        const genBodies: TsirStmt[][] = []
        sourceFile.forEachChild(function visit(node: Node) {
          const isGenCall =
            node.kind === SyntaxKind.CallExpression &&
            node.getText().startsWith("Effect.gen")
          if (!isGenCall) {
            node.forEachChild(visit)
            return
          }
          const call = lowerExpr(ctx, node) as unknown as {
            k?: string
            args?: { k?: string; body?: { k?: string }[] }[]
          }
          expect(call.k, JSON.stringify(call)).toBe("libCall")
          const lowered = call.args?.[0] ?? {}
          expect(lowered.k, JSON.stringify(lowered)).toBe("lambda")
          const statements = lowered.body ?? []
          expect(statements).toHaveLength(1)
          expect((statements[0] as unknown as { k: string }).k).toBe("genBlock")
          genBodies.push(statements as TsirStmt[])
        })
        expect(genBodies.length).toBeGreaterThan(0)
      },
    )
  })
})

/** Bind the enclosing arrow's parameters (by the checker's symbol, as the
 * function lowering does) before a generator body inside it lowers: the
 * generator references them as captures. */
function bindParameters(ctx: LowerContext, sourceFile: Node, names: readonly string[]): void {
  sourceFile.forEachChild(function visit(node: Node) {
    if (node.kind === SyntaxKind.Parameter) {
      const name = (node as unknown as { name: Node }).name
      const text = (name as unknown as { text?: string }).text
      if (text !== undefined && names.includes(text)) bindLocal(ctx, name, text)
    }
    node.forEachChild(visit)
  })
}

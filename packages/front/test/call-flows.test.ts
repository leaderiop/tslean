import { Checker } from "typescript/unstable/sync"
import { afterEach, describe, expect, it } from "vitest"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext } from "../src/types.ts"
import { makeLowerContext, type LowerContext } from "../src/lower/context.ts"
import type { Diagnostic } from "@ts-lean/tsir"
import { lowerOpaqueCall } from "../src/lower/call-flows.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"

/** The relation, through its one entry point (T-FLOW-08): the refusal of an opaque call over `node`, or undefined. */
function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined {
  const built = lowerOpaqueCall(ctx, { call: node }, { libCall: { model: "pkg:test/probe#call" as never, receiver: null, args: [], type: { k: "prim", name: "number" } as never } }, node, callee)
  return "code" in built ? built : undefined
}

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly ctx: LowerContext
  /** The first call or `new` below the declaration `name` of input.ts. */
  readonly callOf: (name: string) => Node
}

async function callFlowsFixture<A>(use: (fixture: Fixture) => A): Promise<A> {
  const registry = await libraryRegistry
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/call-flows/tsconfig.json" },
    ({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/call-flows/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const types = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
      collectTypeDecls(types, sourceFiles)
      const ctx = makeLowerContext({
        adapter,
        program,
        sf: sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        declIds: new Set<`v:${string}#${string}`>(),
        diagnostics: [],
        assumptions: [],
        registry,
        types,
      })
      const callOf = (name: string): Node => {
        let declaration: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (declaration !== undefined) return
          if (node.kind === SyntaxKind.VariableDeclaration && (node as unknown as { name: { text?: string } }).name.text === name) declaration = node
          else node.forEachChild(visit)
        })
        if (declaration === undefined) throw new Error(`declaration ${name} not found`)
        let call: Node | undefined
        declaration.forEachChild(function visit(node: Node) {
          if (call !== undefined) return
          if (node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.NewExpression) call = node
          else node.forEachChild(visit)
        })
        if (call === undefined) throw new Error(`no call in ${name}`)
        return call
      }
      return use({ ctx, callOf })
    },
  )
}

describe("libraryCallFlowRefusal (T-P3-15)", () => {
  it.each([
    ["fromCallback", "Array.from", "xss", "argument 1 of Array.from (number[][]) into its parameter type Len at `[]`: the value there is an array"],
    ["arrayOf", "Array.of", "xs", "argument 1 of Array.of (number[]) into its parameter type Len: the value there is an array"],
    ["fill", "fill", "xs", "argument 1 of fill (number[]) into its parameter type Len: the value there is an array"],
    ["mapSet", "set", "xs", "argument 2 of set (number[]) into its parameter type Len: the value there is an array"],
    ["fromString", "Array.from", "s", "argument 1 of Array.from (string) into its parameter type Len at `[]`: the value there is a string"],
    ["fromMapCallback", "Array.from", "m", "argument 1 of Array.from (Map<string, number>) into its parameter type Len at `[]`: the value there is an array"],
    ["mapFromMap", "Map", "m", "argument 1 of Map (Map<string, number[]>) into its parameter type [string, Len] at `[].[]`: the value there is an array"],
    ["values", "Object.values", "{ field: xs }", "argument 1 of Object.values (RecordField) into its parameter type Len at `field`: the value there is an array"],
    ["replaceCallback", "replace", "(m: Len) => `${({ ...m }).length}`", "argument 2 of replace ((Len) => string) into its parameter type Len at `(param 1)`: the value there is a string"],
  ])("%s is refused with TSL-E305, located at the argument", async (name, callee, argument, flow) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      const found = libraryCallFlowRefusal(ctx, callOf(name), callee)
      expect(found, name).toBeDefined()
      expect(found?.code).toBe("TSL-E305")
      expect(found?.message).toContain(`structural flow of ${flow}, not an object record`)
      // Located at the argument, not at the call.
      expect(found === undefined ? undefined : ctx.sf.text.slice(found.span.start, found.span.end)).toBe(argument)
      // The refusal is recorded in the context's sink, once.
      expect(ctx.diagnostics.filter((d) => d.code === "TSL-E305")).toHaveLength(1)
    })
  })

  it.each([
    ["okFromCallback", "Array.from"],
    ["okArrayOf", "Array.of"],
    ["okFill", "fill"],
    ["okMapSet", "set"],
    ["okFromString", "Array.from"],
    ["okFromMapCallback", "Array.from"],
    ["okMapFromMap", "Map"],
    ["okValues", "Object.values"],
    ["okReplaceCallback", "replace"],
  ])("%s, the same callee with record-typed arguments, is accepted", async (name, callee) => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf(name), callee), name).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  it("a call with no arguments is accepted", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      expect(libraryCallFlowRefusal(ctx, callOf("noArguments"), "Map")).toBeUndefined()
      expect(libraryCallFlowRefusal(ctx, callOf("noArgumentCall"), "Math.random")).toBeUndefined()
    })
  })

  it("a parameter type that names an element container but is no type reference returns a result, not a throw", async () => {
    await callFlowsFixture(({ ctx, callOf }) => {
      // `typeArguments` of the user `Iterator` meets a non-reference handle (a native panic the
      // adapter contains): the element is unknown, so there is no flow to refuse.
      const call = callOf("nonReferenceContainer")
      expect(() => libraryCallFlowRefusal(ctx, call, "takesIterator")).not.toThrow()
      expect(libraryCallFlowRefusal(ctx, call, "takesIterator")).toBeUndefined()
      expect(ctx.diagnostics).toEqual([])
    })
  })

  describe("checker panics (T-CHK-04)", () => {
    // The adapter contains a native panic; the walk must not read it as "nothing to relate".
    // The raw checker is not reachable through the adapter, so the panic is injected on the
    // native `Checker` class every instance shares, and restored after each test.
    const restores: Array<() => void> = []
    afterEach(() => {
      for (const restore of restores.splice(0)) restore()
    })
    const panicking = (_ctx: LowerContext, method: "isTypeAssignableTo" | "getSignaturesOfType", when: (...args: never[]) => boolean) => {
      const checker = Checker.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
      const original = checker[method]!
      checker[method] = function (this: unknown, ...args: unknown[]) {
        if (when(...(args as never[]))) throw new Error("injected checker panic")
        return original.apply(this, args)
      }
      restores.push(() => {
        checker[method] = original
      })
    }

    it("the union case: no panic, the one assignable constituent is the candidate and the call is refused", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        expect(libraryCallFlowRefusal(ctx, callOf("unionParam"), "Array.of")?.code).toBe("TSL-E305")
      })
    })

    it("a panic on the assignability of a constituent fails loudly (a wrongly kept candidate would lose the refusal)", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        panicking(ctx, "isTypeAssignableTo", (_source, target) => ctx.adapter.typeText(target as never) === "Len")
        expect(() => libraryCallFlowRefusal(ctx, callOf("unionParam"), "Array.of")).toThrow(/checker panicked/)
      })
    })

    it("a panic reading a function parameter's call signature fails loudly instead of accepting", async () => {
      await callFlowsFixture(({ ctx, callOf }) => {
        const call = callOf("replaceCallback")
        expect(libraryCallFlowRefusal(ctx, call, "replace")?.code).toBe("TSL-E305")
        ctx.diagnostics.length = 0
        // `String#replace`'s second parameter (a function type with an `any` rest) is walked by its call signature.
        panicking(ctx, "getSignaturesOfType", (type) => ctx.adapter.typeText(type as never).includes("substring: string"))
        expect(() => libraryCallFlowRefusal(ctx, call, "replace")).toThrow(/checker panicked/)
      })
    })
  })
})

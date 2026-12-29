// Pins for the four mutants of T-BLT-03 that survived its review (R2, R11, R12, R15), added by T-BLT-05
// (PROTOCOL §6.5, filed from the T-BLT-03 reviewer's report). Each title names the mutant it kills; the
// handoff records the apply / fail / revert proof.
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinRef, builtinRow, selectForm } from "@ts-lean/tsir/builtins"
import type { FormCall } from "@ts-lean/tsir/builtins"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, registerDeclaration } from "../src/types.ts"
import { beginDeclaration, bindLocal, withLocalScope, type LowerContext } from "../src/lower/context.ts"
import { makeLowerContext } from "../src/lower/lowerers.ts"
import { callShapeFacts, extCallReceiverNode, lowerExpr, typeResolverOf } from "../src/lower/expr.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly ctx: LowerContext
  readonly lowerByName: (name: string) => TsirExpr | Diagnostic
}

async function fixture<A>(use: (fixture: Fixture) => A): Promise<A> {
  const registry = await libraryRegistry
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/lowering-catalogue-mutants/tsconfig.json" },
    ({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/lowering-catalogue-mutants/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const types = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
      collectTypeDecls(types, sourceFiles)
      const ctx = makeLowerContext({ adapter, program, sf: sourceFile, sourceFiles, repoRoot: repositoryRoot(), declIds: new Set(), diagnostics: [], assumptions: [], registry, types })
      const lowerByName = (name: string): TsirExpr | Diagnostic => {
        beginDeclaration(ctx)
        let initializer: Node | undefined
        sourceFile.forEachChild((node: Node) => {
          if (node.kind !== SyntaxKind.VariableStatement) return
          const declaration = (node as unknown as { declarationList: { declarations: readonly { name: { text: string }; initializer?: Node }[] } }).declarationList.declarations[0]
          if (declaration?.name.text === name) initializer = declaration.initializer
        })
        if (initializer === undefined) throw new Error(`fixture const ${name} not found`)
        if (initializer.kind === SyntaxKind.ArrowFunction) {
          const arrow = initializer as unknown as { parameters: readonly { name: Node }[]; body: Node }
          return withLocalScope(ctx, () => {
            for (const parameter of arrow.parameters) bindLocal(ctx, parameter.name, (parameter.name as unknown as { text: string }).text)
            return lowerExpr(ctx, arrow.body)
          })
        }
        return lowerExpr(ctx, initializer)
      }
      return use({ ctx, lowerByName })
    },
  )
}

const codeOf = (value: TsirExpr | Diagnostic): string | undefined => ("code" in value ? value.code : undefined)

describe("R2: `Object.is` is the library's own, recognised by resolved origin and not by callee text", () => {
  it("[mutant: recognition by callee text] the global `Object.is` refuses TSL-E207", async () => {
    await fixture(({ lowerByName }) => {
      expect(codeOf(lowerByName("plainObjectIs"))).toBe("TSL-E207")
    })
  })

  it("[mutant: recognition by callee text] a user value named `Object` is not the library's: TSL-E213 (a local origin), never TSL-E207", async () => {
    await fixture(({ lowerByName }) => {
      expect(codeOf(lowerByName("shadowedObjectIs"))).toBe("TSL-E213")
    })
  })

  it("an alias of the global or a detached `Object.is` has a local origin: TSL-E213, not TSL-E207", async () => {
    await fixture(({ lowerByName }) => {
      expect(codeOf(lowerByName("aliasedObjectIs"))).toBe("TSL-E213")
      expect(codeOf(lowerByName("detachedObjectIs"))).toBe("TSL-E213")
    })
  })
})

describe("R11: an uncatalogued library origin is an opaque external whose receiver comes only from the catalogue ref", () => {
  it("[mutant: the fallback assigns the receiver] `Intl.getCanonicalLocales` (a static, no catalogue row) is an extCall WITHOUT a receiver", async () => {
    await fixture(({ lowerByName }) => {
      const lowered = lowerByName("canonicalLocales")
      expect(lowered).toMatchObject({ k: "extCall", ext: "x:es/Intl#getCanonicalLocales" })
      expect(lowered).not.toHaveProperty("receiver")
    })
  })

  // `extCallReceiverNode` directly: an origin outside the catalogue's id grammar has no ref, so the receiver
  // is the object the member is read from unless that object is the library's own global.
  const callee = (target: object): Node => ({ kind: SyntaxKind.PropertyAccessExpression, expression: target }) as unknown as Node
  const ctxOf = (global: boolean) =>
    ({
      adapter: {
        symbolAt: (node: { sym?: string }) => node.sym,
        canonicalSymbol: (symbol: string) => symbol,
        declarationPaths: () => [],
        symbolName: () => (global ? "undefined" : "other"),
        symbolFacts: () => new Set<string>(),
      },
    }) as unknown as LowerContext

  it("[mutant: the fallback assigns the receiver] no ref and the object IS the library global: no receiver", () => {
    const target = { sym: "global" }
    expect(extCallReceiverNode(ctxOf(true), callee(target), { k: "lib" }, undefined)).toBeUndefined()
  })

  it("no ref and the object is not the global: the object is the receiver", () => {
    const target = { sym: "value" }
    expect(extCallReceiverNode(ctxOf(false), callee(target), { k: "lib" }, undefined)).toBe(target)
  })

  it("[mutant: a static member gets a receiver] a ref decides: an instance member has one, a static does not", () => {
    const target = { sym: "value" }
    const instance = builtinRef("lib:es/ReadonlyArray#prototype.map")!
    const member = builtinRef("lib:es/Intl#getCanonicalLocales")!
    expect(extCallReceiverNode(ctxOf(false), callee(target), { k: "lib" }, instance)).toBe(target)
    expect(extCallReceiverNode(ctxOf(false), callee(target), { k: "lib" }, member)).toBeUndefined()
  })
})

describe("R12: `callShapeFacts` refuses a callback with no single signature", () => {
  // Overloads and unions are refused earlier (TSL-E232 / TSL-E103) when the callback is lowered, so no
  // program reaches the multi-signature case; the function is exercised directly over a constructed
  // checker answer. Should the earlier refusal ever be lifted, this is the only guard left.
  const map = builtinRow(builtinRef("lib:es/ReadonlyArray#prototype.map")!)
  const shapeOf = (signatures: readonly string[]) => {
    const ctx = {
      adapter: {
        typeAt: () => "callback-type",
        callSignatures: () => signatures,
        signatureShape: (signature: string) => ({ parameters: signature === "one" ? [{}] : [{}, {}, {}], rest: signature === "rest" }),
      },
    } as unknown as LowerContext
    const node = { arguments: [{}] } as unknown as Node
    return callShapeFacts(ctx, node, map).callbacks.get(0)
  }

  it("[mutant: accept the first signature] two call signatures are `no-single-signature`", () => {
    expect(shapeOf(["one", "three"])).toBe("no-single-signature")
  })

  it("no call signature is `no-single-signature`", () => {
    expect(shapeOf([])).toBe("no-single-signature")
  })

  it("one call signature reports its parameter count and rest bit", () => {
    expect(shapeOf(["one"])).toEqual({ params: 1, rest: false })
    expect(shapeOf(["rest"])).toEqual({ params: 3, rest: true })
  })
})

describe("R15: `typeResolverOf.declares` is true only for a record, union or enum the program declares", () => {
  const sortRow = builtinRow(builtinRef("lib:es/Array#prototype.sort")!)
  const maybe: TsirType = { k: "option", some: { k: "num" }, none: "undef" }

  it("[mutant: declares is always true] an alias of `number | undefined`, an undeclared ref and a record", async () => {
    await fixture(({ ctx }) => {
      registerDeclaration(ctx.types, { k: "alias", id: "t:input.ts#Maybe" as never, name: "Maybe", target: maybe })
      registerDeclaration(ctx.types, { k: "record", id: "t:input.ts#Rec" as never, name: "Rec", fields: [], exact: true })
      const resolver = typeResolverOf(ctx)
      expect(resolver.declares?.({ k: "ref", decl: "t:input.ts#Maybe" as never })).toBe(false)
      expect(resolver.declares?.({ k: "ref", decl: "t:input.ts#NotDeclared" as never })).toBe(false)
      expect(resolver.declares?.({ k: "ref", decl: "t:input.ts#Rec" as never })).toBe(true)
      expect(resolver.declares?.({ k: "num" })).toBe(false)
    })
  })

  it("[mutant: declares is always true] a `sort` over an alias of `number | undefined` stays unmodelled (the opaque external)", async () => {
    await fixture(({ ctx }) => {
      registerDeclaration(ctx.types, { k: "alias", id: "t:input.ts#Maybe" as never, name: "Maybe", target: maybe })
      const array: TsirType = { k: "array", elem: { k: "ref", decl: "t:input.ts#Maybe" as never }, readonly: false }
      const comparator: TsirType = { k: "fn", params: [{ k: "num" }, { k: "num" }], result: { k: "num" }, throws: null }
      const selected = selectForm(sortRow, { receiver: array, args: [comparator], result: array } satisfies FormCall, typeResolverOf(ctx))
      expect(selected).toMatchObject({ k: "unmodelled", reason: "a `sort` over elements that may be `undefined`" })
      // The control: the same comparator over a plain `number[]` IS the `sort(cmp)` form.
      const plain: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
      expect(selectForm(sortRow, { receiver: plain, args: [comparator], result: plain } satisfies FormCall, typeResolverOf(ctx))).toMatchObject({ k: "form" })
    })
  })
})

// T-BLT-05's own pin (not a T-BLT-03 mutant): `reflectiveReads` takes the RECEIVER of `receiverOrArg0` rows. T-BUG-05's
// reflective-reads suite only asks that some TSL-E305 exists, which `args[0]` ("x") would not change: it too is a finding, but on the key literal.
describe("reflects: receiverOrArg0 reflects the receiver, located per call", () => {
  it("[mutant: receiverOrArg0 reads args[0]] `p.hasOwnProperty(\"x\")` and `p.propertyIsEnumerable(\"x\")` refuse TSL-E305 on the non-exact receiver", async () => {
    const { extractProgram } = await import("../src/extract.ts")
    const { program } = await extractProgram("packages/front/test/fixtures/reflective-reads/tsconfig.json", { repoRoot: repositoryRoot() })
    // The finding names the VALUE reflected (`l:p`), not the literal key argument.
    const at = (line: number) => program.diagnostics.filter((d) => d.span.file === "packages/front/test/fixtures/reflective-reads/input.ts" && d.span.line === line)
    for (const line of [11, 15]) {
      expect(at(line).map((d) => d.code)).toEqual(["TSL-E305"])
      expect(at(line)[0]?.message).toContain("l:p")
    }
  })
})

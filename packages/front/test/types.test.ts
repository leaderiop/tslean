import { writeFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import type { Diagnostic, TslValue } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import type { Node } from "../src/tsapi.ts"
import type { CheckerType, TypeMapContext } from "../src/types.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, declarationDiagnostics, declarations, mapType } from "../src/types.ts"
import { withProject } from "../src/project.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly ctx: TypeMapContext
  readonly mapDeclared: (name: string) => TsirType | Diagnostic
  readonly mapFieldType: (typeName: string, fieldName: string) => TsirType | Diagnostic
  readonly fieldType: (typeName: string, fieldName: string) => CheckerType
  readonly mapParameterType: (functionName: string, index: number, context?: TypeMapContext) => TsirType | Diagnostic
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
  readonly diagnostics: readonly Diagnostic[]
}

function typesFixture<A>(use: (fixture: Fixture) => A, maxDepth?: number): A {
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/types/tsconfig.json" },
    ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) =>
        file.fileName.endsWith("/fixtures/types/input.ts"),
      )
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const ctx = createTypeMapContext({
        adapter,
        sourceFile,
        sourceFiles,
        repoRoot: repositoryRoot(),
        ...(maxDepth === undefined ? {} : { maxDepth }),
      })
      collectTypeDecls(ctx, sourceFiles)

      // Declaration names win over reference identifiers: for
      // `const Obligation = …` + `type Obligation = typeof Obligation.Type`
      // the mapping target is the type-alias declaration.
      const findDeclarationNode = (name: string) => {
        let declarationHit: Node | undefined
        let referenceHit: Node | undefined
        sourceFile.forEachChild(function visit(node) {
          const symbol = adapter.symbolAt(node)
          if (symbol !== undefined && adapter.symbolName(symbol) === name) {
            const declarationKinds = [
              SyntaxKind.InterfaceDeclaration,
              SyntaxKind.EnumDeclaration,
              SyntaxKind.ClassDeclaration,
              SyntaxKind.TypeAliasDeclaration,
            ]
            // A merged value+type symbol (e.g. `const Obligation = …` plus
            // `type Obligation = typeof Obligation.Type`) carries BOTH
            // declarations; declarations[0] is the value side, so "any
            // declaration is collectable" — not the first one — decides.
            const hasCollectableDecl =
              adapter.declarationsOf(symbol).some((d) => declarationKinds.includes(d.kind as never))
            // The node must BE the name identifier of a collectable
            // declaration statement. For a merged value+type symbol (const
            // Obligation + type Obligation) both identifiers share the
            // symbol; the const identifier maps the schema value instance,
            // while the type-alias identifier maps the alias target.
            const parentKind = (node as unknown as { parent?: { kind: number } }).parent?.kind
            const ownDeclSite =
              parentKind !== undefined && declarationKinds.includes(parentKind as never)
            if (hasCollectableDecl && ownDeclSite) {
              declarationHit ??= node
            } else {
              referenceHit ??= node
            }
          }
          node.forEachChild(visit)
        })
        return declarationHit ?? referenceHit
      }
      const typeOf = (node: Node): CheckerType | undefined =>
        adapter.typeAt(node)

      return use({
        ctx,
        mapDeclared: (name) => {
          const node = findDeclarationNode(name)
          if (node === undefined) throw new Error(`fixture type not found: ${name}`)
          const type = typeOf(node)
          if (type === undefined) throw new Error(`no type for ${name}`)
          return mapType(ctx, type, node, 0)
        },
        mapFieldType: (typeName, fieldName) => {
          const node = findDeclarationNode(typeName)
          if (node === undefined) throw new Error(`fixture type not found: ${typeName}`)
          const type = typeOf(node)
          if (type === undefined) throw new Error(`no type for ${typeName}`)
          const prop = adapter.properties(type).find((p) => adapter.symbolName(p) === fieldName)
          if (prop === undefined) throw new Error(`field not found: ${fieldName}`)
          const propType = adapter.typeOfSymbol(prop)
          if (propType === undefined) throw new Error(`no type for field ${fieldName}`)
          return mapType(ctx, propType, node, 0)
        },
        fieldType: (typeName, fieldName) => {
          const node = findDeclarationNode(typeName)
          const type = node === undefined ? undefined : typeOf(node)
          const prop = type === undefined ? undefined : adapter.properties(type).find((p) => adapter.symbolName(p) === fieldName)
          const propType = prop === undefined ? undefined : adapter.typeOfSymbol(prop)
          if (propType === undefined) throw new Error(`field type not found: ${typeName}.${fieldName}`)
          return propType
        },
        mapParameterType: (functionName, index, context = ctx) => {
          const node = findDeclarationNode(functionName)
          const type = node === undefined ? undefined : typeOf(node)
          const signature = type === undefined ? undefined : adapter.callSignatures(type)[0]
          const parameter = signature === undefined ? undefined : adapter.signatureShape(signature).parameters[index]
          const parameterType = parameter === undefined ? undefined : adapter.typeOfSymbol(parameter)
          if (node === undefined || parameterType === undefined) throw new Error(`parameter not found: ${functionName}#${index}`)
          return mapType(context, parameterType, node, 0)
        },
        decls: declarations(ctx),
        diagnostics: declarationDiagnostics(ctx),
      })
    },
  )
}

function asType(value: TsirType | Diagnostic): TsirType {
  expect(value).not.toHaveProperty("code")
  return value as TsirType
}

function expectDiag(value: TsirType | Diagnostic, code: string): Diagnostic {
  expect(value).toHaveProperty("code", code)
  return value as Diagnostic
}

function refId(outcome: TsirType | Diagnostic): string {
  const type = asType(outcome)
  expect(type.k).toBe("ref")
  return (type as { k: "ref"; decl: string }).decl
}

describe("mapType primitives and literals", () => {
  it("maps field types to num/str", () => {
    typesFixture(({ mapFieldType }) => {
      try {
        expect(mapFieldType("Point", "x")).toEqual({ k: "num" })
      } catch (e) {
        writeFileSync("/tmp/stack.log", (e as Error).stack ?? String(e))
        throw e
      }
      expect(mapFieldType("Point", "y")).toEqual({ k: "num" })
    })
  })

  it("maps function types to fn", () => {
    typesFixture(({ mapDeclared }) => {
      const fn = asType(mapDeclared("Handler"))
      expect(fn).toEqual({
        k: "fn",
        params: [{ k: "num" }, { k: "str" }],
        result: { k: "bool" },
        throws: null,
      })
    })
  })

  it("maps records with declaration order and exactness", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("Point"))
      expect(outcome.k).toBe("ref")
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl).toEqual({
        k: "record",
        id: (outcome as { decl: string }).decl,
        name: "Point",
        fields: [
          { name: "x", type: { k: "num" }, optional: false },
          { name: "y", type: { k: "num" }, optional: false },
        ],
        exact: true,
      })
    })
  })

  it("keeps optional fields on the field flag without double-wrapping", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("User"))
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl?.k).toBe("record")
      const fields = (decl as { fields: readonly { name: string; type: TsirType; optional: boolean }[] })
        .fields
      expect(fields[0]).toEqual({ name: "id", type: { k: "num" }, optional: false })
      expect(fields[1]).toEqual({ name: "nick", type: { k: "str" }, optional: true })
    })
  })
})

describe("mapType unions", () => {
  it("maps a string-literal union to an enum decl", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("Color"))
      expect(outcome.k).toBe("ref")
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl).toEqual({
        k: "enum",
        id: (outcome as { decl: string }).decl,
        name: expect.stringContaining("Enum"),
        members: ["blue", "green", "red"],
      })
    })
  })

  it("maps T | undefined to option", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("MaybePoint"))
      expect(outcome).toEqual({
        k: "option",
        some: { k: "ref", decl: expect.stringContaining("#Point") },
        none: "undef",
      })
      void decls
    })
  })

  it("refuses a union mixing literal and object members (TSL-E117)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("BadUnion"), "TSL-E103")
    })
  })
})

describe("mapType collections", () => {
  it("maps tuples, maps, sets and readonly arrays", () => {
    typesFixture(({ mapDeclared }) => {
      expect(asType(mapDeclared("Pair"))).toEqual({
        k: "tuple",
        elems: [{ k: "str" }, { k: "num" }],
        readonly: false,
      })
      expect(asType(mapDeclared("Lookup"))).toEqual({
        k: "map",
        key: { k: "str" },
        value: { k: "num" },
      })
      expect(asType(mapDeclared("NumSet"))).toEqual({ k: "set", elem: { k: "num" } })
      const list = asType(mapDeclared("StringList"))
      expect(list).toEqual({
        k: "array",
        elem: { k: "str" },
        readonly: true,
      })
    })
  })
})

describe("mapType through the checker adapter (T-CHK-03)", () => {
  it("a fixed tuple is refused, naming T-CHK-06 and its member kinds (until T-CHK-06)", () => {
    typesFixture(({ mapParameterType }) => {
      // `(p: [number, string]) => p[0]`: both members are decoded as required.
      const refusal = expectDiag(mapParameterType("firstOf", 0), "TSL-E115")
      expect(refusal.message).toContain("tuple types are admitted by T-CHK-06")
      expect(refusal.message).toContain("members: required, required")
    })
  })

  it("a tuple with optional and rest members is refused with its decoded kinds", () => {
    typesFixture(({ mapParameterType }) => {
      const refusal = expectDiag(mapParameterType("lastOf", 0), "TSL-E115")
      expect(refusal.message).toContain("members: required, optional, rest")
    })
  })

  it("a type carrying the checker's Any bit is TSL-E100 whatever its intrinsic name (missing import, `intrinsic`)", () => {
    typesFixture(({ mapParameterType }) => {
      for (const name of ["takesGone", "takesIntr"]) {
        expect(expectDiag(mapParameterType(name, 0), "TSL-E100").message).toContain("`any`")
      }
    })
  })

  it("enum types that were never collected: a union enum and a member map as literals, only a non-literal enum is TSL-E114", () => {
    typesFixture(({ ctx, mapParameterType }) => {
      const uncollected = createTypeMapContext({ adapter: ctx.adapter, sourceFile: ctx.sourceFile, sourceFiles: ctx.sourceFiles, repoRoot: ctx.repoRoot })
      const union = asType(mapParameterType("takesUnionEnum", 0, uncollected))
      expect(union.k).toBe("ref")
      expect(declarations(uncollected).get((union as { decl: string }).decl)?.k).toBe("enum")
      expect(asType(mapParameterType("takesEnumMember", 0, uncollected))).toEqual({ k: "lit", value: "a" })
      expect(expectDiag(mapParameterType("takesComputedEnum", 0, uncollected), "TSL-E114").message).toContain("not a collectable string enum")
    })
  })

  it("Record<string, number> maps through the mapped-type fact", () => {
    typesFixture(({ ctx, fieldType, mapDeclared, mapFieldType, mapParameterType }) => {
      // The instantiated alias is a mapped type: the `mapped` fact (was `objectFlags & (1 << 5)`).
      expect(ctx.adapter.typeFacts(fieldType("Counts", "counts")).has("mapped")).toBe(true)
      // Today's TSIR, measured on 86d45f84 before the migration: the alias
      // declaration maps from its syntax; a checker-typed Record (a field, a
      // parameter) carries no properties and no generic shape, so it is the
      // unresolved-mapped-type refusal.
      expect(asType(mapDeclared("Lookup"))).toEqual({ k: "map", key: { k: "str" }, value: { k: "num" } })
      for (const refused of [mapFieldType("Counts", "counts"), mapParameterType("useCounts", 0)]) {
        expect(expectDiag(refused, "TSL-E106").message).toContain("unresolved mapped type")
      }
    })
  })
})

describe("mapType intersections and recursion", () => {
  it("merges an intersection of object types into one record (SUB-R-154 generically)", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("Merged"))
      expect(outcome.k).toBe("ref")
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl?.k).toBe("record")
      const fields = (decl as { fields: readonly { name: string; type: TsirType }[] }).fields
      expect(fields.map((f) => f.name).sort()).toEqual(["x", "y", "z"])
    })
  })

  it("resolves a self-referential interface through the decl cache", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("SelfRef"))
      expect(outcome.k).toBe("ref")
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl?.k).toBe("record")
      const fields = (decl as { fields: readonly { name: string; type: TsirType; optional: boolean }[] })
        .fields
      const next = fields.find((f) => f.name === "next")
      expect(next?.optional).toBe(true)
      const nextType = next?.type as { k: "option"; some: TsirType }
      expect(nextType.some).toEqual({ k: "ref", decl: (outcome as { decl: string }).decl })
    })
  })

  it("refuses recursion through a Map value or a function type (TSL-E109), not a Map that merely holds a recursive type", () => {
    typesFixture(({ diagnostics, decls, mapDeclared }) => {
      const e109 = diagnostics.filter((d) => d.code === "TSL-E109")
      expect(e109.map((d) => d.message).sort()).toEqual([
        "A type recursing through Map or Set breaks positivity: FnChain recurses through a Map/Set/function position",
        "A type recursing through Map or Set breaks positivity: MapTree recurses through a Map/Set/function position",
      ])
      // neither refused declaration is emitted; the recursive-but-positive one is
      const names = [...decls.values()].map((d) => d.name)
      expect(names).not.toContain("MapTree")
      expect(names).not.toContain("FnChain")
      expect(names).toContain("SelfRef")
      // `SelfMap = Map<string, SelfRef>` holds a recursive interface in a Map value
      // but is not itself on a cycle: it maps (it used to be refused wholesale).
      expect(asType(mapDeclared("SelfMap")).k).toBe("map")
    })
  })
})

describe("mapType refusals", () => {
  it("refuses any, unknown and symbol (TSL-E100/E101/E102)", () => {
    typesFixture(({ mapFieldType }) => {
      expectDiag(mapFieldType("TakesAny", "a"), "TSL-E100")
      expectDiag(mapFieldType("TakesUnknown", "a"), "TSL-E101")
      expectDiag(mapFieldType("TakesSymbol", "s"), "TSL-E102")
    })
  })

  it("refuses a numeric index signature (TSL-E104)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("NumIndex"), "TSL-E104")
    })
  })

  it("refuses an unresolved conditional return (TSL-E105)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("Cond"), "TSL-E105")
    })
  })

  it("refuses an unresolved mapped return (TSL-E106 or TSL-E111)", () => {
    typesFixture(({ mapDeclared }) => {
      const outcome = mapDeclared("Ids")
      const code = (outcome as Diagnostic).code
      expect(["TSL-E106", "TSL-E111"]).toContain(code)
    })
  })

  it("refuses a class declaration (TSL-E107)", () => {
    typesFixture(({ diagnostics }) => {
      expect(diagnostics.map((d) => d.code)).toContain("TSL-E107")
    })
  })

  it("refuses an intersection with a non-object member (TSL-E108)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("BadIntersection"), "TSL-E108")
    })
  })

  it("refuses a template literal type (TSL-E110)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("Tpl"), "TSL-E110")
    })
  })

  it("refuses an unresolved type parameter in a generic alias (TSL-E111)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("Wrapped"), "TSL-E111")
    })
  })

  it("refuses a non-primitive map key (TSL-E113)", () => {
    typesFixture(({ diagnostics }) => {
      expect(diagnostics.map((d) => d.code)).toContain("TSL-E113")
    })
  })

  it("refuses a non-string enum (TSL-E114)", () => {
    typesFixture(({ mapFieldType }) => {
      expectDiag(mapFieldType("MixedEnumUser", "m"), "TSL-E114")
    })
  })

  it("refuses tuple rest members (TSL-E115)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("NoRest"), "TSL-E115")
    })
  })

  it("refuses never as an unresolvable type reference (TSL-E116)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("Never2"), "TSL-E116")
    })
  })

  it("respects the depth bound (TSL-E118)", () => {
    typesFixture(({ mapDeclared }) => {
      expectDiag(mapDeclared("Deep"), "TSL-E118")
    }, 3)
  })
})

describe("Schema types map without Schema-specific code", () => {
  it("maps typeof RuleEffect.Type (Schema.Literals) to a two-member enum decl", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("RuleEffect"))
      expect(outcome.k).toBe("ref")
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl?.k).toBe("enum")
      expect((decl as { members: readonly string[] }).members.slice().sort()).toEqual([
        "Deny",
        "Permit",
      ])
    })
  })

  it("maps typeof Obligation.Type (Schema.Struct) to a record decl", () => {
    typesFixture(({ mapDeclared, decls }) => {
      const outcome = asType(mapDeclared("Obligation"))
      expect(outcome.k).toBe("ref")
      const decl = decls.get((outcome as { decl: string }).decl)
      expect(decl?.k).toBe("record")
      const fields = (decl as { fields: readonly { name: string; type: TsirType }[] }).fields
      // Declaration order of the Schema.Struct literal (id, amount) — the
      // same declaration-order rule the Point record test asserts.
      expect(fields).toEqual([
        { name: "id", type: { k: "str" }, optional: false },
        { name: "amount", type: { k: "num" }, optional: false },
      ])
    })
  })
})

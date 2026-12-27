import { writeFileSync } from "node:fs"
import { afterAll, describe, expect, it } from "vitest"

import type { Diagnostic, TslValue } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import type { Node } from "../src/tsapi.ts"
import type { CheckerType, TypeMapContext } from "../src/types.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, declarationDiagnostics, declarations, mapType } from "../src/types.ts"
import { withProject } from "../src/project.ts"
import { closeKeptChecker, onKeptCheckerSync } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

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
  return onKeptCheckerSync(() => withProject(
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
  ))
}

function asType(value: TsirType | Diagnostic): TsirType {
  expect(value).not.toHaveProperty("code")
  return value as TsirType
}

function expectDiag(value: TsirType | Diagnostic, code: string): Diagnostic {
  expect(value).toHaveProperty("code", code)
  return value as Diagnostic
}

/** Every `ref` reachable from `outcome` (through the declarations it names) whose declaration is absent. */
function danglingRefs(ctx: TypeMapContext, outcome: TsirType | Diagnostic): string[] {
  const table = declarations(ctx)
  const dangling: string[] = []
  const seen = new Set<string>()
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item)
      return
    }
    if (value === null || typeof value !== "object") return
    const record = value as Record<string, unknown>
    if (record["k"] === "ref" && typeof record["decl"] === "string") {
      const id = record["decl"]
      if (seen.has(id)) return
      seen.add(id)
      const decl = table.get(id)
      if (decl === undefined) dangling.push(id)
      else walk(decl)
      return
    }
    for (const [key, item] of Object.entries(record)) if (key !== "span") walk(item)
  }
  walk(outcome)
  return dangling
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
      // `Record<string, number>` is a string-keyed plain object: the map carries the plain marker (T-P2-158).
      expect(asType(mapDeclared("Lookup"))).toEqual({
        k: "map",
        key: { k: "str" },
        value: { k: "num" },
        plain: true,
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
  it("a tuple with optional and rest members is refused naming the first offending kind (T-CHK-06)", () => {
    typesFixture(({ mapParameterType }) => {
      const refusal = expectDiag(mapParameterType("lastOf", 0), "TSL-E115")
      expect(refusal.message).toContain("tuple with an optional member (member index 1)")
    })
  })

  it("a fixed tuple parameter maps to tuple through the checker path; a rest alias stays refused (T-P0-53)", () => {
    typesFixture(({ mapParameterType, mapDeclared }) => {
      // `firstOf(p: [number, string])`: every member is ElementFlags.Required (1), so it is admitted.
      expect(asType(mapParameterType("firstOf", 0))).toEqual({
        k: "tuple",
        elems: [{ k: "num" }, { k: "str" }],
        readonly: false,
      })
      // `NoRest = [string, ...number[]]` (the alias path) keeps refusing.
      expectDiag(mapDeclared("NoRest"), "TSL-E115")
    })
  })

  it("a type carrying the checker's Any bit is TSL-E100 whatever its intrinsic name (missing import, `intrinsic`)", () => {
    typesFixture(({ mapParameterType }) => {
      for (const name of ["takesGone", "takesIntr"]) {
        // ADR-EL-006 clause (d), T-P6-04: the message names the error type as the origin, not a written `any`.
        expect(expectDiag(mapParameterType(name, 0), "TSL-E100").message).toBe("A value typed `any` cannot be verified: the checker's error type")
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
      // The alias declaration maps from its syntax; a checker-typed Record (a
      // field, a parameter) carries no properties and no generic shape but
      // one string index signature, and maps through it to the same `map`
      // (T-P2-25; it was the unresolved-mapped-type refusal TSL-E106 before).
      // All three are the same plain object map (T-P2-158).
      const lookup = { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }
      expect(asType(mapDeclared("Lookup"))).toEqual(lookup)
      expect(asType(mapFieldType("Counts", "counts"))).toEqual(lookup)
      expect(asType(mapParameterType("useCounts", 0))).toEqual(lookup)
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
  it("refuses any and symbol (TSL-E100/E102); an interface field typed unknown is the carrier (T-P0-46, was TSL-E101)", () => {
    typesFixture(({ mapDeclared, mapFieldType }) => {
      expect(expectDiag(mapDeclared("TakesAny"), "TSL-E100").message).toBe("interface TakesAny is refused, field a: A value typed `any` cannot be verified: explicit `any`")
      expect(mapFieldType("TakesUnknown", "a")).toEqual(UNKNOWN_TYPE)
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

  it("maps a template literal type to `str` instead of refusing it TSL-E110 (T-P0-74)", () => {
    typesFixture(({ mapDeclared }) => {
      expect(mapDeclared("Tpl")).toEqual({ k: "str" })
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

  // T-CHK-26 (C09.26): a refused non-string enum declared in the project refuses by kind at every
  // reference site (record field, function parameter, union member) and never maps to a `ref` whose
  // declaration is absent. The string enum and the single-member numeric enum are the controls.
  const refusedEnums = ["Many", "Hetero", "Konst"] as const
  const fieldOfEnum = { Many: "many", Hetero: "hetero", Konst: "konst" } as const

  it("a refused multi-member, heterogeneous or const enum is TSL-E114 as a record field", () => {
    typesFixture(({ ctx, mapFieldType }) => {
      for (const name of refusedEnums) {
        const mapped = mapFieldType("ManyUser", fieldOfEnum[name])
        expect(danglingRefs(ctx, mapped), name).toEqual([])
        expect(expectDiag(mapped, "TSL-E114").message, name).toContain(`enum ${name}`)
      }
    })
  })

  it("a refused multi-member, heterogeneous or const enum is TSL-E114 as a function parameter", () => {
    typesFixture(({ ctx, mapParameterType }) => {
      for (const name of refusedEnums) {
        const mapped = mapParameterType(`takes${name}`, 0)
        expect(danglingRefs(ctx, mapped), name).toEqual([])
        expect(expectDiag(mapped, "TSL-E114").message, name).toContain(`enum ${name}`)
      }
    })
  })

  it("a refused multi-member, heterogeneous or const enum is TSL-E114 as a union member", () => {
    typesFixture(({ ctx, mapParameterType }) => {
      // `Many | undefined`, `Hetero | string`, `Konst | null`: the checker flattens the enum into its
      // member literals, each of which refuses with the enum (was TSL-E103, "not discriminated").
      for (const name of refusedEnums) {
        const mapped = mapParameterType(`takes${name}Union`, 0)
        expect(danglingRefs(ctx, mapped), name).toEqual([])
        expect(expectDiag(mapped, "TSL-E114").message, name).toContain(`enum member ${name}.`)
      }
    })
  })

  it("the refused enums are refused once at collection, and they and their holders leave the declarations", () => {
    typesFixture(({ ctx, diagnostics }) => {
      for (const name of refusedEnums) {
        const own = diagnostics.filter((d) => d.code === "TSL-E114" && !d.message.includes(" is refused") && d.message.endsWith(`enum ${name}`))
        expect(own, name).toHaveLength(1)
        expect([...declarations(ctx).keys()].some((id) => id.endsWith(`#${name}`)), name).toBe(false)
      }
      expect([...declarations(ctx).keys()].some((id) => id.endsWith("#ManyUser"))).toBe(false)
      expect(diagnostics.map((d) => `${d.code} ${d.message}`)).toContainEqual(expect.stringMatching(/^TSL-E114 interface ManyUser is refused, field many: .*enum Many$/))
    })
  })

  it("controls: a string enum stays a ref to its enum declaration, a single-member numeric enum still refuses", () => {
    typesFixture(({ ctx, mapFieldType, mapParameterType }) => {
      for (const mapped of [mapFieldType("ManyUser", "text"), mapParameterType("takesText", 0)]) {
        expect(danglingRefs(ctx, mapped)).toEqual([])
        expect(declarations(ctx).get(refId(mapped))).toMatchObject({ k: "enum", name: "Color2", members: ["red", "green"] })
      }
      const textOption = asType(mapParameterType("takesTextUnion", 0))
      expect(textOption).toMatchObject({ k: "option", none: "undef", some: { k: "ref" } })
      expect(danglingRefs(ctx, textOption)).toEqual([])
      // An interface named like a refused enum's member (`Konst.Y`) is no member literal: its union still maps.
      const yOrZ = asType(mapParameterType("takesYOrZ", 0))
      expect(declarations(ctx).get(refId(yOrZ))?.k).toBe("union")
      expect(danglingRefs(ctx, yOrZ)).toEqual([])
      for (const mapped of [mapFieldType("ManyUser", "single"), mapParameterType("takesSingle", 0), mapParameterType("takesSingleUnion", 0)]) {
        expect(danglingRefs(ctx, mapped)).toEqual([])
        expectDiag(mapped, "TSL-E114")
      }
    })
  })

  // T-CHK-26 review findings 1 and 2: name collisions around a refused enum (fixtures/types/enum-collision).
  const collisionFixture = <A>(use: (ctx: TypeMapContext, mapParameter: (fn: string) => TsirType | Diagnostic) => A): A =>
    withProject(
      { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/types/enum-collision/tsconfig.json" },
      ({ adapter, sourceFiles }) => {
        const enumsFile = sourceFiles.find((file) => file.fileName.endsWith("/enum-collision/enums.ts"))
        if (enumsFile === undefined) throw new Error("fixture enums.ts not found")
        const ctx = createTypeMapContext({ adapter, sourceFile: enumsFile, sourceFiles, repoRoot: repositoryRoot() })
        collectTypeDecls(ctx, sourceFiles)
        const mapParameter = (fn: string): TsirType | Diagnostic => {
          const statement = (enumsFile.statements ?? []).find((node) => {
            if (node.kind !== SyntaxKind.FunctionDeclaration) return false
            const name = (node as unknown as { name?: Node }).name
            const symbol = name === undefined ? undefined : adapter.symbolAt(name)
            return symbol !== undefined && adapter.symbolName(symbol) === fn
          })
          const name = statement === undefined ? undefined : (statement as unknown as { name?: Node }).name
          const type = name === undefined ? undefined : adapter.typeAt(name)
          const signature = type === undefined ? undefined : adapter.callSignatures(type)[0]
          const parameter = signature === undefined ? undefined : adapter.signatureShape(signature).parameters[0]
          const parameterType = parameter === undefined ? undefined : adapter.typeOfSymbol(parameter)
          if (statement === undefined || parameterType === undefined) throw new Error(`parameter not found: ${fn}#0`)
          return mapType(ctx, parameterType, statement, 0)
        }
        return use(ctx, mapParameter)
      },
    )

  it("controls: a string enum sharing member names with a refused enum still maps in a union and in a record", () => {
    collisionFixture((ctx, mapParameter) => {
      const table = declarations(ctx)
      const strId = [...table.keys()].find((id) => id.endsWith("enums.ts#StrAB"))
      expect(strId).toBeDefined()
      expect(table.get(strId!)).toMatchObject({ k: "enum", members: ["a", "b"] })
      // `StrAB | undefined` flattens to `StrAB.A | StrAB.B | undefined`; `NumAB.A` is refused, `StrAB.A` is not:
      // the union maps as on main, an option over the literal-union enum of the members.
      const option = asType(mapParameter("takesStrOption"))
      expect(option).toMatchObject({ k: "option", none: "undef", some: { k: "ref" } })
      expect(danglingRefs(ctx, option)).toEqual([])
      // The record holding `StrAB | null` stays registered.
      const holder = [...table.values()].find((decl) => decl.id.endsWith("enums.ts#StrHolder"))
      expect(holder).toMatchObject({ k: "record", fields: [{ name: "t", type: { k: "option", none: "null", some: { k: "ref" } } }] })
      expect(declarationDiagnostics(ctx).map((d) => d.message).filter((m) => m.includes("StrHolder"))).toEqual([])
      expect(danglingRefs(ctx, { k: "ref", decl: holder!.id })).toEqual([])
      // The refused enum's own union still refuses by its qualified member.
      expect(expectDiag(mapParameter("takesNumOption"), "TSL-E114").message).toContain("enum member NumAB.")
    })
  })

  it("refusing an enum keeps the ids entry of a same-named interface declared later in another file", () => {
    collisionFixture((ctx) => {
      const table = declarations(ctx)
      expect([...table.keys()].some((id) => id.endsWith("enums.ts#Shared"))).toBe(false)
      const sharedId = [...table.keys()].find((id) => id.endsWith("records.ts#Shared"))
      expect(sharedId).toBeDefined()
      const holder = [...table.values()].find((decl) => decl.id.endsWith("records.ts#SharedHolder"))
      expect(holder).toMatchObject({ k: "record", fields: [{ name: "s", type: { k: "ref", decl: sharedId } }] })
      expect(danglingRefs(ctx, { k: "ref", decl: holder!.id })).toEqual([])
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

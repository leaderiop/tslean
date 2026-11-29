import { describe, expect, it } from "vitest"

import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../src/tsapi.ts"
import type { CheckerAdapter, Node, SourceFile } from "../src/tsapi.ts"
import {
  checkpointTypeMap,
  collectTypeDecls,
  createTypeMapContext,
  declarationDiagnostics,
  declarations,
  mapType,
  mapTypeDetached,
  registerDeclaration,
  rollbackTypeMap,
  withDetachedMapper,
  type CheckerType,
  type TypeMapContext,
} from "../src/types.ts"
import { withProject } from "../src/project.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly adapter: CheckerAdapter
  readonly sourceFile: SourceFile
  /** A new context over the fixture; `collected` runs `collectTypeDecls` first. */
  readonly context: (collected: boolean) => TypeMapContext
  /** The checker type and name node of the top-level declaration `name`. */
  readonly declared: (name: string) => { readonly type: CheckerType; readonly at: Node }
  /** The checker type of the field `field` of the interface `owner`. */
  readonly fieldOf: (owner: string, field: string) => { readonly type: CheckerType; readonly at: Node }
  /** The type and node of the parameter `name` of an arrow function. */
  readonly parameter: (name: string) => { readonly type: CheckerType; readonly at: Node }
}

function fixture<A>(use: (fixture: Fixture) => A): A {
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/types-detached/tsconfig.json" },
    ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file: SourceFile) => file.fileName.endsWith("/fixtures/types-detached/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const find = (match: (node: Node) => boolean): Node => {
        let hit: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (hit !== undefined) return
          if (match(node)) {
            hit = node
            return
          }
          node.forEachChild(visit)
        })
        if (hit === undefined) throw new Error("fixture node not found")
        return hit
      }
      const nameOf = (node: Node): Node | undefined => (node as unknown as { name?: Node }).name
      const typed = (at: Node): { readonly type: CheckerType; readonly at: Node } => {
        const type = adapter.typeAt(at)
        if (type === undefined) throw new Error("no type at the fixture node")
        return { type, at }
      }
      const declared = (name: string) => {
        const statement = find((node) => {
          const id = nameOf(node)
          return id !== undefined && adapter.nodeText(id) === name && node.kind !== SyntaxKind.Parameter
        })
        return typed(nameOf(statement) as Node)
      }
      return use({
        adapter,
        sourceFile,
        context: (collected) => {
          const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
          if (collected) collectTypeDecls(ctx, [sourceFile])
          return ctx
        },
        declared,
        fieldOf: (owner, field) => {
          const { type, at } = declared(owner)
          const prop = adapter.properties(type).find((p) => adapter.symbolName(p) === field)
          if (prop === undefined) throw new Error(`field not found: ${field}`)
          const propType = adapter.typeOfSymbol(prop)
          if (propType === undefined) throw new Error(`no type for field ${field}`)
          return { type: propType, at }
        },
        parameter: (name) => {
          const parameter = find((node) => node.kind === SyntaxKind.Parameter && adapter.nodeText(nameOf(node) as Node) === name)
          return typed(nameOf(parameter) as Node)
        },
      })
    },
  )
}

/** The mapper's observable state, canonically serialised. */
function state(ctx: TypeMapContext): string {
  return JSON.stringify({
    declarations: [...declarations(ctx)].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    diagnostics: declarationDiagnostics(ctx).map((d) => `${d.code}@${d.span.start}: ${d.message}`),
  })
}

const isDiagnostic = (value: TsirType | Diagnostic | undefined): value is Diagnostic => value !== undefined && "code" in value

describe("detached type mapping (T-CHK-02, D-09 Option 1)", () => {
  it("(a) collects the fixture's declarations and refusals", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const ids = [...declarations(ctx).keys()]
      expect(ids.some((id) => id.endsWith("#Plain"))).toBe(true)
      expect(ids.some((id) => id.endsWith("#UsesMode"))).toBe(false) // refused with the enum it holds
      expect(declarationDiagnostics(ctx).map((d) => d.code)).toContain("TSL-E114")
    })
  })

  it("(b) an inline object type no declaration names is mapped and nothing is left behind", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const before = state(ctx)
      const { type, at } = f.parameter("row")
      const mapped = mapTypeDetached(ctx, type, at)
      expect(mapped).toBeDefined()
      expect(mapped?.k).toBe("ref")
      expect(state(ctx)).toBe(before)

      // The control: an ordinary mapping of the same type DOES register its synthesized record.
      const plain = f.context(true)
      expect(mapType(plain, type, at, 0)).toEqual(mapped)
      expect(state(plain)).not.toBe(before)
    })
  })

  it("(c) a field of a refused enum: the detached mapping is a refusal and the refusal survives it", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const before = state(ctx)
      const { type, at } = f.fieldOf("UsesMode", "mode")
      expect(mapTypeDetached(ctx, type, at)).toBeUndefined()
      expect(state(ctx)).toBe(before)
      // An ordinary mapping afterwards answers exactly as in a fresh collected context.
      const fresh = f.context(true)
      const afterwards = mapType(ctx, type, at, 0)
      expect(isDiagnostic(afterwards) && afterwards.code).toBe("TSL-E114")
      expect(afterwards).toEqual(mapType(fresh, type, at, 0))
    })
  })

  it("(c) a rollback forgets what a collection recorded: refused enums, declared ids and named aliases", () => {
    fixture((f) => {
      const ctx = f.context(false)
      const empty = state(ctx)
      const uncollectedCtx = f.context(false)
      const probes = {
        refusedEnum: f.fieldOf("UsesMode", "mode"),
        declaredId: f.declared("Plain"),
        namedAlias: f.fieldOf("UsesShape", "shape"),
      }
      const uncollected = Object.fromEntries(
        Object.entries(probes).map(([name, { type, at }]) => [name, mapType(uncollectedCtx, type, at, 0)]),
      )
      const checkpoint = checkpointTypeMap(ctx)
      collectTypeDecls(ctx, [f.sourceFile])
      expect(state(ctx)).not.toBe(empty)
      // Collected: a field of the refused enum re-refuses with TSL-E114; `Plain` is a ref to its declaration;
      // the alias union is registered under the alias name.
      expect(mapType(ctx, probes.refusedEnum.type, probes.refusedEnum.at, 0)).toHaveProperty("code", "TSL-E114")
      const collectedPlain = mapType(ctx, probes.declaredId.type, probes.declaredId.at, 0)
      expect(collectedPlain).toEqual({ k: "ref", decl: expect.stringMatching(/#Plain$/) })
      expect(uncollected.declaredId).not.toEqual(collectedPlain)
      const collectedShape = mapType(ctx, probes.namedAlias.type, probes.namedAlias.at, 0)
      expect(collectedShape).toEqual({ k: "ref", decl: expect.stringMatching(/#Shape$/) })
      expect(uncollected.namedAlias).not.toEqual(collectedShape)
      rollbackTypeMap(ctx, checkpoint)
      expect(state(ctx)).toBe(empty)
      // Rolled back, each cache is empty again, so every probe maps exactly as in a context that never collected:
      // `refusedEnums` (the enum field no longer re-refuses), `ids` (`Plain` is no longer a ref by name) and
      // `namedAliases` (the alias union is no longer mapped under its alias name).
      for (const [name, { type, at }] of Object.entries(probes)) {
        expect(mapType(ctx, type, at, 0), name).toEqual(uncollected[name])
      }
    })
  })

  it("(d) a recursive generic type: the refusal leaves no expansion in flight", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const before = state(ctx)
      const { type, at } = f.declared("chain")
      expect(mapTypeDetached(ctx, type, at)).toBeUndefined()
      expect(state(ctx)).toBe(before)
      const afterwards = mapType(ctx, type, at, 0)
      expect(afterwards).toEqual(mapType(f.context(true), type, at, 0))
      expect(isDiagnostic(afterwards) && afterwards.code).toBe("TSL-E118")
    })
  })

  it("(e) a failed union pre-registration is rolled back by the mapper's own checkpoint", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const before = state(ctx)
      const { type, at } = f.declared("broken")
      const first = mapType(ctx, type, at, 0)
      expect(isDiagnostic(first)).toBe(true)
      // The nested record the first member registered in flight, and the union's id, are gone.
      expect(state(ctx)).toBe(before)
      expect(mapType(ctx, type, at, 0)).toEqual(first)
      expect(state(ctx)).toBe(before)
    })
  })

  it("(d) a throw inside a mapping still unwinds the expansions it opened", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const { type, at } = f.parameter("h")
      const throwing = new Map<number, TsirType>()
      throwing.get = () => {
        throw new Error("binding lookup failed")
      }
      ctx.typeBindings = throwing
      expect(() => mapType(ctx, type, at, 0)).toThrow("binding lookup failed")
      // Were the open expansions left behind, the same type would now refuse as recursive (TSL-E118).
      const bound = new Map<number, TsirType>()
      bound.get = () => ({ k: "num" })
      ctx.typeBindings = bound
      expect(isDiagnostic(mapType(ctx, type, at, 0) as Diagnostic)).toBe(false)
    })
  })

  it("(d) a rollback taken mid-expansion restores the set of expansions in flight", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const { type, at } = f.parameter("c")
      const checkpoint = checkpointTypeMap(ctx)
      let lookups = 0
      const hooked = new Map<number, TsirType>()
      hooked.get = () => {
        lookups += 1
        // The first lookup happens inside the open expansion of `Chain<T>`; rolling back to the checkpoint taken
        // before the mapping forgets that expansion, exactly as it forgets every other cache entry.
        if (lookups === 1) rollbackTypeMap(ctx, checkpoint)
        return { k: "num" }
      }
      ctx.typeBindings = hooked
      const mapped = mapType(ctx, type, at, 0)
      expect(isDiagnostic(mapped as Diagnostic)).toBe(true)
      expect((mapped as Diagnostic).code).toBe("TSL-E118")
      // Forgotten: `rest` expands `Chain<T>` a second time (a second lookup of `T`) before its re-entry is caught.
      // Were the in-flight set not restored, `rest` would refuse at once and `T` would be looked up only once.
      expect(lookups).toBe(2)
    })
  })

  it("rollback after any sequence of mapper calls restores the declarations, the diagnostics and the live map", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const live = declarations(ctx)
      const before = state(ctx)
      const checkpoint = checkpointTypeMap(ctx)
      for (const name of ["row"]) {
        const { type, at } = f.parameter(name)
        mapType(ctx, type, at, 0)
      }
      const { type, at } = f.declared("chain")
      mapType(ctx, type, at, 0)
      registerDeclaration(ctx, { k: "enum", id: "t:x#Late", name: "Late", members: ["a"] })
      expect(state(ctx)).not.toBe(before)
      rollbackTypeMap(ctx, checkpoint)
      expect(state(ctx)).toBe(before)
      expect(declarations(ctx)).toBe(live)
    })
  })

  it("a scratch session keeps its declarations visible until it ends, then rolls everything back", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const before = state(ctx)
      const { type, at } = f.parameter("row")
      const inside = withDetachedMapper(ctx, (mapper) => {
        const mapped = mapper.map(type, at)
        return { mapped, grew: state(ctx) !== before, again: mapper.map(type, at) }
      })
      expect(inside.mapped).toBeDefined()
      expect(inside.grew).toBe(true)
      expect(inside.again).toEqual(inside.mapped)
      expect(state(ctx)).toBe(before)
      let leaked: ReturnType<typeof withDetachedMapper<unknown>> | undefined
      let session: { map: (t: CheckerType, a: Node) => unknown } | undefined
      withDetachedMapper(ctx, (mapper) => {
        session = mapper
        return leaked
      })
      expect(() => session?.map(type, at)).toThrow(/after its session ended/)
    })
  })

  it("a throw inside a session still rolls back", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const before = state(ctx)
      const { type, at } = f.parameter("row")
      expect(() =>
        withDetachedMapper(ctx, (mapper) => {
          mapper.map(type, at)
          throw new Error("boom")
        }),
      ).toThrow("boom")
      expect(state(ctx)).toBe(before)
    })
  })

  it("only createTypeMapContext makes a context, and a checkpoint belongs to its own", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const foreign = { ...ctx } as TypeMapContext
      expect(() => declarations(foreign)).toThrow("TypeMapContext not created by createTypeMapContext")
      expect(() => rollbackTypeMap(f.context(true), checkpointTypeMap(ctx))).toThrow(/belongs to another/)
    })
  })
})

// T-CHK-26 (C09.26): over the project's refused non-string enums (`packages/front/test/fixtures/types`), a
// detached mapping of a reference to one is a refusal, never a `ref` to the absent declaration, and leaves
// the context answering exactly as a fresh collected one.
function refusedEnumFixture<A>(
  use: (f: {
    readonly context: () => TypeMapContext
    readonly parameter: (fn: string) => { readonly type: CheckerType; readonly at: Node }
  }) => A,
): A {
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/types/tsconfig.json" },
    ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file: SourceFile) => file.fileName.endsWith("/fixtures/types/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const parameter = (fn: string) => {
        let hit: Node | undefined
        sourceFile.forEachChild((node: Node) => {
          const name = (node as unknown as { name?: Node }).name
          if (hit === undefined && node.kind === SyntaxKind.FunctionDeclaration && name !== undefined && adapter.nodeText(name) === fn) {
            hit = (node as unknown as { parameters: readonly Node[] }).parameters[0]
          }
        })
        const at = hit === undefined ? undefined : (hit as unknown as { name?: Node }).name
        const type = at === undefined ? undefined : adapter.typeAt(at)
        if (at === undefined || type === undefined) throw new Error(`parameter of ${fn} not found`)
        return { type, at }
      }
      return use({
        context: () => {
          const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
          collectTypeDecls(ctx, sourceFiles)
          return ctx
        },
        parameter,
      })
    },
  )
}

describe("detached type mapping over refused enums (T-CHK-26)", () => {
  const refused = ["takesMany", "takesHetero", "takesKonst", "takesManyUnion", "takesHeteroUnion", "takesKonstUnion", "takesSingle", "takesSingleUnion"]

  it("a reference to a refused multi-member, heterogeneous or const enum is no usable detached mapping", () => {
    refusedEnumFixture((f) => {
      const ctx = f.context()
      const before = state(ctx)
      for (const fn of refused) {
        const { type, at } = f.parameter(fn)
        expect(mapTypeDetached(ctx, type, at), fn).toBeUndefined()
        expect(state(ctx), fn).toBe(before)
        // Afterwards an ordinary mapping answers exactly as in a fresh collected context: TSL-E114.
        const afterwards = mapType(ctx, type, at, 0)
        expect(isDiagnostic(afterwards) && afterwards.code, fn).toBe("TSL-E114")
        expect(afterwards, fn).toEqual(mapType(f.context(), type, at, 0))
      }
    })
  })

  it("control: a string enum maps detached to a ref its declarations hold, as in a fresh context", () => {
    refusedEnumFixture((f) => {
      const ctx = f.context()
      const before = state(ctx)
      const { type, at } = f.parameter("takesText")
      const mapped = mapTypeDetached(ctx, type, at)
      expect(mapped).toMatchObject({ k: "ref", decl: expect.stringMatching(/#Color2$/) })
      expect(declarations(ctx).has((mapped as { decl: string }).decl)).toBe(true)
      expect(state(ctx)).toBe(before)
      expect(mapped).toEqual(mapType(f.context(), type, at, 0))
    })
  })
})

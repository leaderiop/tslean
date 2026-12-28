import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { holdsUnknown } from "../src/unknown-holders.ts"
import type { Node, SourceFile } from "../src/tsapi.ts"
import {
  checkpointTypeMap,
  collectTypeDecls,
  createTypeMapContext,
  declarationDiagnostics,
  declarations,
  mapType,
  registerDeclaration,
  rollbackTypeMap,
  unionsWithVariant,
  type TypeMapContext,
} from "../src/types.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-CHK-45 (C09.48): the type mapper's checkpoint is a position in an undo journal, not a copy of every cache. These
 * tests pin that it restores exactly what the copy restored, including the iteration order of the declarations (which
 * reaches the program), across nested and interleaved checkpoints, and that the indexes the mapper keeps over its tables
 * (union tag fields by variant record, named records by shape) follow every rollback. The rollback semantics pinned in
 * `types-detached.test.ts` (T-CHK-02) stay as they are. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const SOURCE = `export interface Plain { readonly n: number }
export interface MapTree { readonly kids: ReadonlyMap<string, MapTree> }
export interface After { readonly x: number }
export declare const anon: { readonly n: number }
`

interface Fixture {
  readonly context: (collected: boolean) => TypeMapContext
  readonly sourceFile: SourceFile
  /** The checker type and node of the declared constant `name`. */
  readonly declared: (name: string) => { readonly type: NonNullable<ReturnType<TypeMapContext["adapter"]["typeAt"]>>; readonly at: Node }
}

function fixture<A>(use: (f: Fixture) => A, source: string = SOURCE): A {
  const dir = mkdtempSync(join(tmpdir(), "tslean-type-map-checkpoint-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, files: ["input.ts"] }))
  writeFileSync(join(dir, "input.ts"), source)
  return withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ adapter, sourceFiles }) => {
    const sourceFile = sourceFiles.find((file: SourceFile) => file.fileName.endsWith("/input.ts"))
    if (sourceFile === undefined) throw new Error("fixture input.ts not found")
    return use({
      sourceFile,
      context: (collected) => {
        const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: dir })
        if (collected) collectTypeDecls(ctx, [sourceFile])
        return ctx
      },
      declared: (name) => {
        let hit: Node | undefined
        sourceFile.forEachChild(function visit(node: Node) {
          if (hit !== undefined) return
          const id = (node as unknown as { name?: Node }).name
          if (id !== undefined && adapter.nodeText(id) === name) hit = id
          else node.forEachChild(visit)
        })
        if (hit === undefined) throw new Error(`fixture declaration ${name} not found`)
        const type = adapter.typeAt(hit)
        if (type === undefined) throw new Error(`no type at ${name}`)
        return { type, at: hit }
      },
    })
  })
}

/** The declarations in iteration order, and the declaration diagnostics: what the copy restored. */
const snapshot = (ctx: TypeMapContext): string =>
  JSON.stringify({ declarations: [...declarations(ctx)], diagnostics: declarationDiagnostics(ctx).map((d) => `${d.code}: ${d.message}`) })

const enumDecl = (name: string, members: readonly string[] = ["a"]): TsirTypeDecl => ({ k: "enum", id: `t:x#${name}`, name, members: [...members] })

describe("the type mapper's checkpoint is a journal position (T-CHK-45)", () => {
  it("nested and interleaved checkpoints restore exactly the state (and order) each one saw", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const live = declarations(ctx)
      const plainId = [...live.keys()].find((id) => id.endsWith("#Plain"))! as TypeId
      const atA = snapshot(ctx)
      const a = checkpointTypeMap(ctx)
      registerDeclaration(ctx, enumDecl("X1"))
      // Overwriting a declaration that predates the checkpoint keeps its place in the table.
      registerDeclaration(ctx, { k: "enum", id: plainId, name: "Plain", members: ["overwritten"] })
      registerDeclaration(ctx, enumDecl("X2"))
      const atB = snapshot(ctx)
      const b = checkpointTypeMap(ctx)
      registerDeclaration(ctx, enumDecl("X3"))
      registerDeclaration(ctx, enumDecl("X1", ["changed"]))
      const atC = snapshot(ctx)
      const c = checkpointTypeMap(ctx)
      registerDeclaration(ctx, enumDecl("X4"))
      expect(snapshot(ctx)).not.toBe(atC)

      rollbackTypeMap(ctx, c)
      expect(snapshot(ctx)).toBe(atC)
      // A checkpoint can be rolled back to again after more writes.
      registerDeclaration(ctx, enumDecl("X5"))
      rollbackTypeMap(ctx, c)
      expect(snapshot(ctx)).toBe(atC)

      // A rollback past a later checkpoint: the earlier one's state, and the later one is gone.
      registerDeclaration(ctx, enumDecl("X6"))
      rollbackTypeMap(ctx, b)
      expect(snapshot(ctx)).toBe(atB)
      expect(() => rollbackTypeMap(ctx, c)).toThrow(/undone by a rollback to an earlier checkpoint/)
      expect(snapshot(ctx)).toBe(atB)

      // Two checkpoints with no write between them stand for the same state.
      const d1 = checkpointTypeMap(ctx)
      const d2 = checkpointTypeMap(ctx)
      registerDeclaration(ctx, enumDecl("X7"))
      rollbackTypeMap(ctx, d1)
      registerDeclaration(ctx, enumDecl("X8"))
      rollbackTypeMap(ctx, d2)
      expect(snapshot(ctx)).toBe(atB)

      const e = checkpointTypeMap(ctx)
      rollbackTypeMap(ctx, a)
      expect(snapshot(ctx)).toBe(atA)
      expect(declarations(ctx).get(plainId)?.k).toBe("record")
      expect(() => rollbackTypeMap(ctx, e)).toThrow(/undone/)
      // Rolling back to the same checkpoint twice is the same state, and the live table is the one handed out.
      rollbackTypeMap(ctx, a)
      expect(snapshot(ctx)).toBe(atA)
      expect(declarations(ctx)).toBe(live)
    })
  })

  it("a declaration the collection deletes (a positivity refusal) comes back at its own place in the table", () => {
    fixture((f) => {
      const ctx = f.context(false)
      const plainId = [...declarations(f.context(true)).keys()].find((id) => id.endsWith("#Plain"))!
      const mapTreeId = plainId.replace(/#Plain$/, "#MapTree") as TypeId
      // Registered before the checkpoint, in this order: the collection overwrites MapTree, then refuses it (TSL-E109) and
      // deletes it; the rollback must put it back BEFORE `Late`, where the copy put it, not after.
      registerDeclaration(ctx, enumDecl("Early"))
      registerDeclaration(ctx, { k: "enum", id: mapTreeId, name: "MapTree", members: ["placeholder"] })
      registerDeclaration(ctx, enumDecl("Late"))
      const before = snapshot(ctx)
      const checkpoint = checkpointTypeMap(ctx)
      collectTypeDecls(ctx, [f.sourceFile])
      expect(declarations(ctx).has(mapTreeId)).toBe(false)
      expect(declarationDiagnostics(ctx).map((d) => d.code)).toContain("TSL-E109")
      rollbackTypeMap(ctx, checkpoint)
      expect(snapshot(ctx)).toBe(before)
      expect([...declarations(ctx).keys()]).toEqual(["t:x#Early", mapTreeId, "t:x#Late"])
    })
  })

  it("the union tag index follows registrations, overwrites and rollbacks", () => {
    fixture((f) => {
      const ctx = f.context(true)
      const plainId = [...declarations(ctx).keys()].find((id) => id.endsWith("#Plain"))! as TypeId
      const variantTagFields = (record: TypeId): string[] => [...unionsWithVariant(ctx, record)].flatMap((id) => { const union = declarations(ctx).get(id); return union?.k === "union" ? [union.tagField] : [] })
      expect(variantTagFields(plainId)).toEqual([])
      const outer = checkpointTypeMap(ctx)
      registerDeclaration(ctx, { k: "union", id: "t:x#U", name: "U", tagField: "kind", variants: [{ tag: "p", record: plainId }] })
      expect(variantTagFields(plainId)).toEqual(["kind"])
      const inner = checkpointTypeMap(ctx)
      registerDeclaration(ctx, { k: "union", id: "t:x#U", name: "U", tagField: "_tag", variants: [{ tag: "p", record: plainId }] })
      registerDeclaration(ctx, { k: "union", id: "t:x#V", name: "V", tagField: "type", variants: [{ tag: "q", record: plainId }] })
      expect(variantTagFields(plainId).sort()).toEqual(["_tag", "type"])
      rollbackTypeMap(ctx, inner)
      expect(variantTagFields(plainId)).toEqual(["kind"])
      rollbackTypeMap(ctx, outer)
      expect(variantTagFields(plainId)).toEqual([])
    })
  })

  it("a rolled-back collection leaves no named record behind for an anonymous object of the same shape", () => {
    fixture((f) => {
      const { type, at } = f.declared("anon")
      const uncollected = mapType(f.context(false), type, at, 0)
      const ctx = f.context(false)
      const checkpoint = checkpointTypeMap(ctx)
      collectTypeDecls(ctx, [f.sourceFile])
      // Collected: the anonymous `{ readonly n: number }` is the interface `Plain` (the one named record of that shape).
      expect(mapType(ctx, type, at, 0)).toEqual({ k: "ref", decl: expect.stringMatching(/#Plain$/) })
      rollbackTypeMap(ctx, checkpoint)
      // Rolled back, the shape index and the names are empty again: it maps as in a context that never collected.
      expect(mapType(ctx, type, at, 0)).toEqual(uncollected)
      expect(uncollected).not.toEqual({ k: "ref", decl: expect.stringMatching(/#Plain$/) })
    })
  })
  it("a record that stays in the table after a rollback removed its last name is no longer a named record", () => {
    fixture((f) => {
      const { type, at } = f.declared("anon")
      const collected = f.context(true)
      const plainId = [...declarations(collected).keys()].find((id) => id.endsWith("#Plain"))! as TypeId
      const plain = declarations(collected).get(plainId)!
      expect(plain.k).toBe("record")
      // The record `Plain` is in the table BEFORE the checkpoint, unnamed; the collection names it (and overwrites it with
      // the same record); the rollback removes the name but keeps the record. An unnamed record is not a match for a
      // same-shape anonymous object (`namedRecordOf` matches named interfaces only), so the name count must drop to zero.
      const ctx = f.context(false)
      registerDeclaration(ctx, plain)
      const checkpoint = checkpointTypeMap(ctx)
      collectTypeDecls(ctx, [f.sourceFile])
      expect(mapType(ctx, type, at, 0)).toEqual({ k: "ref", decl: plainId })
      rollbackTypeMap(ctx, checkpoint)
      expect(declarations(ctx).get(plainId)).toEqual(plain)
      expect(mapType(ctx, type, at, 0)).not.toEqual({ k: "ref", decl: plainId })
    })
  })

  it("an object of a variant shape two collected unions share is the variant of the union declared first, whatever order the index holds", () => {
    const shared = `export type U = { kind: "a"; x: number } | { kind: "b"; y: number }
export type V = { kind: "a"; x: number } | { kind: "c"; z: string }
export declare const o: { kind: "a"; x: number }
export function take(p: { kind: "a"; x: number }): number { return p.x }
`
    fixture((f) => {
      const variantOf = (ctx: TypeMapContext, name: string) => {
        const { type, at } = f.declared(name)
        return mapType(ctx, type, at, 0)
      }
      const ctx = f.context(true)
      const ids = [...declarations(ctx).keys()]
      const uId = ids.find((id) => id.endsWith("#U"))! as TypeId
      const vId = ids.find((id) => id.endsWith("#V"))! as TypeId
      expect(ids.indexOf(uId)).toBeLessThan(ids.indexOf(vId))
      const uA = { k: "ref", decl: expect.stringMatching(/#UA$/) }
      // Both unions claim `{ kind: "a"; x: number }`: the first in declaration order (U) wins, for a declared object and a
      // parameter alike, never the later one (V).
      expect(variantOf(ctx, "o")).toEqual(uA)
      expect(variantOf(ctx, "p")).toEqual(uA)
      // U overwritten after V was registered: U keeps its place in the table (before V), but the union index now holds it
      // after V. The answer follows the table's order, not the index's.
      const u = declarations(ctx).get(uId)!
      registerDeclaration(ctx, u)
      expect([...declarations(ctx).keys()].indexOf(uId)).toBeLessThan([...declarations(ctx).keys()].indexOf(vId))
      expect(variantOf(ctx, "o")).toEqual(uA)
      expect(variantOf(ctx, "p")).toEqual(uA)
      // And the same after a checkpoint and a rollback that re-index U.
      const checkpoint = checkpointTypeMap(ctx)
      registerDeclaration(ctx, { ...u, name: "U" })
      rollbackTypeMap(ctx, checkpoint)
      expect(variantOf(ctx, "o")).toEqual(uA)
      expect(variantOf(ctx, "p")).toEqual(uA)
    }, shared)
  })
})

it("what a declaration was found not to hold is forgotten when a declaration is added, changed or taken back (T-P6-484)", () => {
  fixture(({ context, sourceFile }) => {
    const types = context(false)
    const record = (name: string, type: TsirType): TsirTypeDecl => ({ k: "record", id: `t:x#${name}` as TypeId, name, fields: [{ name: "f", type, optional: false }], exact: true })
    const add = (decl: TsirTypeDecl): void => registerDeclaration(types, decl)
    const later: TsirType = { k: "ref", decl: "t:x#Later" as TypeId }
    const holds = (): boolean => holdsUnknown({ k: "ref", decl: "t:x#First" as TypeId }, declarations(types))
    add(record("First", later))
    expect(holds()).toBe(false)
    const before = checkpointTypeMap(types)
    add(record("Later", UNKNOWN_TYPE))
    expect(holds()).toBe(true)
    rollbackTypeMap(types, before)
    expect(holds()).toBe(false)
    add(record("Later", { k: "num" }))
    expect(holds()).toBe(false)
    add(record("Later", UNKNOWN_TYPE))
    expect(holds()).toBe(true)
  })
})

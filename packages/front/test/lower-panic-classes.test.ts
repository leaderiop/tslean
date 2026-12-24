import { describe, expect, it } from "vitest"
import { memoInTests } from "./support/extract-cache.ts"
import { ONLY_FIXTURES, consumerOf, removeMaterializedProjects, run, sweepShard, traceOf } from "./support/lower-panic-sweep.ts"
import type { Run } from "./support/lower-panic-sweep.ts"

/** T-P6-119: the contained-panic sweep of the targets up to `panic-survivors` other than `panic`, and what a panic in the
 * collection of a record class changes. */
removeMaterializedProjects()

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  sweepShard("lower-panic-classes")
})

describe("a panic while a record class is collected refuses the class and what uses it (T-P6-102)", () => {
  /** What a panic that interrupts the collection of each class in its own module changes: every other row stands. */
  const REFUSED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    Holder: {
      "input.ts#Holder": "refused:TSL-E241",
      "input.ts#Holder.constructor": "none",
      "input.ts#buildHolder": "refused:TSL-E205",
      "input.ts#readHolder": "refused:TSL-E241",
      "shelf.ts#Shelf": "refused:TSL-E217",
      "user.ts#Full": "refused:TSL-E217",
      "user.ts#Stored": "refused:TSL-E217",
      "user.ts#Merged": "refused:TSL-E217",
      "user.ts#buildImported": "refused:TSL-E217",
      "user.ts#readImported": "refused:TSL-E217",
      "user.ts#countShelves": "refused:TSL-E217",
      "user.ts#countInline": "refused:TSL-E217",
      "user.ts#countStored": "refused:TSL-E217",
      "user.ts#countMerged": "refused:TSL-E217",
      "user.ts#countMixed": "refused:TSL-E217",
      "user.ts#noHolders": "refused:TSL-E217",
    },
    Unit: {
      "input.ts#Unit": "refused:TSL-E241",
      "input.ts#Unit.constructor": "none",
      "input.ts#Unit.one": "none",
      "input.ts#buildUnit": "refused:TSL-E205",
    },
    Gauge: {
      "input.ts#Gauge": "refused:TSL-E241",
      "input.ts#Gauge.constructor": "none",
      "input.ts#Gauge.doubled": "none",
      "input.ts#Gauge.top": "none",
      "input.ts#readDoubled": "refused:TSL-E205",
      "input.ts#callTop": "refused:TSL-E217",
      "user.ts#callImportedTop": "refused:TSL-E217",
    },
  }
  const skipped = ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes("panic-classes")
  const short = (id: string): string => id.slice(id.lastIndexOf("/") + 1)

  /** Each read of the collection, faulted once: both tests below only read these runs (T-P6-119). */
  const faultedCollections = memoInTests(async () => {
    const faults: { readonly key: string; readonly faulty: Run }[] = []
    for (const [at, key] of (await traceOf("panic-classes")).keys.entries()) {
      if (/^src\/types\/(?:collect|context)\.ts:/.test(consumerOf(key))) faults.push({ key, faulty: await run({ fixture: "panic-classes" }, at) })
    }
    return faults
  })

  it.skipIf(skipped)("the unfaulted run admits every declaration but a mutable class and the constructor of a class merged with an interface (T-P6-120)", async () => {
    const base = await traceOf("panic-classes")
    expect(Object.entries(base.outcomes).filter(([, outcome]) => outcome !== "extracted:" && outcome !== "typeOnly:").map(([id, outcome]) => `${short(id)} ${outcome}`)).toEqual(["user.ts#Merged.constructor refused:TSL-E121", "user.ts#Mixed refused:TSL-E121"])
  })

  it.skipIf(skipped)("each read of the collection, faulted once: the class, its members and its users are refused, and nothing else", async () => {
    const base = await traceOf("panic-classes")
    const interrupted: Record<string, number> = {}
    for (const { key, faulty } of await faultedCollections()) {
      expect(faulty.error, key).toBeUndefined()
      const program = JSON.parse(faulty.program) as { readonly modules: readonly { readonly types: readonly { readonly id: string }[] }[]; readonly diagnostics: readonly { readonly code: string; readonly message: string; readonly span: { readonly file: string } }[] }
      // No reference is left to a type the program does not declare, whichever module's collection was interrupted.
      const declared = new Set(program.modules.flatMap((module) => module.types.map((type) => type.id)))
      const named = [...JSON.stringify(program.modules).matchAll(/"(?:decl|record)":"(t:[^"]+)"/g)].map((match) => match[1]!)
      expect(named.filter((id) => !declared.has(id)), key).toEqual([])
      const lost = Object.keys(REFUSED).find((name) => Object.entries(faulty.outcomes).some(([id, outcome]) => id.endsWith(`input.ts#${name}`) && outcome.startsWith("refused:")))
      if (lost === undefined) continue
      interrupted[lost] = (interrupted[lost] ?? 0) + 1
      const changed = Object.entries(base.outcomes).filter(([id, outcome]) => faulty.outcomes[id] !== outcome)
      expect(Object.fromEntries(changed.map(([id]) => [short(id), faulty.outcomes[id] ?? "none"])), key).toEqual(REFUSED[lost])
      // One located refusal per named user, none for the anonymous record of `countInline` or for `Mixed`, refused in any run.
      const uses = program.diagnostics.filter((d) => d.code === "TSL-E217").map((d) => `${short(d.span.file)}#${/: (\S+) uses /.exec(d.message)?.[1]}`)
      expect(uses.sort(), key).toEqual(Object.entries(REFUSED[lost]!).filter(([, outcome]) => outcome === "refused:TSL-E217").map(([id]) => id).sort())
      expect(program.diagnostics.filter((d) => d.code === "TSL-E241").map((d) => d.message), key).toEqual([expect.stringContaining(`the collection of the type declaration ${lost} failed`)])
    }
    expect(Object.keys(interrupted).sort()).toEqual(["Gauge", "Holder", "Unit"])
  }, 600_000)

  it.skipIf(skipped)("either half of a class merged with an interface, faulted: the class is never the record of its own fields", async () => {
    const base = await traceOf("panic-classes")
    const merged = Object.keys(base.outcomes).find((id) => id.endsWith("user.ts#Merged"))!
    const halves = new Set<string>()
    for (const { key, faulty } of await faultedCollections()) {
      if (faulty.outcomes[merged] !== "refused:TSL-E241") continue
      expect(faulty.outcomes[`${merged}.constructor`.replace("t:", "v:")], key).toBeUndefined()
      const user = faulty.outcomes[merged.replace("t:", "v:").replace("#Merged", "#countMerged")]
      // The class half alone: the interface's record stands. The interface half: no record is left, and its user is refused.
      expect(faulty.items.get(merged), key).toBe(user === "extracted:" ? base.items.get(merged) : undefined)
      halves.add(user!)
    }
    expect([...halves].sort()).toEqual(["extracted:", "refused:TSL-E241"])
  }, 600_000)
})

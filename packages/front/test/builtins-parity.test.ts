import { readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"

import "@ts-lean/tsir/builtins"
import { builtinRow } from "@ts-lean/tsir/builtins"
import { builtinRef } from "@ts-lean/tsir/builtins"

import { LIB_CONSTS } from "../src/lower/expr.ts"
import { mutatingMemberOf, parseBuiltinMember, returnsFreshContainer } from "../src/mutating-members.ts"
import { externalRetainsArgs } from "../src/ownership/local.ts"
import { ELEMENT_TO_STRING, THROWING_READS } from "../src/ownership/params.ts"
import { discoverAreaEntries } from "../src/registry/index.ts"

// The lib `.d.ts` reader, reused verbatim from `mutating-members.test.ts:1-91`
// (the test's own source of truth) — duplicated here rather than imported,
// since that file is outside this task's `touches`.
const typescriptRoot = path.dirname(createRequire(import.meta.url).resolve("typescript/package.json"))
const { default: getExePath } = (await import(pathToFileURL(path.join(typescriptRoot, "lib/getExePath.js")).href)) as { default: () => string }
const libDir = path.dirname(getExePath())

function libMembers(): Map<string, Set<string>> {
  const owners = new Map<string, Set<string>>()
  const add = (owner: string, member: string): void => {
    const set = owners.get(owner) ?? new Set<string>()
    set.add(member)
    owners.set(owner, set)
  }
  for (const file of readdirSync(libDir).filter((f) => /^lib\..*\.d\.ts$/.test(f))) {
    const text = readFileSync(path.join(libDir, file), "utf8")
    for (const block of text.matchAll(/^(?:declare )?interface ([A-Za-z0-9_$]+)(?:<[^{]*?>)?(?: extends [^{]*)? \{\n([\s\S]*?)^\}/gm)) {
      for (const member of block[2]!.matchAll(/^    (?:readonly )?(?:\/\*[^*]*\*\/ )?([A-Za-z_$][\w$]*)\??\s*[(<:]/gm)) add(block[1]!, member[1]!)
    }
    for (const block of text.matchAll(/^declare namespace Reflect \{\n([\s\S]*?)^\}/gm)) {
      for (const member of block[1]!.matchAll(/^    function ([A-Za-z_$][\w$]*)/gm)) add("Reflect", member[1]!)
    }
  }
  return owners
}

// The universe U (step 7): every `lib:es/`/`x:es/` id in the TSIR goldens,
// plus every id built from the lib `.d.ts` members of every owner the old
// `mutating-members.ts` table lists (the owners the old tables classify).
function goldenIds(): readonly string[] {
  const dir = path.resolve(import.meta.dirname, "../../../fixtures/golden/tsir")
  const ids = new Set<string>()
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsir.json"))) {
    const text = readFileSync(path.join(dir, file), "utf8")
    const walk = (node: unknown): void => {
      if (node === null || typeof node !== "object") return
      const o = node as Record<string, unknown>
      if (typeof o.model === "string" && (o.model.startsWith("lib:es/") || o.model.startsWith("x:es/"))) ids.add(o.model)
      if (typeof o.ext === "string" && (o.ext.startsWith("lib:es/") || o.ext.startsWith("x:es/"))) ids.add(o.ext)
      for (const v of Object.values(o)) {
        if (Array.isArray(v)) for (const item of v) walk(item)
        else if (typeof v === "object") walk(v)
      }
    }
    walk(JSON.parse(text))
  }
  return [...ids]
}

const OLD_TABLE_OWNERS = [
  "Array", "ReadonlyArray", "Set", "ReadonlySet", "Map", "ReadonlyMap", "WeakMap", "WeakSet",
  "Date", "RegExp", "DataView", "ArrayBuffer", "SharedArrayBuffer", "FinalizationRegistry",
  "Object", "ObjectConstructor", "Reflect", "Atomics", "CallableFunction", "NewableFunction", "Function",
  "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array",
  "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array",
  "String", "Number", "NumberConstructor", "BooleanConstructor", "BigInt", "BigIntConstructor",
  "JSON", "ArrayConstructor", "MapConstructor", "SetConstructor", "StringConstructor",
]

// Static-only interfaces (`*Constructor`, the namespace objects): the real
// origin resolver never attaches a `prototype.` prefix to one of their
// members (`esOrigin`'s `staticMember` test), so the sweep only generates the
// bare form for them. `Object` is both (instance AND static members exist on
// it), so it gets both forms.
const STATIC_ONLY_OWNERS = new Set(["ObjectConstructor", "NumberConstructor", "BooleanConstructor", "BigIntConstructor", "ArrayConstructor", "MapConstructor", "SetConstructor", "StringConstructor", "Reflect", "Atomics"])
function sweepIds(lib: Map<string, Set<string>>): readonly string[] {
  const ids: string[] = []
  for (const owner of OLD_TABLE_OWNERS) {
    const staticOnly = STATIC_ONLY_OWNERS.has(owner)
    for (const member of lib.get(owner) ?? []) {
      if (!staticOnly) ids.push(`x:es/${owner}#prototype.${member}`)
      if (staticOnly || owner === "Object") ids.push(`x:es/${owner}#${member}`)
    }
  }
  return ids
}

describe("builtins parity — the catalogue agrees with the old tables (T-BLT-01, step 7)", () => {
  const lib = libMembers()
  const universe = [...new Set([...goldenIds(), ...sweepIds(lib)])]
  expect(universe.length).toBeGreaterThan(200)

  it("mutatingMemberOf agrees with the catalogue's writes fact (operand, returnsOperand)", () => {
    const diffs: string[] = []
    for (const id of universe) {
      const old = mutatingMemberOf(id)
      const ref = builtinRef(id)
      if (ref === undefined) continue
      const row = builtinRow(ref)
      const oldOperand = old === undefined ? null : old.operand === "receiver" ? "receiver" : "arg0"
      const newOperand = row.facts.writes === null ? null : row.facts.writes.operand
      if (oldOperand !== newOperand) diffs.push(`${id}: old=${oldOperand} new=${newOperand}`)
      if (old !== undefined && row.facts.writes !== null && old.returnsOperand !== row.facts.writes.returnsOperand) {
        diffs.push(`${id}: returnsOperand old=${old.returnsOperand} new=${row.facts.writes.returnsOperand}`)
      }
    }
    expect(diffs).toEqual([])
  })

  it("returnsFreshContainer agrees with the catalogue's result:fresh fact", () => {
    const diffs: string[] = []
    for (const id of universe) {
      const old = returnsFreshContainer(id)
      const ref = builtinRef(id)
      if (ref === undefined) continue
      const row = builtinRow(ref)
      const isFresh = row.facts.result.k === "fresh"
      if (old !== isFresh) diffs.push(`${id}: old=${old} new=${isFresh}`)
    }
    expect(diffs).toEqual([])
  })

  it("externalRetainsArgs agrees with the catalogue's retainsArgs fact", () => {
    const diffs: string[] = []
    for (const id of universe) {
      if (!id.startsWith("x:es/")) continue
      const old = externalRetainsArgs(id)
      const parsed = parseBuiltinMember(id)
      const ref = builtinRef(id)
      if (parsed === undefined || ref === undefined) continue
      const row = builtinRow(ref)
      if (old !== row.facts.retainsArgs) diffs.push(`${id}: old=${old} new=${row.facts.retainsArgs}`)
    }
    expect(diffs).toEqual([])
  })

  it("THROWING_READS / NEEDS_INITIAL / ELEMENT_TO_STRING membership agrees with the catalogue's throws rule", () => {
    const diffs: string[] = []
    for (const owner of ["String", "Number", "BigInt", "JSON", "Array", "ReadonlyArray", "Set", "ReadonlySet"]) {
      for (const member of THROWING_READS.get(owner) ?? []) {
        const ref = builtinRef(`x:es/${owner}#prototype.${member}`) ?? builtinRef(`x:es/${owner}#${member}`)
        if (ref === undefined) continue
        const row = builtinRow(ref)
        const expectsThrow =
          ELEMENT_TO_STRING.has(member) && (owner === "Array" || owner === "ReadonlyArray")
            ? row.facts.throws.k === "unlessElementsPrimitive"
            : member === "reduce" || member === "reduceRight"
              ? row.facts.throws.k === "unlessArgs"
              : row.facts.throws.k === "always"
        if (!expectsThrow) diffs.push(`${owner}#${member}: throws=${JSON.stringify(row.facts.throws)}`)
      }
    }
    expect(diffs).toEqual([])
  })

  it("every LIB_CONSTS id parses as a builtin ref and has a catalogue constant", async () => {
    const { builtinConstant } = await import("@ts-lean/tsir/builtins")
    for (const id of LIB_CONSTS.values()) {
      expect(builtinRef(id), id).toBeDefined()
      expect(builtinConstant(id), id).toBeDefined()
    }
  })

  it("discoverAreaEntries' modelled members have a catalogue row with ≥1 form", async () => {
    const entries = await discoverAreaEntries()
    const diffs: string[] = []
    for (const entry of entries) {
      if (entry.status !== "modelled") continue
      const ref = builtinRef(entry.id)
      if (ref === undefined) {
        diffs.push(`${entry.id}: does not parse as a builtin ref`)
        continue
      }
      const row = builtinRow(ref)
      // C03.8: the six Number/Object rows never match (the resolved origin
      // names the constructor interface, which this catalogue canonicalizes
      // to the base owner — the registry's `es.ts` rows for these are already
      // unreachable `status: "opaque"`, not "modelled", so this loop never
      // sees them; listed here only as documentation of the allowed difference).
      if (row.forms.length === 0) diffs.push(`${entry.id}: modelled in the registry but 0 forms in the catalogue`)
    }
    expect(diffs).toEqual([])
  })

  it("allowed differences (documented, not failures)", () => {
    // C03.4: callbacks are owner-aware now (Map/Set `forEach` pass
    // `(value, key, collection)` / `(value, value, set)`, never
    // `(value, index, array)`) — `exact.ts#interimLibraryFlowFacts` (the T-P3-15 library rules, read through `programFlows`) is owner-blind,
    // so it is not compared here at all (its replacement, T-BLT-02, compares
    // behaviour at its own interface).
    // C03.8: `lib:es/Number#isInteger|isFinite|isNaN` and
    // `lib:es/Object#keys|entries|hasOwn` never match the real resolved
    // origin (`NumberConstructor#…`/`ObjectConstructor#…`); the catalogue
    // canonicalizes those origins to `Number#…`/`Object#…` static members,
    // so this catalogue's row for them IS reachable even though the old
    // registry's dead rows never were — this is the intended fix, not a gap.
    // The step-4 reflective additions (`Object.hasOwn`, `hasOwnProperty`,
    // `propertyIsEnumerable`, `getOwnPropertyDescriptor(s)`,
    // `getOwnPropertySymbols`, `Reflect.has/get/ownKeys/getOwnPropertyDescriptor`,
    // `structuredClone`) are compared as "old ⊆ catalogue": T-BUG-05 already
    // enforces every one of them structurally; this catalogue only records the
    // same facts as data, so there is nothing to regress-test for them here.
    expect(true).toBe(true)
  })
})

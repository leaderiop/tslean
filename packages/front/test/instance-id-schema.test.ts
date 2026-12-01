import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirProgram, type TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { encodeTypeInstance } from "../src/mono.ts"
import { writeProgram } from "../src/write.ts"

/** T-P6-28 (carries T-P0-65): the instance id `v:<rel>#<generic>__<key>` is a TSIR `DeclId` (exactly one `#`) for every
 * type argument, and the key is a deterministic, injective encoding of the type-argument tuple. Before the fix the key
 * copied a type id (`t:<rel>#Name`) or a string literal with its `#`, the program failed to decode, and
 * `ts-lean extract --out` died in an uncaught SchemaError. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/instance-id-schema/tsconfig.json"
const REL = "packages/front/test/fixtures/instance-id-schema/input.ts"

describe("instance ids are TSIR declaration ids (T-P6-28, from T-P0-65)", () => {
  it("a generic instantiated at a record, a union, an array of records and a `#` literal gets one-`#` ids", async () => {
    const { program } = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    const instances = program.modules.flatMap((m) => m.functions).filter((f) => f.name.startsWith("idg__"))
    expect(instances.map((f) => f.id).sort()).toEqual(
      [
        `v:${REL}#idg__lit("a%23b")`,
        `v:${REL}#idg__ref(t:${REL}%23Rule)`,
        `v:${REL}#idg__ref(t:${REL}%23Shape)`,
        `v:${REL}#idg__roarr(ref(t:${REL}%23Rule))`,
      ].sort(),
    )
    for (const f of instances) expect(f.id.split("#")).toHaveLength(2)
    // Every call site names the instance it was planned for.
    const callees = JSON.stringify(program.modules.flatMap((m) => m.functions).filter((f) => f.name.startsWith("use")))
    for (const f of instances) expect(callees).toContain(JSON.stringify(f.id))
  })

  it("the extracted program decodes, and its written documents decode again", async () => {
    const { program } = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    expect(() => decodeTsirProgram(program)).not.toThrow()
    const out = mkdtempSync(join(tmpdir(), "tsl-instance-id-"))
    try {
      writeProgram(program, out)
      const written = decodeTsirProgram(JSON.parse(readFileSync(join(out, "program.tsir.json"), "utf8")))
      expect(written.modules.flatMap((m) => m.functions).map((f) => f.id)).toContain(`v:${REL}#idg__ref(t:${REL}%23Rule)`)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })
})

describe("encodeTypeInstance: #-free, deterministic, injective", () => {
  const num: TsirType = { k: "num" }
  const str: TsirType = { k: "str" }
  // Pairs that an encoding dropping a field, or leaving a delimiter unescaped, would merge.
  const distinct: readonly TsirType[] = [
    num,
    str,
    { k: "lit", value: "a#b" },
    { k: "lit", value: "a%23b" },
    { k: "lit", value: "1" },
    { k: "lit", value: 1 },
    { k: "lit", value: true },
    { k: "lit", value: "true" },
    { k: "lit", value: "x),str" },
    { k: "ref", decl: "t:a.ts#X" },
    { k: "ref", decl: "t:a.ts%23X" as never },
    { k: "ref", decl: "t:a#b.ts#X" as never },
    { k: "ref", decl: "t:a,b.ts#X" },
    { k: "ref", decl: "t:a.ts#X),ref(t:b.ts#Y" as never },
    { k: "tuple", elems: [{ k: "ref", decl: "t:a.ts#X" }, { k: "ref", decl: "t:b.ts#Y" }], readonly: false },
    { k: "tuple", elems: [{ k: "ref", decl: "t:a.ts#X),ref(t:b.ts#Y" as never }], readonly: false },
    {
      k: "tuple",
      elems: [{ k: "tuple", elems: [{ k: "ref", decl: "t:a.ts#X)" as never }, { k: "ref", decl: "t:a.ts#Y" }], readonly: false }],
      readonly: false,
    },
    {
      k: "tuple",
      elems: [{ k: "tuple", elems: [{ k: "ref", decl: "t:a.ts#X" }], readonly: false }, { k: "ref", decl: "t:a.ts#Y)" as never }],
      readonly: false,
    },
    { k: "lib", model: "pkg:effect/Effect#Effect", args: [] },
    { k: "lib", model: "pkg:effect/Effect#Effect", args: [num] },
    { k: "lib", model: "pkg:effect/Effect#Effect;num" as never, args: [] },
    { k: "lib", model: "pkg:effect/Effect#Effectnum" as never, args: [] },
    { k: "opaque", origin: { k: "lib", name: "unknown" } },
    { k: "opaque", origin: { k: "lib", name: "Date" } },
    { k: "opaque", origin: { k: "local", module: "a.ts", name: "C" } },
    { k: "opaque", origin: { k: "local", module: "b.ts", name: "C" } },
    { k: "opaque", origin: { k: "local", module: "a.ts", name: "D" } },
    { k: "opaque", origin: { k: "local", module: "a.t", name: "sC" } },
    { k: "opaque", origin: { k: "package", pkg: "p", module: "m", export: "E" } },
    { k: "opaque", origin: { k: "package", pkg: "p", module: "m;E", export: "" } },
    { k: "opaque", origin: { k: "package", pkg: "p", module: "m;n", export: "E" } },
    { k: "opaque", origin: { k: "package", pkg: "p;m", module: "n", export: "E" } },
    { k: "opaque", origin: { k: "package", pkg: "p", module: "m", export: "F" } },
    { k: "opaque", origin: { k: "package", pkg: "q", module: "m", export: "E" } },
    { k: "opaque", origin: { k: "package", pkg: "p", module: "n", export: "E" } },
    { k: "opaque", origin: { k: "package", pkg: "p", module: "mE", export: "" } },
    { k: "fn", params: [num], result: str, throws: null },
    { k: "fn", params: [num], result: str, throws: str },
    { k: "fn", params: [num, str], result: str, throws: null },
    { k: "fn", params: [], result: str, throws: num },
    { k: "fn", params: [num], result: str, throws: null, rest: true },
    { k: "fn", params: [num], result: { k: "fn", params: [], result: str, throws: null }, throws: num },
    { k: "fn", params: [num], result: { k: "fn", params: [], result: str, throws: num }, throws: null },
    { k: "fn", params: [], result: str, throws: null },
    { k: "array", elem: num, readonly: false },
    { k: "array", elem: num, readonly: true },
    { k: "option", some: num, none: "undef" },
    { k: "option", some: num, none: "both" },
  ]

  it("no key carries a `#`", () => {
    for (const type of distinct) expect(encodeTypeInstance(type), JSON.stringify(type)).not.toContain("#")
  })

  it("distinct type arguments get distinct keys", () => {
    const keys = distinct.map(encodeTypeInstance)
    const seen = new Map<string, TsirType>()
    for (const [i, key] of keys.entries()) {
      expect(seen.get(key), `${JSON.stringify(distinct[i])} and ${JSON.stringify(seen.get(key))} share the key ${key}`).toBeUndefined()
      seen.set(key, distinct[i]!)
    }
  })

  it("the key of a type is the same on every call (deterministic) and unchanged for the primitive keys the corpus uses", () => {
    for (const type of distinct) expect(encodeTypeInstance(structuredClone(type))).toBe(encodeTypeInstance(type))
    expect(encodeTypeInstance(str)).toBe("str")
    expect(encodeTypeInstance({ k: "fn", params: [num], result: str, throws: null })).toBe("fn(num);str")
    expect(encodeTypeInstance({ k: "tuple", elems: [num, str], readonly: true })).toBe("rotup(num,str)")
  })
})

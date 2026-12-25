import { describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { CONTAINER_READS, ELEMENT_READS, STATIC_OWNERS } from "../src/lower/module-init.ts"
import { REBINDABLE_MEMBERS, TAKING_MEMBERS } from "../src/lower/receiver-mutation.ts"

/* T-TRK-58 (C03.1, C03.4): the tables of built-in members the lowering kept are read from the catalogue's rows. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/member-facts-lowering"

describe("a key-presence observation is a member of `Object` with the `reflects` fact", () => {
  it("each one is refused TSL-E246 on a value with an optional property; a member without the fact is not", async () => {
    const { program } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const refused = program.diagnostics.filter((d) => d.code === "TSL-E246").map((d) => /`(?:Object)?\.(\w+)` observes key presence .* optional property `b`/.exec(d.message)?.[1])
    const observing = catalogueRows().filter((row) => row.ref.owner === "Object" && row.facts.reflects !== null).map((row) => row.ref.member)
    // `getOwnPropertySymbols` is the one the hand-written list lacked; it was refused TSL-E102.
    expect(observing).toContain("getOwnPropertySymbols")
    expect(refused.sort()).toEqual(observing.sort())
  })

  it("a member of another owner with the fact keeps the refusal of its own", async () => {
    const { outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const others = catalogueRows().filter((row) => row.ref.owner !== "Object" && row.facts.reflects !== null).map((row) => `${row.ref.owner}.${row.ref.member}`)
    expect(others).toEqual(expect.arrayContaining(["JSON.stringify", "Reflect.ownKeys", "Reflect.getOwnPropertyDescriptor"]))
    const codes = (name: string) => outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => o.codes)
    expect(codes("stringified")).toEqual([["TSL-E305"]])
    expect(codes("ownKeys")).toEqual([["TSL-E310"]])
    expect(codes("reflectDescriptor")).toEqual([["TSL-E305"]])
  })
})

describe("the module-state scan's names of members are those of the rows", () => {
  it("reads of an element, and the owners whose statics write their argument", () => {
    expect([...ELEMENT_READS].sort()).toEqual(["at", "find", "findLast", "get"])
    expect([...STATIC_OWNERS].sort()).toEqual(["Atomics", "Object", "Reflect"])
  })

  it("reads of a container: every member of an array, a map or a set that writes nothing", () => {
    // What the hand-written list held, and the members it lacked (`container-reads.test.ts` runs them against Node).
    const listed = "at concat entries every filter find findIndex findLast findLastIndex flatMap forEach get has includes indexOf join keys lastIndexOf map reduce reduceRight slice some toReversed toSorted toSpliced values with"
    const added = "difference flat intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference toLocaleString toString union"
    // The scan reads a `length` or a `size` before it asks for a member that is called.
    expect([...CONTAINER_READS].sort()).toEqual([...listed.split(" "), ...added.split(" "), "length", "size"].sort())
    for (const writer of ["push", "set", "add", "sort", "clear", "getOrInsert"]) expect(CONTAINER_READS.has(writer), writer).toBe(false)
  })
})

describe("the members a local builder is updated by are the rows with the `rebinds` fact", () => {
  it("a list of records that hold an `unknown` value takes the updates of an element, not `splice`", async () => {
    const { outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const of = (name: string) => outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => [o.status, o.codes])
    expect(of("frames")).toEqual([["extracted", []]])
    expect(of("framesCut")).toEqual([["refused", ["TSL-E101"]]])
  })

  it("by canonical owner, with the taking members among them", () => {
    expect(Object.keys(REBINDABLE_MEMBERS).sort()).toEqual(["Array", "Date", "Map", "Set"])
    expect([...REBINDABLE_MEMBERS.Array!].sort()).toEqual(["pop", "push", "shift", "splice", "unshift"])
    expect(Object.entries(TAKING_MEMBERS).map(([owner, members]) => [owner, [...members].sort()])).toEqual([["Array", ["pop", "shift"]]])
  })
})

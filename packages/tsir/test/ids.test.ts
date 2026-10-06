import { describe, expect, it } from "vitest"
import { RESULT_LOCAL, idModule, idName } from "../src/ids.ts"

describe("the id grammar (EL-COMP-005 §2, §5.1)", () => {
  it("reads the module of a declaration id and of a type id", () => {
    expect(idModule("v:src/a.ts#k")).toBe("src/a.ts")
    expect(idModule("v:a.ts#f")).toBe("a.ts")
    expect(idModule("t:m.ts#R")).toBe("m.ts")
    expect(idModule("t:apps/deep/x.ts#Node")).toBe("apps/deep/x.ts")
  })

  it("has no module for a local id or another kind of id", () => {
    expect(idModule("l:x")).toBeUndefined()
    expect(idModule("l:x#2")).toBeUndefined()
    expect(idModule("x:es/ReadonlyArray#prototype.find")).toBeUndefined()
    expect(idModule("lib:es/Math#max")).toBeUndefined()
    expect(idModule("")).toBeUndefined()
  })

  it("has no module for a malformed id: no `#`, or two", () => {
    expect(idModule("v:src/a.ts")).toBeUndefined()
    expect(idModule("t:m.ts")).toBeUndefined()
    expect(idModule("v:src/a.ts#k#2")).toBeUndefined()
    expect(idModule("t:a#b#C")).toBeUndefined()
  })

  it("reads the source name of every kind of id", () => {
    expect(idName("v:src/a.ts#k")).toBe("k")
    expect(idName("t:m.ts#R")).toBe("R")
    expect(idName("l:x")).toBe("x")
    expect(idName("l:x#2")).toBe("x")
    expect(idName("l:x#13")).toBe("x")
  })

  it("never reads the text after the last `#` of a local id as its name", () => {
    // `l:x#2` and `l:y#2` share the text `2`: the name is `x` and `y`.
    expect(idName("l:x#2")).not.toBe(idName("l:y#2"))
    expect(idName("l:y#2")).toBe("y")
  })

  it("falls back, for a malformed id, to the text after its last `#` or `/`", () => {
    expect(idName("v:src/a.ts")).toBe("a.ts")
    expect(idName("v:a.ts#k#2")).toBe("2")
  })
})

describe("the reserved result local (T-RUN-05)", () => {
  it("is a local id whose source name is __result and which names no module", () => {
    expect(RESULT_LOCAL).toBe("l:__result")
    expect(idName(RESULT_LOCAL)).toBe("__result")
    expect(idModule(RESULT_LOCAL)).toBeUndefined()
  })
})

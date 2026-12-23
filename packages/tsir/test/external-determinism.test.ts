import { describe, expect, it } from "vitest"
import { canonicalModelId, catalogueRows, externalFixity } from "../src/builtins/index.ts"

/** T-P6-89 (EL-COMP-013 §3): what the catalogue says of the result of a call held as an opaque constant. */
describe("externalFixity (T-P6-89)", () => {
  it("the listed members whose result their operands do not fix are exactly these", () => {
    const varying = catalogueRows().map(({ ref }) => canonicalModelId(ref) as string).filter((id) => externalFixity(id) === "varies").sort()
    expect(varying).toEqual([
      ...["add", "and", "compareExchange", "exchange", "load", "notify", "or", "pause", "store", "sub", "wait", "waitAsync", "xor"].map((member) => `lib:es/Atomics#${member}`),
      "lib:es/Date#now",
      ...["constructor", "prototype.apply", "prototype.bind", "prototype.call"].map((member) => `lib:es/Function#${member}`),
      "lib:es/Math#random",
      ...["apply", "construct"].map((member) => `lib:es/Reflect#${member}`),
      ...["exec", "test"].map((member) => `lib:es/RegExp#prototype.${member}`),
      ...["Date", "Function", "Symbol", "eval"].map((member) => `lib:es/globalThis#${member}`),
    ])
  })

  it("every other listed member is fixed, under each spelling of its owner and of its id", () => {
    for (const id of ["x:es/Math#sin", "lib:es/Math#sin", "x:es/Atomics#isLockFree", "x:es/String#prototype.padStart", "x:es/StringConstructor#fromCharCode", "x:es/ReadonlyArray#prototype.join"]) {
      expect(externalFixity(id), id).toBe("fixed")
    }
    expect(catalogueRows().filter(({ ref }) => externalFixity(canonicalModelId(ref)) === "unknown")).toEqual([])
  })

  it("the varying members vary under each spelling", () => {
    for (const id of ["x:es/Math#random", "x:es/DateConstructor#now", "x:es/globalThis#Date", "x:es/globalThis#Symbol", "x:es/CallableFunction#prototype.call", "x:es/FunctionConstructor#constructor", "x:es/RegExp#prototype.test"]) expect(externalFixity(id), id).toBe("varies")
  })

  it("what no row lists is unknown: a host global, an unlisted owner or member, the same name at another placement, a package", () => {
    for (const id of ["x:es/Performance#now", "x:es/Crypto#randomUUID", "x:es/DateTimeFormat#prototype.format", "x:es/Math#sumPrecise", "x:es/Math#prototype.sin", "x:tsl-source/tsl-source#next", "x:tsl-source/es/Math#sin", "pkg:tsl-source/tsl-source#next", ""]) {
      expect(externalFixity(id), id).toBe("unknown")
    }
  })
})

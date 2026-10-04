import { describe, expect, it } from "vitest"
import { FRESH_NAMES, MUTATING_NAMES } from "../src/lower/module-init.ts"

/** T-BLT-02: the module-init name sets are derived from the catalogue (`catalogueRows()`); they are
 * pinned here against the literal lists of the tables they replaced (the old mutating-member table's names plus the
 * iterator protocol, and the old fresh-result table), so dropping a family of rows (every `Date` writer,
 * the Annex B definers) fails here. */
const OLD_MUTATING: readonly string[] = [
  "__defineGetter__",
  "__defineSetter__",
  "add",
  "and",
  "apply",
  "assign",
  "bind",
  "call",
  "clear",
  "compareExchange",
  "compile",
  "copyWithin",
  "defineProperties",
  "defineProperty",
  "delete",
  "deleteProperty",
  "exchange",
  "exec",
  "fill",
  "freeze",
  "getOrInsert",
  "getOrInsertComputed",
  "grow",
  "next",
  "or",
  "pop",
  "preventExtensions",
  "push",
  "register",
  "resize",
  "return",
  "reverse",
  "seal",
  "set",
  "setBigInt64",
  "setBigUint64",
  "setDate",
  "setFloat16",
  "setFloat32",
  "setFloat64",
  "setFromBase64",
  "setFromHex",
  "setFullYear",
  "setHours",
  "setInt16",
  "setInt32",
  "setInt8",
  "setMilliseconds",
  "setMinutes",
  "setMonth",
  "setPrototypeOf",
  "setSeconds",
  "setTime",
  "setUTCDate",
  "setUTCFullYear",
  "setUTCHours",
  "setUTCMilliseconds",
  "setUTCMinutes",
  "setUTCMonth",
  "setUTCSeconds",
  "setUint16",
  "setUint32",
  "setUint8",
  "setYear",
  "shift",
  "sort",
  "splice",
  "store",
  "sub",
  "test",
  "throw",
  "transfer",
  "transferToFixedLength",
  "unregister",
  "unshift",
  "xor",
]

const OLD_FRESH: readonly string[] = [
  "concat",
  "difference",
  "entries",
  "filter",
  "flat",
  "flatMap",
  "from",
  "fromEntries",
  "intersection",
  "keys",
  "map",
  "of",
  "slice",
  "split",
  "symmetricDifference",
  "toReversed",
  "toSorted",
  "toSpliced",
  "union",
  "values",
  "with",
]

describe("module-init name sets derive from the catalogue", () => {
  it("MUTATING_NAMES equals the old mutating member names plus next/return/throw", () => {
    expect([...MUTATING_NAMES].sort()).toEqual([...OLD_MUTATING])
  })

  it("the Date writers are among them", () => {
    for (const name of ["setTime", "setFullYear", "setUTCHours", "setYear"]) expect(MUTATING_NAMES.has(name), name).toBe(true)
  })

  it("FRESH_NAMES equals the old fresh-result names", () => {
    expect([...FRESH_NAMES].sort()).toEqual([...OLD_FRESH])
  })
})

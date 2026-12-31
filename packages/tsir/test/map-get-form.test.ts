import { describe, expect, it } from "vitest"
import type { TsirType } from "../src/index.ts"
import { builtinRef, builtinRow, formById, selectForm, type TypeResolver } from "../src/builtins/index.ts"

/** T-P2-138: `Map#get` / `ReadonlyMap#get` is the call form `Map.get` exactly when the facade can say what it returns: a
 * key kind `JsKey` wraps, an argument of that kind, and a result that is the value type or `undefined` in one option. */

const str: TsirType = { k: "str" }
const num: TsirType = { k: "num" }
const bool: TsirType = { k: "bool" }
const opt = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none })
const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value }) as TsirType
const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
const DECLS: Readonly<Record<string, TsirType>> = { "t:a.ts#M": map(str, num), "t:a.ts#Maybe": opt(num), "t:a.ts#Nullable": opt(num, "null") }
const types: TypeResolver = {
  resolve: (t) => (t.k === "ref" ? (DECLS[String(t.decl)] ?? t) : t),
  declares: (t) => t.k === "ref" && DECLS[String(t.decl)] === undefined,
  enumerates: (t) => t.k === "ref" && String(t.decl) === "t:a.ts#Color",
}

const get = (receiver: TsirType | null, args: readonly TsirType[], result: TsirType, id = "lib:es/Map#prototype.get"): string => {
  const outcome = selectForm(builtinRow(builtinRef(id)!), { receiver, args, result }, types)
  return outcome.k === "form" ? outcome.form.id : outcome.reason
}

const KIND = "a `Map.prototype.get` argument of another kind than the key type"
const KEY = "a `Map.prototype.get` over a key type that is not string, number or boolean"
const RESULT = "a `Map.prototype.get` result that is not the map's value type or `undefined`"

describe("the Map.get form (T-P2-138)", () => {
  it("is selected for a string, number or boolean key on `Map` and `ReadonlyMap`, aliases followed", () => {
    for (const key of [str, num, bool]) {
      expect(get(map(key, num), [key], opt(num))).toBe("Map.get")
      expect(get(map(key, num), [key], opt(num), "lib:es/ReadonlyMap#prototype.get")).toBe("Map.get")
    }
    expect(get(ref("t:a.ts#M"), [str], opt(num))).toBe("Map.get")
  })

  it("takes a literal of the key's kind and a string enum: the same Lean carrier", () => {
    expect(get(map(str, num), [{ k: "lit", value: "k" }], opt(num))).toBe("Map.get")
    expect(get(map(num, num), [{ k: "lit", value: 1 }], opt(num))).toBe("Map.get")
    expect(get(map(bool, num), [{ k: "lit", value: true }], opt(num))).toBe("Map.get")
    expect(get(map(str, num), [ref("t:a.ts#Color")], opt(num))).toBe("Map.get")
  })

  it("is selected for a key type that is a literal or a string enum, read as its kind (T-P6-181)", () => {
    const lit = (value: string | number | boolean): TsirType => ({ k: "lit", value })
    for (const [key, kind, other] of [[lit("a"), str, num], [lit(1), num, str], [lit(true), bool, str], [ref("t:a.ts#Color"), str, bool]] as const) {
      expect(get(map(key, num), [key], opt(num)), JSON.stringify(key)).toBe("Map.get")
      expect(get(map(key, num), [kind], opt(num)), JSON.stringify(key)).toBe("Map.get")
      expect(get(map(key, num), [other], opt(num)), JSON.stringify(key)).toBe(KIND)
    }
  })

  it("over values `V | undefined` the result is that one option (an alias of it too)", () => {
    expect(get(map(str, opt(num)), [str], opt(num))).toBe("Map.get")
    expect(get(map(str, ref("t:a.ts#Maybe")), [str], opt(num))).toBe("Map.get")
    expect(get(map(str, num), [str], ref("t:a.ts#Maybe"))).toBe("Map.get")
  })

  it("over values that may be `null` the result has both nils, and a result with one of them is refused (T-P6-792)", () => {
    for (const value of [opt(num, "null"), opt(num, "both"), ref("t:a.ts#Nullable")]) {
      expect(get(map(str, value), [str], opt(num, "both"))).toBe("Map.get")
      expect(get(map(str, value), [str], opt(num, "null"))).toBe(RESULT)
      expect(get(map(str, value), [str], opt(num))).toBe(RESULT)
    }
    expect(get(map(str, num), [str], opt(num, "both"))).toBe(RESULT)
  })

  it("refuses a receiver that is not a map, another key type, another argument kind and an argument count that is not one", () => {
    expect(get(null, [str], opt(num))).toBe("the receiver is not a map value")
    expect(get({ k: "set", elem: str }, [str], opt(num))).toBe("the receiver is not a map value")
    expect(get(map({ k: "bigint" }, num), [{ k: "bigint" }], opt(num))).toBe(KEY)
    expect(get(map(ref("t:a.ts#R"), num), [ref("t:a.ts#R")], opt(num))).toBe(KEY)
    expect(get(map(str, num), [num], opt(num))).toBe(KIND)
    expect(get(map(num, num), [opt(num)], opt(num))).toBe(KIND)
    expect(formById("Map.get").accepts({ receiver: map(str, num), args: [], result: opt(num) }, types)).toBe(KIND)
    expect(get(map(str, num), [], opt(num))).toBe("Map.get expects 1 argument(s)")
    expect(get(map(str, num), [str, str], opt(num))).toBe("Map.get expects 1 argument(s)")
  })

  it("refuses a result that is not the value type or `undefined`", () => {
    expect(get(map(str, num), [str], num)).toBe(RESULT)
    expect(get(map(str, num), [str], opt(num, "null"))).toBe(RESULT)
    expect(get(map(str, num), [str], opt(str))).toBe(RESULT)
    expect(get(map(str, opt(num)), [str], opt(opt(num)))).toBe(RESULT)
  })

  it("keeps the catalogue facts of `get`: a part of the receiver, no write", () => {
    for (const owner of ["Map", "ReadonlyMap"]) {
      const { facts } = builtinRow(builtinRef(`lib:es/${owner}#prototype.get`)!)
      expect(facts).toMatchObject({ writes: null, result: { k: "part", operand: "receiver" }, retainsArgs: false, throws: { k: "never" } })
    }
  })
})

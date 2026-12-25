import { describe, expect, it } from "vitest"
import type { BuiltinRow, FormId } from "../src/builtins/index.ts"
import { builtinRef, builtinRow, catalogueRows, DATE_FORM_MEMBERS, formById, LOCAL_BUILDER_MEMBERS } from "../src/builtins/index.ts"

/* T-TRK-58 (C03.1, D-03): the facts of a built-in member that lists in the front end and in the translator used to state. */

const named = (rows: readonly BuiltinRow[]): string[] => rows.map((row) => `${row.ref.owner}#${row.ref.placement === "instance" ? "" : `${row.ref.placement}.`}${row.ref.member}`).sort()

describe("rebinds: the members an owned local builder may be updated by", () => {
  it("11 updates of a container and 15 setters of a `Date`; `pop` and `shift` hand out the element they remove", () => {
    const rows = catalogueRows().filter((row) => row.facts.rebinds !== null)
    expect(named(rows.filter((row) => row.ref.owner !== "Date"))).toEqual([
      "Array#pop", "Array#push", "Array#shift", "Array#splice", "Array#unshift", "Map#clear", "Map#delete", "Map#set", "Set#add", "Set#clear", "Set#delete",
    ])
    expect(rows.filter((row) => row.ref.owner === "Date")).toHaveLength(15)
    expect(named(rows.filter((row) => row.facts.rebinds === "take"))).toEqual(["Array#pop", "Array#shift"])
  })

  it("each is a listed member that writes its receiver, and a taking one's result is a part of it", () => {
    const rows = catalogueRows().filter((row) => row.facts.rebinds !== null)
    // A name in the table that no row lists would be a fact of nothing.
    expect(rows).toHaveLength(Object.values(LOCAL_BUILDER_MEMBERS).flatMap((members) => Object.keys(members)).length)
    for (const row of rows) {
      expect(row.facts.writes?.operand, row.ref.member).toBe("receiver")
      if (row.facts.rebinds === "take") expect(row.facts.result).toEqual({ k: "part", operand: "receiver" })
    }
  })

  it("a sort, a slot writer, `setYear`, another owner's member and a static of the same name are none", () => {
    for (const id of ["Array#prototype.sort", "Array#prototype.fill", "Date#prototype.setYear", "WeakMap#prototype.set", "Uint8Array#prototype.set", "Reflect#set", "Array#push"]) {
      expect(builtinRow(builtinRef(`lib:es/${id}`)!).facts.rebinds, id).toBeNull()
    }
  })
})

describe("readsLocalTime: the `Date` members that read the host time zone whatever their arguments are", () => {
  it("the local fields, their setters, the offset, Annex B's pair and the local strings", () => {
    expect(named(catalogueRows().filter((row) => row.facts.readsLocalTime))).toEqual([
      "getDate", "getDay", "getFullYear", "getHours", "getMilliseconds", "getMinutes", "getMonth", "getSeconds", "getTimezoneOffset", "getYear",
      "setDate", "setFullYear", "setHours", "setMilliseconds", "setMinutes", "setMonth", "setSeconds", "setYear",
      "toDateString", "toLocaleDateString", "toLocaleString", "toLocaleTimeString", "toString", "toTimeString",
    ].map((member) => `Date#${member}`))
  })

  it("agrees with the form of each member that has one", () => {
    for (const [member, { form }] of DATE_FORM_MEMBERS) {
      expect(builtinRow(builtinRef(`lib:es/Date#prototype.${member}`)!).facts.readsLocalTime, member).toBe(formById(form as FormId).readsLocalTime === "always")
    }
  })

  it("the only ones without a form that build no string are `getYear` and `setYear`", () => {
    expect(named(catalogueRows().filter((row) => row.facts.readsLocalTime && row.forms.length === 0 && !row.ref.member.startsWith("to")))).toEqual(["Date#getYear", "Date#setYear"])
  })
})

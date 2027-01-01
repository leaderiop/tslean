// @ts-expect-error The workspace carries only the declarations of Node that its packages use.
import { runInNewContext } from "node:vm"
import { describe, expect, it } from "vitest"
import { isDate } from "../src/value.ts"

/* T-P6-808: `isDate` asks for the slot of a date. It did so with a call that throws for every other object; that form is here. */
const before = (x: unknown): boolean => {
  if (typeof x !== "object" || x === null) return false
  try {
    Date.prototype.getTime.call(x)
    return true
  } catch {
    return false
  }
}

class OfDate extends Date {}
const withPrototype = (x: object, prototype: object | null): object => Object.setPrototypeOf(x, prototype) as object
const revoked = (): object => {
  const { proxy, revoke } = Proxy.revocable(new Date(0), {})
  revoke()
  return proxy
}

const CASES: readonly (readonly [string, unknown, boolean])[] = [
  ["a date", new Date(0), true],
  ["a date that is none in time", new Date(Number.NaN), true],
  ["a date of another realm", runInNewContext("new Date(0)"), true],
  ["one of a class over Date", new OfDate(0), true],
  ["a date with the prototype of an object", withPrototype(new Date(0), Object.prototype), true],
  ["a date without a prototype", withPrototype(new Date(0), null), true],
  ["a frozen date", Object.freeze(new Date(0)), true],
  ["a date with a name for its kind", Object.assign(new Date(0), { [Symbol.toStringTag]: "Object" }), true],
  ["a date whose getTime is its own and throws", Object.assign(new Date(0), { getTime: () => { throw new Error("no") } }), true],
  ["an object over Date.prototype", Object.create(Date.prototype), false],
  ["an object that gets the prototype later", withPrototype({}, Date.prototype), false],
  ["the prototype itself", Date.prototype, false],
  ["a Proxy of a date", new Proxy(new Date(0), {}), false],
  ["a Proxy that is over", revoked(), false],
  ["an object that says it is a date", { [Symbol.toStringTag]: "Date", getTime: () => 0 }, false],
  ["an object of another realm", runInNewContext("({})"), false],
  ["an object", {}, false],
  ["an array", [], false],
  ["a Map", new Map(), false],
  ["the constructor", Date, false],
  ["the text of a date", new Date(0).toISOString(), false],
  ["a number", 0, false],
  ["null", null, false],
  ["undefined", undefined, false],
]

describe("isDate", () => {
  it.each(CASES)("%s", (_, x, expected) => {
    expect(before(x)).toBe(expected)
    expect(isDate(x)).toBe(expected)
  })
})

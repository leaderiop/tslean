import { readlinkSync } from "node:fs"
import { types } from "node:util"
import { receiveMessageOnPort, workerData } from "node:worker_threads"
import { inSchemaDomain, isSchema, sampleSchema } from "./schema-draw.ts"
import type { AnySchema } from "./schema-draw.ts"
import type { SchemaAnswer, SchemaQuestion, SchemaThreadData } from "./schema.ts"

/* The thread in which the module of a schema runs (T-P6-868). `SchemaModules` of schema.ts starts it, and nothing else imports this file.
 *
 * The module has the same built-ins as this file, and may change each of them. So all that this file uses after the module has loaded is taken before, and
 * nothing is looked up on a prototype then: no method, no `for…of`, no spread, no destructuring of an array. What it sends is the value itself, which Node copies
 * without a call of a method; the thread of ts-lean encodes it.
 *
 * It answers on a port of its own, which the module does not get by `parentPort`, `workerData`, an event or the handles of Node: it is taken out of `workerData` before, it has no listener (Node hands an
 * event to `dispatchEvent`, which the module may have changed), and it holds no event loop, so Node does not list it. `parentPort` is the module's. A module that opens a debugger on its own thread (`node:inspector`) finds the port all the same. It can
 * then answer for the schema, which is what it can do without the port too: it chooses its inputs, and takes each of them. Every report with such an input says so (`SCHEMA_BLIND_SPOT`). */

const { port, turn, moduleUrl } = workerData as SchemaThreadData
delete (workerData as { port?: unknown }).port
delete (workerData as { turn?: unknown }).turn
const post = port.postMessage.bind(port) as (answer: SchemaAnswer) => void
const receive = receiveMessageOnPort
const { load: loadNumber, wait } = Atomics
const nextTurn = (globalThis as unknown as { readonly setImmediate: (run: () => void) => unknown }).setImmediate
const textOf = String
const [OwnError, OwnMap, OwnSet] = [Error, Map, Set]
const { isArray } = Array
const { isDate, isMap, isSet } = types
const { defineProperty, getOwnPropertyDescriptor, getPrototypeOf, ownKeys } = Reflect
const [objectPrototype, errorPrototype] = [Object.prototype, Error.prototype]
/** `method` as a function of its object. */
const uncurried = <This, Args extends unknown[], Result>(method: (this: This, ...args: Args) => Result): ((self: This, ...args: Args) => Result) => Function.prototype.call.bind(method) as (self: This, ...args: Args) => Result
const eachOfMap = uncurried(Map.prototype.forEach) as (map: Map<unknown, unknown>, each: (value: unknown, key: unknown) => void) => void
const eachOfSet = uncurried(Set.prototype.forEach) as (set: Set<unknown>, each: (value: unknown) => void) => void
const getOf = uncurried(Map.prototype.get) as (map: Map<unknown, unknown>, key: unknown) => unknown
const setOf = uncurried(Map.prototype.set) as (map: Map<unknown, unknown>, key: unknown, value: unknown) => unknown
const addTo = uncurried(Set.prototype.add) as (set: Set<unknown>, value: unknown) => unknown

const messageOf = (failure: unknown): string => {
  try {
    const text: unknown = failure instanceof OwnError ? failure.message : textOf(failure)
    return typeof text === "string" ? text : "an error without a text"
  } catch {
    return "a value that has no text"
  }
}

/** The system's number of this thread, by which the other side reads its processor time; 0: the system has none. */
function numberOfThread(): number {
  try {
    return Number(readlinkSync("/proc/thread-self").split("/").pop())
  } catch {
    return 0
  }
}
post({ thread: numberOfThread() })

/** A property of a copy. An assignment would look for a setter on the prototype. */
const put = (to: object, key: string, value: unknown): void => {
  defineProperty(to, key, { __proto__: null, value, enumerable: true, configurable: true, writable: true } as PropertyDescriptor)
}

/** A copy of `value` that Node can send, and that has every field which can be read of it: a copy of Node has the own fields only, and of an error not even those. An object of a class
 * becomes a plain one, as every input does before the program is called with it. `made`: the copies, so that an object that is there twice stays one. */
function sendable(value: unknown, made: Map<unknown, unknown>): unknown {
  if (typeof value === "function" || typeof value === "symbol") throw new OwnError(`a ${typeof value} is no input`)
  if (typeof value !== "object" || value === null || isDate(value)) return value
  const known = getOf(made, value)
  if (known !== undefined) return known
  if (isArray(value)) {
    const copy: unknown[] = []
    setOf(made, value, copy)
    copy.length = value.length
    for (let i = 0; i < value.length; i += 1) if (getOwnPropertyDescriptor(value, textOf(i)) !== undefined) put(copy, textOf(i), sendable(value[i], made))
    return copy
  }
  if (isMap(value)) {
    const copy = new OwnMap<unknown, unknown>()
    setOf(made, value, copy)
    eachOfMap(value, (part, key) => { setOf(copy, sendable(key, made), sendable(part, made)) })
    return copy
  }
  if (isSet(value)) {
    const copy = new OwnSet<unknown>()
    setOf(made, value, copy)
    eachOfSet(value, (part) => { addTo(copy, sendable(part, made)) })
    return copy
  }
  const copy = {}
  setOf(made, value, copy)
  const plain = getPrototypeOf(value) === objectPrototype
  for (let from: object | null = value; from !== null && from !== objectPrototype && from !== errorPrototype; from = getPrototypeOf(from)) {
    const keys = ownKeys(from)
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i]!
      if (typeof key !== "string" || getOwnPropertyDescriptor(copy, key) !== undefined) continue
      const own = getOwnPropertyDescriptor(from, key)
      if (own === undefined || (plain && own.enumerable !== true)) continue
      if (from === value) {
        put(copy, key, sendable((value as Readonly<Record<string, unknown>>)[key], made))
        continue
      }
      // What its class gives it is a field if it can be sent, and a method or a mark of the class if not.
      try {
        put(copy, key, sendable((value as Readonly<Record<string, unknown>>)[key], new OwnMap()))
      } catch {}
    }
  }
  return copy
}

/** One answer for each part of the question, sent as soon as it is there: the limit is one of a part. */
function answer(question: SchemaQuestion, exported: Readonly<Record<string, unknown>>): void {
  const { id } = question
  const found = exported[question.name]
  if (question.ask === "is a schema") return post({ id, part: 0, answer: isSchema(found) })
  const schema = found as AnySchema
  if (question.ask === "accepts") {
    const { values } = question
    for (let part = 0; part < values.length; part += 1) post({ id, part, answer: inSchemaDomain(schema, values[part]) === true })
    return
  }
  const { seeds } = question
  for (let part = 0; part < seeds.length; part += 1) {
    const value: unknown = sampleSchema(schema, { seed: seeds[part]!, count: 1 })[0]
    let sent: { readonly value: unknown } | { readonly refused: string }
    try {
      sent = { value: sendable(value, new OwnMap()) }
    } catch (failure) {
      sent = { refused: messageOf(failure) }
    }
    post({ id, part, answer: sent })
  }
}

/** Answers for ever. Between two questions the thread sleeps, so nothing that the module left behind runs any more: a timer of it cannot end the thread, or keep it from its end. */
function serve(exported: Readonly<Record<string, unknown>>): void {
  post({ loaded: true })
  for (;;) {
    const seen = loadNumber(turn, 0)
    const next = receive(port)
    if (next === undefined) {
      wait(turn, 0, seen)
      continue
    }
    const question = next.message as SchemaQuestion
    try {
      answer(question, exported)
    } catch (failure) {
      post({ id: question.id, why: messageOf(failure) })
    }
  }
}

try {
  const exported = (await import(moduleUrl)) as Record<string, unknown>
  // One turn later: a rejection that nobody took at the top level of the module ends the thread, as it ends a program.
  nextTurn(() => serve(exported))
} catch (failure) {
  post({ loaded: false, why: messageOf(failure) })
}

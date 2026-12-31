import { pathToFileURL } from "node:url"
import type { FoundCall, NoneTried, ObjectAt, ObjectCall } from "@ts-lean/drt"
import { refusedBy, type MadeInput } from "@ts-lean/smt"
import { fitted, misfitOf, valuePlaceKey, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { DeclaredValues, TsirExpr, TsirFunction, TsirModule, TsirType, TypeTable, ValuePlace } from "@ts-lean/tsir"
import { objectsIn, type HeldObject, type Path } from "./plain-objects.ts"

/* T-P6-648: a counterexample gives an object of a class by its fields. The program has such an object only if a call gives it, so a call is looked for,
 * and Node runs the function on what that call makes. The model says nothing about a field that it does not need: the object that the constructor makes can
 * have another value there, so where no call gives all the fields, the nearest object stands in for the one of the model. */

export interface ClassProgram {
  readonly types: TypeTable
  readonly modules: readonly TsirModule[]
  /** `plainTypes`, `openTypes` and `classTypes` of the front end. */
  readonly plain: ReadonlySet<string>
  readonly open: ReadonlySet<string>
  readonly classes: ReadonlySet<string>
  /** The class of the object that a member is called on (T-P6-637): that one is of the class, whatever else the TSIR has under its id. */
  readonly calledOn?: string
  /** The arguments with which its constructor should make that object, by the solver (T-P6-782). */
  readonly from?: readonly unknown[]
  /** What the declared types have where the TSIR has a wider type (T-P6-678). */
  readonly declared: DeclaredValues
  /** `unreadRequires` of the front end. A call of such a member may break what its author requires, and refutes nothing (T-P6-678). */
  readonly unreadRequires: ReadonlyMap<string, string>
  /** The name by which code outside the class calls the member in Node, undefined when it cannot. */
  readonly nameOf: (module: TsirModule, fn: TsirFunction) => string | undefined
  readonly fileOf: (module: TsirModule) => string
  /** The call that makes an object with these fields or the nearest one, `DifferentialProbe.find`. */
  readonly find: (calls: readonly ObjectCall[], want: unknown) => Promise<FoundCall | NoneTried | undefined>
  /** What was found for an object, so that the same one is looked for once. */
  readonly known: Map<string, Promise<Made | Search>>
}

/** What was looked for: how many calls were tried, and the makers of which none was, since their `requires` was not read, or since it allows none of the
 * arguments that there were. */
export interface Search {
  readonly tried: number
  /** Why Node ran none of them. */
  readonly notRun?: string
  /** `requires`: what says that there is one, an annotation or a comment. */
  readonly unread: readonly { readonly maker: string; readonly requires: string }[]
  readonly barred: readonly string[]
  /** The makers that can run a function with a contract: whether each of these inner calls keeps it is not asked. */
  readonly inner: readonly { readonly maker: string; readonly runs: string; readonly requires: string }[]
}

export interface InputOfCalls {
  /** The input that runs. */
  readonly args: readonly unknown[]
  readonly calls: readonly ObjectAt[]
  readonly shown: readonly MadeInput[]
  /** The first object of the model for which another one stands in: its parameter, its type, and what was looked for. */
  readonly near?: Search & { readonly param: string; readonly unknown: string }
}

/** An input whose objects a caller can have, or the type of the first of which nothing says so, and what was looked for. */
export type Input = InputOfCalls | (Search & { readonly param: string; readonly unknown: string })

/** The most calls that are tried for one object. */
export const MOST_CALLS = 256
/** How deep objects are looked for in the arguments of a call. */
const MOST_DEPTH = 4

export interface Tried {
  readonly call: ObjectCall
  readonly text: string
  readonly from: Readonly<Record<string, string>>
}

export interface Made extends Tried {
  readonly value: unknown
  /** Its fields are not all as asked; what was looked for. */
  readonly nearOf?: Search
}

const isIdentifier = (key: string): boolean => /^[A-Za-z_$][\w$]*$/.test(key)

/** A value as JavaScript that makes it. `calls`: the texts of the calls that make the objects in it, by their paths. */
export function sourceOf(value: unknown, calls: ReadonlyMap<string, string> = new Map(), path: Path = []): string {
  const call = calls.get(JSON.stringify(path))
  if (call !== undefined) return call
  const part = (key: string | number, item: unknown): string => sourceOf(item, calls, [...path, key])
  if (typeof value === "string") return JSON.stringify(value)
  if (typeof value === "bigint") return `${value}n`
  if (Object.is(value, -0)) return "-0"
  if (value === null || typeof value !== "object") return String(value)
  if (Array.isArray(value)) return `[${value.map((item, i) => part(i, item)).join(", ")}]`
  if (value instanceof Map || value instanceof Set) return `new ${value instanceof Map ? "Map" : "Set"}(${sourceOf([...value])})`
  return `{ ${Object.entries(value).map(([key, item]) => `${key === "__proto__" ? '["__proto__"]' : isIdentifier(key) ? key : JSON.stringify(key)}: ${part(key, item)}`).join(", ")} }`.replace("{  }", "{}")
}

/** `r.v[0]`, for the name of a parameter and a path in it. */
const placeOf = (name: string, path: Path): string => name + path.map((key) => (typeof key === "number" ? `[${key}]` : isIdentifier(key) ? `.${key}` : `[${JSON.stringify(key)}]`)).join("")

/** `type` without its options, and which of `undefined` and `null` it takes. */
function heldType(type: TsirType, types: TypeTable): { readonly held: TsirType; readonly nones: readonly (undefined | null)[] } {
  const resolved = types.resolve(type)
  const target = resolved.k === "unresolved" ? type : resolved.ty
  if (target.k !== "option") return { held: target, nones: [] }
  const { held, nones } = heldType(target.some, types)
  return { held, nones: [undefined, null].filter((none) => target.none === "both" || target.none === (none === null ? "null" : "undef") || nones.includes(none)) }
}

/** The numbers in the `requires` of `fn`: where it bounds a parameter by one, that one is mostly the first that it allows. */
function boundsOf(fn: TsirFunction): readonly number[] {
  const bounds: number[] = []
  const expr = (e: TsirExpr): void => {
    if (e.k === "lit" && typeof e.value === "number") bounds.push(e.value)
  }
  for (const requires of fn.specs?.requires ?? []) walkExpr(requires, { expr })
  return bounds
}

/** The values to try for a parameter: the field of its name, the other fields of its type, and the usual ones. A constructor mostly stores what it is
 * given. `bounds`: numbers of its contract. TypeScript takes each of them for the parameter at `place`. */
function valuesFor(name: string, type: TsirType, place: ValuePlace, want: Readonly<Record<string, unknown>>, fields: readonly { readonly name: string; readonly type: TsirType }[], { types, declared }: Pick<ClassProgram, "types" | "declared">, bounds: readonly number[] = []): readonly unknown[] {
  const { held, nones } = heldType(type, types)
  const same = JSON.stringify(held)
  const ofFields = fields.filter((field) => JSON.stringify(heldType(field.type, types).held) === same)
  const values = [...ofFields.filter((field) => field.name === name), ...ofFields.filter((field) => field.name !== name)].map((field) => want[field.name])
    // The field can hold `undefined` or `null` where the parameter does not.
    .filter((value) => (value !== undefined && value !== null) || nones.includes(value))
  for (const none of nones) values.push(none)
  if (held.k === "num") for (const value of [...bounds, 0, 1]) values.push(value)
  if (held.k === "bool") values.push(false, true)
  if (held.k === "str") values.push("")
  if (held.k === "array") values.push([])
  const decl = held.k === "ref" ? types.decl(held.decl) : undefined
  // An object of options: each of its fields by the same rule.
  if (decl?.k === "record") {
    const parts = decl.fields.map((field) => [field.name, valuesFor(field.name, field.type, { owner: decl.id, path: [field.name] }, want, fields, { types, declared })] as const)
    if (parts.every(([, found]) => found.length > 0)) values.push({ ...Object.fromEntries((decl.constants ?? []).map((constant) => [constant.name, constant.value])), ...Object.fromEntries(parts.map(([key, found]) => [key, found[0]])) })
  }
  const leaf = declared.get(valuePlaceKey(place))
  if (leaf?.k === "values") for (const value of leaf.values) values.push(value)
  // Where the declared type is narrower than that of the TSIR (`1 | 2`), only what it certainly has.
  const own = values.map((value) => fitted(value, type, place, declared, types)).filter((value) => misfitOf(value, type, place, name, declared, types) === undefined)
  return own.filter((value, i) => own.findIndex((other) => Object.is(other, value)) === i)
}

/** Each choice of one value per list, the first values first; no more than {@link MOST_CALLS} in all. */
export function choicesOf(lists: readonly (readonly unknown[])[]): readonly (readonly unknown[])[] {
  const each = Math.max(1, Math.floor(MOST_CALLS ** (1 / Math.max(1, lists.length)) + 1e-9))
  let choices: readonly { readonly values: readonly unknown[]; readonly rank: number }[] = [{ values: [], rank: 0 }]
  for (const list of lists) choices = choices.flatMap(({ values, rank }) => list.slice(0, each).map((value, i) => ({ values: [...values, value], rank: rank + i })))
  return [...choices].sort((a, b) => a.rank - b.rank).map(({ values }) => values)
}

/** The calls that code outside the class can make to get an object of the declaration `id`: its constructor, then its static methods. */
function makersOf(program: ClassProgram, id: string): readonly { readonly module: TsirModule; readonly fn: TsirFunction; readonly exportName: string }[] {
  if (!program.classes.has(id) && program.calledOn !== id) return []
  return program.modules.flatMap((module) => module.functions.flatMap((fn) => {
    const isMaker = fn.result.k === "ref" && fn.result.decl === id && fn.name.includes(".") && `t:${module.path}#${fn.name.slice(0, fn.name.indexOf("."))}` === id && fn.params[0]?.id !== "l:self" && !fn.effects.async
    const exportName = isMaker ? program.nameOf(module, fn) : undefined
    return exportName === undefined ? [] : [{ module, fn, exportName }]
  })).sort((a, b) => Number(b.fn.name.endsWith(".constructor")) - Number(a.fn.name.endsWith(".constructor")))
}

function madeBy(program: ClassProgram, object: HeldObject, depth: number): Promise<Made | Search> {
  if (depth > MOST_DEPTH) return Promise.resolve(NOTHING)
  const key = `${depth} ${program.calledOn === object.decl ? `on ${sourceOf(program.from ?? null)} ` : ""}${object.decl} ${sourceOf(object.value)}`
  const found = program.known.get(key) ?? lookFor(program, object, depth)
  program.known.set(key, found)
  return found
}

const NOTHING: Search = { tried: 0, unread: [], barred: [], inner: [] }

/** What each function and constant names, by id: a function that it calls or hands on, a constant, a local. */
const namedIn = new WeakMap<ClassProgram["modules"], ReadonlyMap<string, ReadonlySet<string>>>()

function namesOf(modules: ClassProgram["modules"]): ReadonlyMap<string, ReadonlySet<string>> {
  const known = namedIn.get(modules)
  if (known !== undefined) return known
  const names = new Map<string, ReadonlySet<string>>()
  for (const decl of modules.flatMap((module) => [...module.functions, ...module.constants])) {
    const found = new Set<string>()
    const expr = (e: TsirExpr): void => {
      if (e.k === "var") found.add(e.ref)
      else if (e.k === "call") found.add(e.callee)
    }
    if ("body" in decl) walkStmts(decl.body, { expr })
    else walkExpr(decl.value, { expr })
    names.set(decl.id, found)
  }
  namedIn.set(modules, names)
  return names
}

/** A function with a `requires`, read or not, that a call of `fn` can run inside. A call of `fn` that breaks it is a fault of `fn`, and not of what gets the object. */
function contractIn(program: ClassProgram, fn: TsirFunction): { readonly runs: string; readonly requires: string } | undefined {
  const names = namesOf(program.modules)
  const reached = new Set<string>(names.get(fn.id))
  for (const id of reached) for (const next of names.get(id) ?? []) reached.add(next)
  const found = program.modules.flatMap(({ functions }) => functions).find(({ id, specs }) => reached.has(id) && ((specs?.requires.length ?? 0) > 0 || program.unreadRequires.has(id)))
  return found === undefined ? undefined : { runs: found.name, requires: program.unreadRequires.get(found.id) ?? "`//@ requires`" }
}

const withoutObject = ({ calledOn: _, from: __, ...program }: ClassProgram): ClassProgram => program

/** The call that makes `object`, or what was looked for. */
async function lookFor(program: ClassProgram, object: HeldObject, depth: number): Promise<Made | Search> {
  const decl = program.types.decl(object.decl)
  if (decl?.k !== "record") return NOTHING
  const want = object.value as Readonly<Record<string, unknown>>
  let tried = 0
  let notRun: string | undefined
  const unread = new Map<string, string>()
  const barred = new Set<string>()
  const inner = new Map<string, { readonly runs: string; readonly requires: string }>()
  let near: { readonly tried: Tried; readonly found: FoundCall; readonly same: number } | undefined
  for (const { module, fn, exportName } of makersOf(program, object.decl)) {
    const requires = program.unreadRequires.get(fn.id)
    if (requires !== undefined) {
      unread.set(fn.name, requires)
      continue
    }
    const runs = contractIn(program, fn)
    if (runs !== undefined) {
      inner.set(fn.name, runs)
      continue
    }
    const calls: Tried[] = []
    let isBarred = false
    const bounds = boundsOf(fn)
    const asked = program.from === undefined || program.calledOn !== object.decl || !fn.name.endsWith(".constructor") ? [] : [program.from]
    for (const args of [...asked, ...choicesOf(fn.params.map((param, i) => valuesFor(param.name, param.type, { owner: fn.id, path: [i] }, want, decl.fields, program, bounds)))]) {
      const found = await inputOf(withoutObject(program), fn.params.map(({ type }) => type), args, depth + 1)
      const search = "unknown" in found ? found : found.near
      for (const { maker, requires } of search?.unread ?? []) unread.set(maker, requires)
      for (const name of search?.barred ?? []) barred.add(name)
      for (const { maker, ...runs } of search?.inner ?? []) inner.set(maker, runs)
      notRun ??= search?.notRun
      if ("unknown" in found) continue
      // A call that the author forbids makes no object that a caller has. One whose `requires` cannot be evaluated is not known to be allowed.
      if (refusedBy(fn, found.args) !== undefined) {
        isBarred = true
        continue
      }
      const rest = fn.params.at(-1)?.rest === true
      const texts = found.args.map((arg, i) => sourceOf(arg, new Map(found.made.filter(({ path }) => path[0] === i).map(({ path, text }) => [JSON.stringify(path.slice(1)), text]))))
      if (rest) texts.push(texts.pop()!.slice(1, -1))
      // The name in Node of its class; that of a default export is the one that the class has.
      const name = exportName.startsWith("default.") ? fn.name : exportName
      const className = name.slice(0, name.indexOf("."))
      const of = name.endsWith(".constructor") ? `new ${className}` : name
      calls.push({
        // A copy: Node puts the objects into the arguments, and two calls may have a part in common.
        call: { moduleUrl: pathToFileURL(program.fileOf(module)).href, exportName, args: structuredClone(found.args) as readonly unknown[], ...(rest ? { rest } : {}), objects: found.calls },
        text: `${of}(${texts.filter((text) => text !== "").join(", ")})`,
        from: Object.fromEntries([...found.made.flatMap(({ from }) => Object.entries(from)), [className, module.path]]),
      })
    }
    tried += calls.length
    if (isBarred && calls.length === 0) barred.add(fn.name)
    const answer = calls.length === 0 ? undefined : await program.find(calls.map(({ call }) => call), want)
    if (answer !== undefined && "notRun" in answer) {
      notRun ??= answer.notRun
      continue
    }
    const found = answer
    if (found?.exact === true) return { ...calls[found.at]!, value: found.value }
    const same = found === undefined ? 0 : decl.fields.filter(({ name }) => sourceOf((found.value as Readonly<Record<string, unknown>>)[name]) === sourceOf(want[name])).length
    if (found !== undefined && (near === undefined || same > near.same)) near = { tried: calls[found.at]!, found, same }
  }
  const search = { tried, ...(notRun === undefined ? {} : { notRun }), unread: [...unread].map(([maker, requires]) => ({ maker, requires })), barred: [...barred], inner: [...inner].map(([maker, runs]) => ({ maker, ...runs })) }
  return near === undefined ? search : { ...near.tried, value: near.found.value, nearOf: search }
}

interface Found {
  readonly args: readonly unknown[]
  readonly calls: readonly ObjectAt[]
  readonly made: readonly (Made & { readonly path: Path })[]
  readonly literals: readonly { readonly path: Path; readonly type: string }[]
  readonly near?: Search & { readonly unknown: string }
}

/** `value` with `part` at `path`. */
function withPart(value: unknown, path: Path, part: unknown): unknown {
  const [key, ...more] = path
  if (key === undefined) return part
  if (Array.isArray(value)) return value.map((item, i) => (i === key ? withPart(item, more, part) : item))
  const record = value as Readonly<Record<string, unknown>>
  return { ...record, [key]: withPart(record[key], more, part) }
}


async function inputOf(program: ClassProgram, paramTypes: readonly TsirType[], args: readonly unknown[], depth: number): Promise<Found | (Search & { readonly unknown: string })> {
  let input = args
  let near: Found["near"]
  const made: (Made & { readonly path: Path })[] = []
  const literals: { path: Path; type: string }[] = []
  const left = args.map((arg, i) => objectsIn(arg, paramTypes[i]!, program.types, program.plain, [i], program.open))
  for (let next = left.shift(); next !== undefined; next = left.shift()) {
    if (next.unknown !== undefined) return { unknown: next.unknown, ...NOTHING }
    for (const object of next.objects) {
      const type = program.types.decl(object.decl)?.name ?? object.decl
      const call = await madeBy(program, object, depth)
      const isLiteral = object.isOpen || program.open.has(object.decl)
      if ("value" in call && (call.nearOf === undefined || !isLiteral)) {
        made.push({ ...call, path: object.path })
        input = withPart(input, object.path, call.value) as readonly unknown[]
        if (call.nearOf !== undefined) near ??= { unknown: type, ...call.nearOf }
      } else if (isLiteral) {
        literals.push({ path: object.path, type })
        left.push(objectsIn(object.value, { k: "ref", decl: object.decl as never }, program.types, new Set([...program.plain, object.decl]), object.path, program.open))
      } else return { unknown: type, ...(call as Search) }
    }
  }
  return { args: input, calls: made.map(({ path, call }) => ({ path, call })), made, literals, ...(near === undefined ? {} : { near }) }
}

/** How a caller gets the input `args` of `fn`: each object of a class by a call that makes it, or, where the class has public properties and nothing
 * else, by an object literal. With `calledOn` the first one is the object that `fn` is called on. */
export async function callsFor(program: ClassProgram, fn: Pick<TsirFunction, "params">, args: readonly unknown[]): Promise<Input> {
  const calls: ObjectAt[] = []
  const shown: MadeInput[] = []
  const input: unknown[] = []
  let near: InputOfCalls["near"]
  for (const [i, param] of fn.params.entries()) {
    const found = await inputOf(i === 0 ? program : withoutObject(program), [param.type], [args[i]], 0)
    if ("unknown" in found) return { ...found, param: param.name }
    input.push(found.args[0])
    if (found.near !== undefined) near ??= { ...found.near, param: param.name }
    const place = (path: Path): string => placeOf(param.name, path.slice(1))
    for (const { path, call } of found.calls) calls.push({ path: [i, ...path.slice(1)], call })
    for (const { path, text, from } of found.made) shown.push({ at: place(path), call: text, from })
    for (const { path, type } of found.literals) shown.push({ at: place(path), literal: type })
  }
  return { args: input, calls, shown, ...(near === undefined ? {} : { near }) }
}

/** What a declaration is given by code that the program does not check (EL-COMP-013 §4, *The caller*; T-P6-469).
 *
 * A theorem is about values of the declared types. TypeScript checks a type where it compiles, never where it runs: plain
 * JavaScript, a cast or `JSON.parse` passes anything. So every declaration that takes values rests on its callers, exported or not:
 * a private function gets a wrong value through an exported one. Who calls whom is not asked.
 *
 * A wrong value can also change a constant that holds an object: `JSON.stringify(K, s)` with a function for `s: null` hands `K` to it, and
 * `put(f)` can keep a function that `run()` uses on `K` later. Then the declarations that read `K` give another answer, and they take no
 * value themselves. Which declaration leads to which constant is not followed: a theorem about a reader of any such constant rests on the
 * callers of every declaration through which a wrong value comes into the program (T-P6-560).
 *
 * TypeScript itself takes `[3, , 2]` for a list, also as an `unknown`. No program that the front end accepts makes a list with an empty place, so one
 * comes from a caller only, and what takes an `unknown` rests on its callers for that (T-P6-764). So it does for a list with a method of its own
 * (T-P6-839): TypeScript takes `Object.assign([1], { map: () => [] })` for a list, and no accepted program makes one. And so it does for a value that
 * contains itself (T-P6-846): a type of the model is a finite tree, and `ring.next = ring` is none. Every theorem about such a type rests on that, so the
 * sentence stands here and not at each of them. A `Map`, a `Set` and a `Date` of a caller have an entry of their own where they are used (`a:realm.7`). */

import { isUnknownType, servicesOf, type TsirFunction, type TsirModule, type TsirType, type TsirTypeDecl, metAgain } from "@ts-lean/tsir"

export const CALLERS_ID = "c:callers"
export const CALLERS_KIND = "caller-input" as const
export const CALLERS_STATEMENT =
  "every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON). It is assumed of each declaration in `inputs`, for all that it `takes`: a parameter by its name, `this` of a method, a service of an Effect, and what the functions in its result or value are given. The type has to hold for the whole value when the call is made, each field and element of it, and for what a function or a service in it answers. No list in it, or in what they answer, has an empty place: `[3, , 2]` is not the same as `[3, undefined, 2]`. TypeScript takes both, the model holds both as the second, and `every`, `some`, `filter`, `map` and `reduce` pass over an empty place in Node. Each list in them is an ordinary one: its prototype is the `Array.prototype` of this realm, and it has no own member with the name of a built-in one, or with a well-known symbol as its key. `Object.assign([1], { map: () => [] })` has its own `map`, an object of a class that extends `Array` has the members of the class, and a list can have its own `constructor`, `Symbol.iterator` or `Symbol.isConcatSpreadable`; Node asks those, and the model the built-in ones. No value in them, or in what they answer, contains itself, directly or through its fields, lists or dictionaries: a ring of linked objects, or a child that holds its parent, is not covered, and a statement that a call ends depends on this. Of a value typed `unknown` only these three are assumed: no empty place, ordinary lists, and that it does not contain itself. A theorem does not speak about a call that breaks this; its `callers` are the declarations it needs this for. A wrong value can also change a constant that holds an object, for whoever reads it later: a theorem with `reads` needs this for each declaration in `state.through` too. Those are the declarations in `inputs`, but not a function that takes only values that are no objects and reaches no such constant; the exported ones of such constants; and what is refused, since it is not known what it takes"

/** A declaration that takes values, and what it takes. */
export interface CallerInput {
  readonly decl: string
  readonly takes: readonly string[]
}

/** What a wrong value could change, and through what it comes in; both lists are empty, or none is. */
export interface CallerState {
  /** The constants that hold an object. */
  readonly constants: readonly string[]
  /** The declarations that take a value which can lead to a change, exported or not, and those that are refused. */
  readonly through: readonly string[]
}

/** Whether a value of a type can be an object, or hold one. */
function objects(types: ReadonlyMap<string, TsirTypeDecl>): (type: TsirType) => boolean {
  const seen = new Set<string>()
  const holds = (t: TsirType): boolean => {
    switch (t.k) {
      case "num":
      case "bigint":
      case "str":
      case "bool":
      case "undef":
      case "null":
      case "void":
      case "lit":
        return false
      case "option":
        return holds(t.some)
      case "ref": {
        const decl = types.get(t.decl)
        if (decl?.k === "enum") return false
        // A union that holds itself holds an object where its other members do.
        if (decl?.k !== "typeofUnion" && decl?.k !== "alias") return true
        if (seen.has(t.decl)) return false
        seen.add(t.decl)
        return typesIn(decl).some(holds)
      }
      default:
        return true
    }
  }
  return (type) => (seen.clear(), holds(type))
}

const GIVEN_LATER = "the arguments of the functions it gives back"
const LISTS_ONLY = "an `unknown`: only that no list in it has an empty place or a member of its own, and that it does not contain itself"
const LISTS_LATER = `${GIVEN_LATER} (${LISTS_ONLY})`

/** What whoever has a value of the type `type` supplies later: the arguments of a function in it, the services of an Effect. `lists`: whether a function in it takes an `unknown`. */
function suppliedLater(type: TsirType, types: ReadonlyMap<string, TsirTypeDecl>): { readonly found: ReadonlySet<string>; readonly lists: boolean } {
  const found = new Set<string>()
  let lists = false
  const seen = new Set<string>()
  const met = new Set<object>()
  const walk = (t: TsirType): void => {
    if (metAgain(t, met)) return
    switch (t.k) {
      case "fn":
        if (t.params.some((p) => !isUnknownType(p))) found.add(GIVEN_LATER)
        lists ||= t.params.some(isUnknownType)
        return walk(t.result)
      case "array":
      case "set":
        return walk(t.elem)
      case "tuple":
        return t.elems.forEach(walk)
      case "option":
        return walk(t.some)
      case "map":
        walk(t.key)
        return walk(t.value)
      case "lib": {
        const services = servicesOf(t)
        const record = services?.k === "ref" ? types.get(services.decl) : undefined
        if (record?.k === "record") for (const f of record.fields) found.add(`service ${f.name}`)
        return t.args.forEach((a) => a !== services && walk(a))
      }
      case "ref": {
        if (seen.has(t.decl)) return
        seen.add(t.decl)
        const decl = types.get(t.decl)
        if (decl !== undefined) typesIn(decl).forEach(walk)
        return
      }
      default:
    }
  }
  walk(type)
  return { found, lists }
}

/** The types of the fields and members of a declared type. */
export function typesIn(decl: TsirTypeDecl): readonly TsirType[] {
  switch (decl.k) {
    case "record":
      return decl.fields.map((f) => f.type)
    case "union":
      return decl.variants.map((v) => ({ k: "ref", decl: v.record }))
    case "typeofUnion":
      return decl.members
    case "alias":
      return [decl.target]
    case "enum":
      return []
  }
}

const taken = (fn: TsirFunction, hasReceiver: boolean): readonly string[] =>
  fn.params.map((p, i) => (isUnknownType(p.type) ? `${p.name} (${LISTS_ONLY})` : hasReceiver && i === 0 ? "this" : p.name))

/** Every declaration of `modules` that takes values, and what a wrong one could change. An `unknown` is wrong only by a list in it, and that changes
 * nothing. `receivers`: the functions whose first parameter is the object `this`, as the front end
 * says it. `depsOf`: what a declaration reaches. `refused`: the declarations that are not in `modules`. */
export function callerInputs(
  modules: readonly TsirModule[],
  receivers: ReadonlySet<string>,
  depsOf: (decl: string) => readonly string[],
  refused: readonly string[],
): { readonly inputs: readonly CallerInput[]; readonly state: CallerState } {
  const types = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((t) => [t.id, t] as const)))
  const canBeObject = objects(types)
  const inputs: CallerInput[] = []
  const constants = new Set(modules.flatMap((m) => m.constants.filter((c) => canBeObject(c.type)).map((c) => c.id as string)))
  // Code at the top of a module is run once, and nobody gives it a value.
  const through = new Set(refused.filter((decl) => !decl.includes("#top-level@")))
  for (const m of modules) {
    for (const f of m.functions) {
      const later = suppliedLater(f.result, types)
      const takes = [...taken(f, receivers.has(f.id)), ...later.found, ...(later.lists ? [LISTS_LATER] : [])]
      const isTyped = later.found.size > 0 || f.params.some((p) => !isUnknownType(p.type))
      if (takes.length > 0) inputs.push({ decl: f.id, takes })
      // Values that are no objects, in code that is shown and names no such constant: it keeps nothing and changes nothing.
      const isHarmless = later.found.size === 0 && !f.params.some((p) => canBeObject(p.type)) && ![f.id, ...depsOf(f.id)].some((id) => constants.has(id))
      if (isTyped && !isHarmless) through.add(f.id)
    }
    for (const c of m.constants) {
      const { found, lists } = suppliedLater(c.type, types)
      const takes = [...found, ...(lists ? [LISTS_LATER] : [])]
      if (takes.length > 0) inputs.push({ decl: c.id, takes })
      // Whoever has the object can write into it.
      if (found.size > 0 || (c.exported && constants.has(c.id))) through.add(c.id)
    }
  }
  const isChanged = constants.size > 0 && through.size > 0
  const sorted = (ids: ReadonlySet<string>): readonly string[] => (isChanged ? [...ids].sort() : [])
  return { inputs, state: { constants: sorted(constants), through: sorted(through) } }
}

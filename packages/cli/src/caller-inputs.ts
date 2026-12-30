/** What a declaration is given by code that the program does not check (EL-COMP-013 §4, *The caller*; T-P6-469).
 *
 * A theorem is about values of the declared types. TypeScript checks a type where it compiles, never where it runs: plain
 * JavaScript, a cast or `JSON.parse` passes anything. So every declaration that takes values rests on its callers, exported or not:
 * a private function gets a wrong value through an exported one. Who calls whom is not asked.
 *
 * A wrong value can also change a constant that holds an object: `JSON.stringify(K, s)` with a function for `s: null` hands `K` to it, and
 * `put(f)` can keep a function that `run()` uses on `K` later. Then the declarations that read `K` give another answer, and they take no
 * value themselves. Which declaration leads to which constant is not followed: a theorem about a reader of any such constant rests on the
 * callers of every declaration through which a wrong value comes into the program (T-P6-560). */

import { servicesOf } from "@ts-lean/translate"
import { isUnknownType, type TsirFunction, type TsirModule, type TsirType, type TsirTypeDecl, metAgain } from "@ts-lean/tsir"

export const CALLERS_ID = "c:callers"
export const CALLERS_KIND = "caller-input" as const
export const CALLERS_STATEMENT =
  "every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON). It is assumed of each declaration in `inputs`, for all that it `takes`: a parameter by its name, `this` of a method, a service of an Effect, and what the functions in its result or value are given. The type has to hold for the whole value when the call is made, each field and element of it, and for what a function or a service in it answers. A theorem does not speak about a call that breaks this; its `callers` are the declarations it needs this for. A wrong value can also change a constant that holds an object, for whoever reads it later: a theorem with `reads` needs this for each declaration in `state.through` too. Those are the declarations in `inputs`, but not a function that takes only values that are no objects and reaches no such constant; the exported ones of such constants; and what is refused, since it is not known what it takes"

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

/** What whoever has a value of the type `type` supplies later: the arguments of a function in it, the services of an Effect. */
function suppliedLater(type: TsirType, types: ReadonlyMap<string, TsirTypeDecl>): ReadonlySet<string> {
  const found = new Set<string>()
  const seen = new Set<string>()
  const met = new Set<object>()
  const walk = (t: TsirType): void => {
    if (metAgain(t, met)) return
    switch (t.k) {
      case "fn":
        if (t.params.some((p) => !isUnknownType(p))) found.add(GIVEN_LATER)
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
  return found
}

/** The types of the fields and members of a declared type. */
function typesIn(decl: TsirTypeDecl): readonly TsirType[] {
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

function taken(fn: TsirFunction, hasReceiver: boolean): readonly string[] {
  return fn.params.flatMap((p, i) => (isUnknownType(p.type) ? [] : [hasReceiver && i === 0 ? "this" : p.name]))
}

/** Every declaration of `modules` that takes values, and what a wrong one could change. One without parameters, or whose parameters are all
 * `unknown`, takes none: nothing can be wrong there. `receivers`: the functions whose first parameter is the object `this`, as the front end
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
      const takes = [...taken(f, receivers.has(f.id)), ...later]
      if (takes.length > 0) inputs.push({ decl: f.id, takes })
      // Values that are no objects, in code that is shown and names no such constant: it keeps nothing and changes nothing.
      const isHarmless = later.size === 0 && !f.params.some((p) => canBeObject(p.type)) && ![f.id, ...depsOf(f.id)].some((id) => constants.has(id))
      if (takes.length > 0 && !isHarmless) through.add(f.id)
    }
    for (const c of m.constants) {
      const takes = [...suppliedLater(c.type, types)]
      if (takes.length > 0) inputs.push({ decl: c.id, takes })
      // Whoever has the object can write into it.
      if (takes.length > 0 || (c.exported && constants.has(c.id))) through.add(c.id)
    }
  }
  const isChanged = constants.size > 0 && through.size > 0
  const sorted = (ids: ReadonlySet<string>): readonly string[] => (isChanged ? [...ids].sort() : [])
  return { inputs, state: { constants: sorted(constants), through: sorted(through) } }
}

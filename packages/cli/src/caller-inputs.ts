/** What a declaration is given by code that the program does not check (EL-COMP-013 §4, *The caller*; T-P6-469).
 *
 * A theorem is about values of the declared types. TypeScript checks a type where it compiles, never where it runs: plain
 * JavaScript, a cast or `JSON.parse` passes anything. So every declaration that takes values rests on its callers, exported or not:
 * a private function gets a wrong value through an exported one. Who calls whom is not asked. */

import { servicesOf } from "@ts-lean/translate"
import { isUnknownType, type TsirFunction, type TsirModule, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"

export const CALLERS_ID = "c:callers"
export const CALLERS_KIND = "caller-input"
export const CALLERS_STATEMENT =
  "every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON). It is assumed of each declaration in `inputs`, for all that it `takes`: a parameter by its name, `this` of a method, a service of an Effect, and what the functions in its result or value are given. The type has to hold for the whole value when the call is made, each field and element of it, and for what a function or a service in it answers. A theorem does not speak about a call that breaks this; its `callers` are the declarations it needs this for"

/** A declaration that takes values, and what it takes. */
export interface CallerInput {
  readonly decl: string
  readonly takes: readonly string[]
}

const GIVEN_LATER = "the arguments of the functions it gives back"

/** What whoever has a value of the type `type` supplies later: the arguments of a function in it, the services of an Effect. */
function suppliedLater(type: TsirType, types: ReadonlyMap<string, TsirTypeDecl>): ReadonlySet<string> {
  const found = new Set<string>()
  const seen = new Set<string>()
  const walk = (t: TsirType): void => {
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

function taken(fn: TsirFunction): readonly string[] {
  // The front end puts the receiver of a method first, as `self` (`Gate.closed`).
  const isReceiver = (i: number): boolean => i === 0 && fn.params[0]!.name === "self" && fn.name.includes(".")
  return fn.params.flatMap((p, i) => (isUnknownType(p.type) ? [] : [isReceiver(i) ? "this" : p.name]))
}

/** Every declaration of `modules` that takes values. One without parameters, or whose parameters are all `unknown`, takes none:
 * nothing can be wrong there. */
export function callerInputs(modules: readonly TsirModule[]): readonly CallerInput[] {
  const types = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((t) => [t.id, t] as const)))
  const own = (decl: string, params: readonly string[], result: TsirType): CallerInput => ({ decl, takes: [...params, ...suppliedLater(result, types)] })
  return modules
    .flatMap((m) => [...m.functions.map((f) => own(f.id, taken(f), f.result)), ...m.constants.map((c) => own(c.id, [], c.type))])
    .filter((x) => x.takes.length > 0)
}

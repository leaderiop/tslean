import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { fieldValueType, fractionText, isUnknownType, memberKindOf, programTypeTable, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, leanNames } from "../../src/lean-names.ts"
import { projName } from "../../src/names.ts"
import { indexProgram } from "../../src/program.ts"
import { typeText } from "../../src/shapes.ts"
import { tupleTerm } from "../../src/tuple-forms.ts"
import { typeofCtorName } from "../../src/typeof-unions.ts"
import { ctorName } from "../../src/unions.ts"
import { inWords, NotOfItsType, numberTerm, stringTerm, unknownTerm } from "./scalar-terms.ts"

/** T-P6-427: the one printer of the tests that compare Lean with Node. It writes a value of Node as the Lean term of a TSIR
 * type, and two values that the model keeps apart never get one term. A value that is not of the type is an error, never a
 * term: `null` at `T | undefined` would else be `none`, which is Lean's word for `undefined` there, and the test would be green
 * although the two differ. What the model itself does not keep apart (EL-COMP-009 §7.4) has one term here too: a missing key
 * and one that holds `undefined`. `-0` and `0` have two (T-P6-683). */

/** So many elements of a list are written as one Lean list; Lean's elaborator recurses along it, and its code generator too (T-P6-256). */
export const PIECE = 256

const listOf = (items: readonly string[]): string => `[${items.join(", ")}]`
/** The elements of a list of more than {@link PIECE}, in pieces. */
const piecesOf = (items: readonly string[]): readonly string[] => Array.from({ length: Math.ceil(items.length / PIECE) }, (_, i) => listOf(items.slice(i * PIECE, (i + 1) * PIECE)))

export type TermOf = (value: unknown, type: TsirType) => string

export interface PrinterOptions {
  /** The term of a value that only the test knows, a callback above all; `undefined` leaves the value to the printer. */
  readonly given?: (value: unknown, type: TsirType) => string | undefined
  readonly root?: string
  /** For values of any size: gives `term`, a part of the value, a definition of its own, and says its name. After {@link PIECE} numbers and texts each further
   * part of the value is one, and so is each piece of a long list. Lean recurses along the different constants of one definition: about 1250 fractions or
   * 1550 integers are its limit, whatever their size (T-P6-680), and its compiler has so many heartbeats for one (T-P6-768). One value typed `unknown` is
   * not divided. */
  readonly part?: (term: string, type: TsirType) => string
}

/** The definitions for {@link PrinterOptions.part}: a part that is written twice is one. `typeText` writes a type where the definitions stand. */
export function partsOf(typeText: (type: TsirType) => string, name = "tslPart"): { readonly part: (term: string, type: TsirType) => string; readonly text: () => string } {
  const names = new Map<string, string>()
  return {
    part: (term, type) => {
      const says = `${typeText(type)} := ${term}`
      if (!names.has(says)) names.set(says, `${name}_${names.size}`)
      return names.get(says)!
    },
    // A part of a part is asked for first.
    text: () => [...names].map(([says, own]) => `def ${own} : ${says}\n`).join(""),
  }
}

/** The printer of a program: `modules` hold the declarations its types name. */
export function valuePrinter(modules: readonly TsirModule[], options: PrinterOptions = {}): TermOf {
  const types = programTypeTable(modules)
  const names = leanNames(indexProgram(modules), options.root ?? DEFAULT_LEAN_ROOT)

  const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types).map((d) => [d.id, d]))

  /** The numbers and texts that the definition written now holds. */
  let held = 0
  const print = (v: unknown, type: TsirType, at: string): string => {
    const before = held
    const term = termOf(v, type, at)
    // A value that is printed again at a narrower type (an option, a union) counts once.
    if (typeof v === "number" || typeof v === "string") held = before + 1
    else if (isUnknownType(type)) held += term.match(/TsLean\.Js(?:Num|String)\./g)?.length ?? 0
    if (options.part === undefined || held <= PIECE || held - before < 2) return term
    held = before + 1
    return options.part(term, type)
  }

  const termOf = (v: unknown, type: TsirType, at: string): string => {
    const given = options.given?.(v, type)
    if (given !== undefined) return given
    const wrong = (what: string): NotOfItsType => new NotOfItsType(v, what, at)
    const holds = (ok: boolean, what: string): void => {
      if (!ok) throw wrong(what)
    }
    const list = (elem: TsirType): string[] => {
      holds(Array.isArray(v), "array")
      return Array.from(v as unknown[], (x, i) => print(x, elem, `${at}[${i}]`))
    }
    if (isUnknownType(type)) return unknownTerm(v)
    if (isDateValueType(type)) {
      holds(v instanceof Date, "Date")
      const t = (v as Date).getTime()
      return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt (${t}))`
    }
    switch (type.k) {
      case "num":
        holds(typeof v === "number", "number")
        return numberTerm(v as number)
      case "str":
        holds(typeof v === "string", "string")
        return stringTerm(v as string)
      case "bool":
        holds(typeof v === "boolean", "boolean")
        return String(v)
      case "bigint":
        holds(typeof v === "bigint", "bigint")
        return `(${v as bigint} : Int)`
      case "undef":
        holds(v === undefined, "undefined")
        return "()"
      case "null":
        holds(v === null, "null")
        return "()"
      case "void":
        return "TsLean.JsVoid.dropped"
      case "lit":
        holds(Object.is(v, type.value) || (v === 0 && type.value === 0), JSON.stringify(type.value))
        return typeof v === "string" ? stringTerm(v) : typeof v === "number" ? numberTerm(v) : String(v)
      case "array": {
        const before = held
        const items = list(type.elem)
        if (items.length <= PIECE) return listOf(items)
        const pieces = piecesOf(items).map((piece) => options.part?.(piece, type) ?? piece)
        if (options.part !== undefined) held = before + pieces.length
        return `(TsLean.List.ofPieces ${listOf(pieces.map((piece) => `fun _ => ${piece}`))})`
      }
      case "tuple": {
        holds(Array.isArray(v) && v.length === type.elems.length, `a tuple of ${type.elems.length}`)
        const parts = type.elems.map((elem, i) => print((v as unknown[])[i], elem, `${at}[${i}]`))
        return parts.length === 0 ? "()" : tupleTerm(type, parts, decls, (at) => typeText(at, { program: decls, names }))
      }
      case "option":
        if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${print(v, type.some, at)})`
        if (v === (type.none === "undef" ? undefined : null)) return "none"
        // The other nil is of the type only where the payload holds it.
        return `(some ${print(v, type.some, at)})`
      case "map": {
        const plain = type.plain === true
        holds(plain ? typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Map) : v instanceof Map, plain ? "a plain object" : "Map")
        const entries = plain ? Object.entries(v as object) : [...(v as Map<unknown, unknown>)]
        return `(TsLean.JsMap.mk [${entries.map(([k, x]) => `(${keyTerm(k, type.key, at)}, ${print(x, type.value, `${at}[${inWords(k)}]`)})`).join(", ")}])`
      }
      case "set":
        holds(v instanceof Set, "Set")
        return `(TsLean.JsSet.mk [${[...(v as Set<unknown>)].map((x) => keyTerm(x, type.elem, at)).join(", ")}])`
      case "ref": {
        const found = types.resolve(type)
        if (found.k === "type") return print(v, found.ty, at)
        if (found.k === "decl") return declared(v, found.decl, at)
      }
    }
    throw new Error(`no Lean term at ${at}: ${JSON.stringify(type)}`)
  }

  /** A key of a map or a set: the constructor of its own kind, over the value at the key's type. */
  const keyTerm = (k: unknown, type: TsirType, at: string): string => {
    const kind = { string: "str", number: "num", boolean: "bool" }[typeof k as string]
    if (kind === undefined) throw new NotOfItsType(k, "a key", at)
    return `TsLean.JsKey.${kind} ${print(k, type, `a key of ${at}`)}`
  }

  const declared = (v: unknown, decl: TsirTypeDecl, at: string): string => {
    const fields = typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Readonly<Record<string, unknown>>) : undefined
    const wrong = (): NotOfItsType => new NotOfItsType(v, decl.name, at)
    switch (decl.k) {
      case "alias":
        return print(v, decl.target, at)
      case "enum":
        if (typeof v !== "string" || !decl.members.includes(v)) throw wrong()
        return stringTerm(v)
      case "record":
        if (fields === undefined || (decl.constants ?? []).some(({ name, value }) => fields[name] !== value)) throw wrong()
        return `({ ${decl.fields.map((f) => `${projName(f.name)} := ${print(fields[f.name], fieldValueType(f), `${at}.${f.name}`)}`).join(", ")} } : ${names.ref(decl.id, "record")})`
      case "union": {
        const variant = decl.variants.find((each) => each.tag === fields?.[decl.tagField])
        if (variant === undefined) throw wrong()
        return `(${ctorName(names, decl, variant.tag)} ${print(v, { k: "ref", decl: variant.record }, at)})`
      }
      case "typeofUnion": {
        const kindOf = (member: TsirType) => memberKindOf(member, (id) => types.decl(id)?.k)
        const kinds: readonly (string | undefined)[] = Array.isArray(v) || v instanceof Date ? ["object"] : fields !== undefined ? ["record"] : v === null ? [] : [typeof v]
        const member = decl.members.find((m) => kinds.includes(kindOf(m)))
        if (member === undefined) throw wrong()
        return `(${typeofCtorName(names, decl, kindOf(member)!)} ${print(v, member, at)})`
      }
    }
  }
  return (value, type) => {
    held = 0
    return print(value, type, "the value")
  }
}

/** How a run of the model ends, each a pattern of its own: a throw of JavaScript, a failure of the model and no result at all
 * are three different things, and none of them is a value. A failure of the model has its name (T-P6-528). `error` is what is asked of the thrown value `e`. */
export const ENDS = {
  /** `test` is asked of the value `v`. */
  value: (test: string): string => `some (.ok v) => ${test}`,
  throws: (error?: string): string => (error === undefined ? "some (.error (.thrown _)) => true" : `some (.error (.thrown e)) => ${error}`),
  modelFails: (reason: "unsafeNumber" | "nonIntegral" | "unsupported"): string => `some (.error (.model .${reason})) => true`,
  noResult: "none => true",
  /** A row whose program claims what is not so: Node goes on and Lean may stop as it can, but it gives no value. */
  noValue: "some (.ok _) => false | _ => true",
} as const

/** A `#guard` that `call`, a `JsResult`, ends as `end` (one of {@link ENDS}) says. */
export const endGuard = (call: string, end: string): string => `#guard (match (${call}).run with | ${end}${end === ENDS.noValue ? "" : " | _ => false"})`

/** A `#guard` that `call` gives the value that `term` writes. `NaN` is equal to itself here: the model's derived equality. */
export const valueGuard = (call: string, term: string): string => endGuard(call, ENDS.value(`v == (${term} : type_of% v)`))

const captured = valueCodec(typeTable([]))

/** What is asked of the value `e` that Lean throws where Node throws `thrown`: `type` is the function's `throws`. A declared type
 * has its own term. Any other thrown value is a `TsLean.TslValue`, compared by its captured text, and an `Error` is there its name
 * and its message, as the model has it (`TsLean.JsError`), and every fraction is one: an object literal with those two keys has the same word. */
export function thrownTest(thrown: unknown, type: TsirType | null, mod?: TsirModule): string {
  if (type?.k === "ref" && mod !== undefined) return `e == (${leanTerm(thrown, type, mod)} : type_of% e)`
  if (thrown instanceof Error && Object.keys(thrown).length > 0) throw new NotOfItsType(thrown, "an Error of a name and a message", "the thrown value")
  const text = JSON.stringify(toJson(captured.encodeUntyped(thrown instanceof Error ? { name: thrown.name, message: thrown.message } : thrown))).replace(/\{"frac":"([^"]*)"\}/g, (_, decimal: string) => `{"frac":"${fractionText(Number(decimal))}"}`)
  if (!/^[\x20-\x7e]*$/.test(text)) throw new Error(`no Lean text for the thrown value ${text}`)
  return `(TsLean.TslValue.toJson e).compress == ${JSON.stringify(text)}`
}

/** A `#guard` that `call` throws what Node threw: another thrown value is refused, like a value or a failure of the model. */
export const throwGuard = (call: string, thrown: unknown, type: TsirType | null, mod: TsirModule): string => endGuard(call, ENDS.throws(thrownTest(thrown, type, mod)))

const printers = new WeakMap<TsirModule, TermOf>()

/** {@link valuePrinter} of a program of one module. */
export function leanTerm(value: unknown, type: TsirType, mod: TsirModule): string {
  let print = printers.get(mod)
  if (print === undefined) printers.set(mod, (print = valuePrinter([mod])))
  return print(value, type)
}

/** A `#guard` that `call` gives Node's `value` at the result type `type`. The model holds no value of a `void`: there it only returns. */
export const resultGuard = (call: string, value: unknown, type: TsirType, mod: TsirModule): string =>
  type.k === "void" ? endGuard(call, ENDS.value("true")) : valueGuard(call, leanTerm(value, type, mod))

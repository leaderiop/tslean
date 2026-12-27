import type { TsirType } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { arg, declsOf, tyOf } from "../emission.ts"
import { decided, raw } from "../leandoc.ts"
import type { LeanDoc, LeanTest } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberTags } from "../typeof-unions.ts"
import { isBoolType } from "./declared-types.ts"

/* JavaScript `ToBoolean` (ECMA-262 §7.1.2) of a value, as a Lean `Bool` term. */

/** JavaScript `ToBoolean` (ECMA-262 §7.1.2) of the value `term` of `type`, as a
 * Lean `Bool` term (T-P2-41), or undefined when the model has no exact one
 * (an opaque value). A number is falsy exactly when it is `0` (`-0` is the
 * model's `int 0`) or `NaN` — the value-erased `frac` is a finite non-integer,
 * never zero, so it is truthy; a string when it is empty; `undefined`/`null`
 * always; an object, array, map, set or function never; an option when it is
 * absent, else as its payload. The term is pure, so dropping it (a constant
 * answer) loses no effect. */
export function truthiness(term: string, type: TsirType, ctx: DeclarationScope, aliases: ReadonlySet<string> = new Set()): string | undefined {
  switch (type.k) {
    case "bool":
      return term
    case "lit":
      // By the value, as its kind is: the type may be a type predicate's claim (`x is ""`), false of the value (T-P6-191).
      return typeof type.value === "boolean" ? term : truthiness(term, { k: typeof type.value === "number" ? "num" : "str" }, ctx, aliases)
    case "num":
      return `(match ${term} with | TsLean.JsNum.int 0 => false | TsLean.JsNum.nan => false | _ => true)`
    case "str":
      // `t.units` needs the type of `t` before Lean elaborates what it postponed in it (`(o?.a ?? "")`, an untyped
      // projection, T-P6-187): a compound term is the argument of the projection function, which gives it the type.
      return term.startsWith("(") ? `(!(TsLean.JsString.units ${term}).isEmpty)` : `(!${term}.units.isEmpty)`
    case "bigint":
      return `(${term} != 0)`
    case "undef":
    case "null":
    case "void":
      return "false"
    case "array":
    case "tuple":
    case "map":
    case "set":
    case "fn":
      return "true"
    case "opaque":
      // A `Date` is an object, so truthy, an invalid one too (T-P6-57); no other opaque value's truthiness is modelled.
      return isDateValueType(type) ? "true" : undefined
    case "option": {
      // A fresh binder (T-P2-116): a fixed `v` would capture a source `v` the arm's body mentions.
      const payload = ctx.names.fresh("present")
      const some = truthiness(payload, type.some, ctx, aliases)
      if (some === undefined) return undefined
      // `T | null | undefined` (`TsLean.Nilable`, T-P6-56): both nils are falsy, a present value as itself.
      // Either nil is falsy (ECMA-262 §7.1.2): the payload test of `val?`, an `Option.any` like the one-nil option's (T-P2-117).
      if (type.none === "both") return optionTest(`(TsLean.Nilable.val? ${term})`, payload, type.some, some, ctx)
      return optionTest(term, payload, type.some, some, ctx)
    }
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      if (decl === undefined) return undefined
      if (decl.k === "record" || decl.k === "union") return "true"
      if (decl.k === "enum") return truthiness(term, { k: "str" }, ctx, aliases)
      if (decl.k === "typeofUnion") {
        // ToBoolean of the member the value holds (ECMA-262 §7.1.2), one arm per constructor.
        const tags = memberTags(decl, declsOf(ctx))
        const arms: string[] = []
        for (const [i, member] of decl.members.entries()) {
          const truth = truthiness("v", member, ctx, aliases)
          if (truth === undefined) return undefined
          arms.push(`| .${tags[i]} ${/(?<![\w'])v(?![\w'])/.test(truth) ? "v" : "_"} => ${truth}`)
        }
        // The `match` is applied, not bare (T-P6-187): the `Bool` comes from the head of the term, as `optionTest`'s does.
        // Lean postpones an untyped projection in `term` (`_root_.Option.map (fun o => o.a) o`, the chain of `i || !o?.a`)
        // and every `match` on a term that holds one: a bare `match` was then elaborated against the `Prop` of its `if`
        // (`Decidable (match …)` fails), also when `term` is the name of such a value. The arms name no source variable,
        // so the fixed binder captures none (a closed term's, `name-capture.test.ts`).
        return `((fun (x : ${tyOf(type, ctx)}) => match x with ${arms.join(" ")}) ${term})`
      }
      if (aliases.has(type.decl)) return undefined
      return truthiness(term, decl.target, ctx, new Set([...aliases, type.decl]))
    }
    default:
      return undefined
  }
}

/** The truthiness of the option `term`: `false` when it is absent, else `some` (the test of its payload, bound to the
 * fresh `payload`, T-P2-116). It is `_root_.Option.any`, an application whose `Bool` type comes from its head, never a
 * `match` (T-P2-117): a payload test that is a `match` itself (a number's) nested in the `some` arm of an outer `match`
 * was rejected by Lean as an `if` condition after a reassignment of the option (`q := some …` in a `do` block): the
 * `match` came back a `Bool` where the `if` expects a `Prop`, with no coercion inserted (`Application type mismatch`).
 *
 * The binder carries its type, `held`, when `some` reads it (T-P6-182). Untyped, Lean postpones a body that needs the
 * type (`payload.units`, a `match payload`) until it has seen `term`, and with it every term around: the `match` that
 * tests a value holding this one (`if ((s || i) || !b)`, `if (i ? j : !b)`, or either read back from a `const`) was then
 * elaborated against the `Prop` of its `if` and failed `Decidable (match …)`. A test that is a constant (an object is
 * always truthy) needs no type, and gets none: it also holds of a value Lean keeps at a wider type than the read's. */
export function optionTest(term: string, payload: string, held: TsirType, some: string, ctx: DeclarationScope): string {
  const binder = some.includes(payload) ? `(${payload} : ${tyOf(held, ctx)})` : payload
  return `(_root_.Option.any (fun ${binder} => ${some}) ${term})`
}

/** A tested value (`if`, `? :`, a loop test, `!`) as a Lean `Bool`: itself
 * when it is one, else its `ToBoolean`; refused when the model has none. */
export function testDoc(doc: LeanDoc, type: TsirType, ctx: DeclarationScope): LeanTest {
  if (isBoolType(type)) return decided(doc)
  const t = truthiness(arg(doc), type, ctx)
  return t === undefined ? refuse("TSL-E500", `the truthiness of a \`${type.k}\` value is not decided by its static type`) : decided(raw(t))
}

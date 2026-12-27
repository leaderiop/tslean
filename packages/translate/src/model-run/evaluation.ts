import { idName } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { unionOf } from "../unions.ts"
import { judged } from "./claims.ts"
import { NODE_COST } from "./costs.ts"
import { present, receiver, storedType } from "./places.ts"
import { at } from "./run.ts"
import type { Form, Run } from "./run.ts"
import type { Frame, Scope, Value } from "./values.ts"
import type { ConversionOverride } from "../emission.ts"

/** The value of an expression: the evaluation of its kind, what the kernel takes for it, and what is claimed of it. */

/** The value of `e`. `use`: what the consumer says of it, as in the emission (`emission.ts#ConversionOverride`). `held`: it reads the
 * value where it is held (its truthiness, its nils, its `typeof` tag), so an option of a union the checker narrowed stays the
 * option of the declared union. `to`: it takes the value at a type of its own. `listed`: the value is the item of a spread. */
export function ev(run: Run, e: TsirExpr, scope: Scope, fr: Frame, use: ConversionOverride = {}): Value {
  const link = run.link
  if (link?.receiver === e) {
    run.link = undefined
    const value = ev(run, e, scope, fr, use)
    link.held = { value }
    return value
  }
  const place = e.k === "var" ? `reading \`${idName(String(e.ref))}\`` : e.k === "field" ? `reading \`.${e.name}\`` : e.k === "index" ? "the index read" : "the value"
  return judged(run, unjudged(run, e, scope, fr, use), e, scope, use, () => `${place} at ${at(e)} (a value narrowed to a type it does not have)`)
}

/** The value of `e` before what is claimed of it is {@link judged}. */
export function unjudged(run: Run, e: TsirExpr, scope: Scope, fr: Frame, use: ConversionOverride): Value {
  run.spend(NODE_COST)
  // The operands add to what is put off on this value; its own operands' siblings do not.
  const [v, own] = run.apart(() => {
    const answer = evaluated(run, e, scope, fr, use)
    if (e.k !== "var") run.within()
    return answer
  })
  run.note(fr.depth + Math.max(own.deferred, own.unread))
  run.deferred = Math.max(run.deferred, own.deferred)
  run.unread = Math.max(run.unread, own.unread)
  return v
}

/** The value of `e`, by the evaluation of its kind. */
function evaluated(run: Run, e: TsirExpr, scope: Scope, fr: Frame, use: ConversionOverride): Value {
  return (run.evaluators.forms[e.k] as Form<TsirExpr>)(run, e, scope, fr, use)
}

/** The value of `obj`, whose field `name` is read ({@link receiver}): read at the union its place is declared at where `name` is that
 * union's tag (`expr/tag-reads.ts#storedUnionTag`), so a false claim does not fail it: the tag is the stored value's. */
export function tagged(run: Run, obj: TsirExpr, name: string, scope: Scope, fr: Frame): Value {
  const e = receiver(run, obj, name, scope)
  const stored = e.type.k === "option" ? undefined : storedType(run, e, scope)
  const union = stored === undefined ? undefined : unionOf(present(run, stored), run.program.facts.types)
  return ev(run, union?.tagField === name ? { ...e, type: present(run, stored!) } : e, scope, fr, { lands: false })
}

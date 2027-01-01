import type { TsirExpr, Walk } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"
import { ev, values } from "../evaluation.ts"
import { noReference, ReferenceCall } from "../library/call.ts"
import type { ReferenceRow, Undecidable } from "../library/call.ts"
import { REFERENCE } from "../library/table.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { isNil } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** The call of a library form. */

export function* evalLibCall(run: Run, e: Extract<TsirExpr, { readonly k: "libCall" }>, scope: Scope, fr: Frame): Walk<Value> {
  const form: FormId | null = e.form
  if (form === null) throw new Undecided(`the library call \`${e.model}\` (no facade form)`)
  const receiver = e.receiver === null ? undefined : yield* ev(run, e.receiver, scope, fr)
  // `o?.f(x)`: an absent receiver skips the call and its arguments.
  if (e.receiver !== null && isNil(receiver) && run.types.resolve(e.receiver.type).k === "option") return undefined
  const listed = run.unread
  run.unread = 0
  const args = yield* values(run, e.args, scope, fr)
  run.bind()
  // `form` is a `FormId` by its type; a module that skipped the schema may still hold another id, which has no row either.
  const row: ReferenceRow | Undecidable = REFERENCE[form] ?? noReference(form)
  if ("undecidable" in row) throw new Undecided(row.undecidable)
  // A constant the form looks at is evaluated here; another one stays put off.
  if (row.looks === "arguments") run.unread = 0
  if (row.looks !== "receiver") run.deferred = Math.max(run.deferred, listed)
  run.within()
  const call = new ReferenceCall(run, form, receiver, args, fr, at(e), e.type, !("params" in scope.home))
  const v = "answer" in row ? row.answer(call) : yield* row.calls(call)
  run.defer(row.nests)
  return v
}

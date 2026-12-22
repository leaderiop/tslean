// T-P6-16: a type parameter inside the body of an instantiated generic maps through the instantiation's binding.
export type Ok<T> = { status: "valid"; value: T }
export type Aborted = { status: "aborted" }
export type Outcome<T> = Ok<T> | Aborted
export type Handler<T> = { readonly run: (input: T) => number }
export type Picked<T> = T extends string ? { readonly picked: T } : { readonly other: number }

/** A parameter in a field. */
export function okValue(r: Ok<number>): number {
  return r.value
}

/** A parameter in a union member. */
export function outcomeValue(r: Outcome<string>): string {
  return r.status === "valid" ? r.value : ""
}

/** A parameter in a function-type parameter. */
export function handle(h: Handler<boolean>): number {
  const run = h.run
  return run(true)
}

/** A parameter in the true branch of a conditional on it, at a concrete use: the checker instantiates the branch. */
export function picked(p: Picked<"a">): string {
  return p.picked
}

/** In a generic function's body: the instance's binding maps the alias's parameter. */
export function wrap<T>(value: T): Ok<T> {
  const out: Ok<T> = { status: "valid", value }
  return out
}
export function wrapNumber(): number {
  return wrap(1).value
}

/** `NoInfer<T>`, the checker's substitution type over `T`, in a generic function's body: mapped through `T`'s binding
 * (T-P6-65), never through its constraint (`unknown`). */
export function keep<T>(value: T): T {
  const kept: NoInfer<T> = value
  return kept
}
export function keepNumber(): number {
  return keep(3)
}

/** `NoInfer<T>` over a constrained `T extends string`: mapped through `T`'s binding, never through its constraint (`string`). */
export function keepStr<T extends string>(value: T): T {
  const kept: NoInfer<T> = value
  return kept
}
export function keepHi(): string {
  return keepStr("hi")
}

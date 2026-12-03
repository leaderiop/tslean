// T-P2-81: the tag of an optional discriminated union read through `?.` (`u?._tag`, `s?.success` on `U | undefined`).

export type R = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }

/** The probe of the task: a string tag compared with `===`. */
export function pb(u: R | undefined): number {
  return u?._tag === "Ok" ? 1 : 0
}

/** `!==`, the literal on the left. */
export function ne(u: R | undefined): number {
  return "Err" !== u?._tag ? 1 : 0
}

/** Narrowed by the test: `u` is the `Ok` variant (not `undefined`) in the branch. */
export function narrowed(u: R | undefined): number {
  return u?._tag === "Ok" ? u.data : -1
}

/** Narrowed by `if`, the `Err` variant read. */
export function narrowedIf(u: R | undefined): number {
  if (u?._tag === "Err") return u.error.length
  return 100
}

export type S = { success: true; data: number } | { success: false; error: string }

/** A boolean tag compared with `true`. */
export function bt(s: S | undefined): number {
  return s?.success === true ? s.data : -1
}

/** A boolean tag compared with `false`, `!==`. */
export function bf(s: S | undefined): number {
  return s?.success !== false ? 1 : s.error.length
}

/** A boolean tag, the literal on the left. */
export function bl(s: S | undefined): number {
  return true === s?.success ? 1 : 0
}

/** The tag read as a value: absent exactly when `u` is. */
export function absent(u: R | undefined): number {
  return u?._tag === undefined ? 1 : 0
}

/** A receiver that is a call: `mk(n)` is bound before the tag is read, so the read keeps the receiver's bindings. */
function mk(n: number): S | undefined {
  if (n === 1) return { success: true, data: n }
  if (n === 2) return { success: false, error: "e" }
  return undefined
}

/** The boolean tag of a call's result, read through `?.`. */
export function viaCall(n: number): number {
  return mk(n)?.success === true ? 1 : 0
}

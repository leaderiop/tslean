/** T-P6-438: a recursive record whose field an intersection narrows, here and in another module, as in qadi. */
export interface Trace { readonly allowed: boolean; readonly cost: number; readonly children: readonly Trace[] }
export type AllowingTrace = Trace & { readonly allowed: true }
export type DenyingTrace = Trace & { readonly allowed: false }

export function isAllowing(t: Trace): t is AllowingTrace {
  return t.allowed
}

// T-P6-740: whether what a call inside a chain returns may be absent is asked of the signatures of its callee. A read of the checker that
// is lost there must not take an absent value for one that is there.
interface Sum { readonly c: number }
export const summed = (xs: readonly number[] | undefined): number | undefined => xs?.reduce((a: Sum, x) => ({ c: a.c + x }), { c: 0 }).c
export const joined = (xs: readonly string[] | undefined): number | undefined => xs?.join("").length
export const found = (xs: readonly Sum[] | undefined): number | undefined =>
  // @ts-ignore
  xs?.find((x) => x.c > 1).c

// T-FLOW-08: calls through each construction path of `lowerOpaqueCall` whose
// argument is a non-record value handed to a record-typed parameter.
export interface Len { readonly length: number }

/** A modelled (facade) library method. */
export const facadePush = (ls: Len[], xs: ReadonlyArray<number>): Len[] => {
  ls.push(xs)
  return ls
}
export const facadeIncludes = (ls: ReadonlyArray<Len>, xs: ReadonlyArray<number>): boolean => ls.includes(xs)
/** A record through the same call is not a flow. */
export const facadeIncludesRecord = (ls: ReadonlyArray<Len>, l: Len): boolean => ls.includes(l)
/** A modelled row (`Array.prototype.filter`, a facade `libCall`): each array element is handed to a `Len` parameter. */
export const facadeFilter = (xss: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<ReadonlyArray<number>> => xss.filter((l: Len) => l.length > 0)
export const facadeFilterRecord = (ls: ReadonlyArray<Len>): ReadonlyArray<Len> => ls.filter((l: Len) => l.length > 0)

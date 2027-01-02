/* A member `then` of a caller's object (T-P6-844). Node calls one that is a function, and the entry `a:then.<name>.1` excludes it: no case hands in a
 * function there, not even one in the place of a record. Node runs the same bodies. */
type Rec = { readonly id: number }
type Pair = { readonly id: number; readonly then: Rec }

export const field = async (o: Pair): Promise<Pair> => o
export const key = async (d: Readonly<Record<string, Rec>>, k: string): Promise<Readonly<Record<string, Rec>>> => (k === "then" ? d : d)
export const inside = async (o: Pair): Promise<number> => o.then.id
export const plain = (o: Pair): boolean => typeof o.then === "object"

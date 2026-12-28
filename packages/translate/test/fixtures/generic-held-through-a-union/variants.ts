interface Held<T> { readonly k: "held"; readonly box: Box<T> }
interface None { readonly k: "none" }
type Slot<T> = Held<T> | None
interface Box<T> { readonly slot: Slot<T>; readonly value: T }
export const f = (x: Slot<number>): number => 1

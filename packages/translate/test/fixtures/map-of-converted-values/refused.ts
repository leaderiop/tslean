/** T-P6-396: a flow into the entries of the map that loses something, or has no conversion, is refused as elsewhere. */
interface Narrow { readonly z: number }
interface Wide { readonly z: number; readonly s?: string }
interface Len { readonly length: number }

// The records may have a key `s` that their type does not say: Node reads it.
export function excess(from: readonly (readonly [string, Narrow])[]): boolean { return new Map<string, Wide>(from).get("a")?.s === undefined }
export function excessCopy(from: ReadonlyMap<string, Narrow>): boolean { return new Map<string, Wide>(from).get("a")?.s === undefined }
// A list at a record: a spread of it has no `length`.
export function list(from: readonly (readonly [string, readonly number[]])[]): boolean { return { ...new Map<string, Len>(from).get("a") }.length === undefined }
export function listCopy(from: ReadonlyMap<string, readonly number[]>): boolean { return { ...new Map<string, Len>(from).get("a") }.length === undefined }
// The map is another one, and its records are the same: a write of one is seen in both.
interface Cell { z: number }
interface Cell2 { z: number }
export function shared(): number { const c: Cell = { z: 1 }; const from: readonly (readonly [string, Cell])[] = [["a", c]]; const m = new Map<string, Cell2>(from); c.z = 5; return m.get("a")?.z ?? 90 }

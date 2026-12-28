// The rows of T-P6-427 that read a member under the key that a false predicate gives: nobody knows such a key.
const ls: readonly ("a" | "b")[] = ["b", "a"]
function found(): "a" | undefined { return ls.find((x): x is "a" => x === "b") }
const nums: readonly (1 | 2)[] = [2, 1]
export function rec(): number { const m: { readonly a: number } = { a: 1 }; const r = found(); return r === undefined ? 0 : m[r] }
export function numIdx(): number { const t = [10, 20, 30] as const; const r = nums.find((x): x is 1 => x === 2); return r === undefined ? 0 : t[r] }
export function numTuple(): boolean { const t = [10, 20, 30] as const; const r = nums.find((x): x is 1 => x === 2); return r !== undefined && t[r] === 20 }
export function recKey(): number { const l: ("a" | "b")[] = ["b"]; const o: Record<"a" | "b", number> = { a: 1, b: 2 }; const r = l.find((x): x is "a" => x === "b"); return r === undefined ? 0 : o[r] }

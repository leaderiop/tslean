/** T-P6-132: the assertion that removes both nils, `x!` and `x as T` on a `T | null | undefined`. */

export type N = number | null | undefined
export type Shape = { readonly _tag: "Circle"; readonly r: number } | { readonly _tag: "Square"; readonly s: number }
export interface Rule { readonly name: string; readonly n: number }
export interface Noted { readonly name: string; readonly n: number; readonly note: string }
export interface Holder { readonly v: number | null | undefined }

// A parameter, plain and through an alias.
export function bangVar(x: number | null | undefined): number { return x! }
export function castVar(x: number | null | undefined): number { return x as number }
export function bangAlias(x: N): number { return x! + 1 }
export function castNonNullable(x: N): number { return x as NonNullable<N> }

// A program call.
function give(x: number | null | undefined): number | null | undefined { return x }
export function bangCall(x: number | null | undefined): number { return give(x)! + 1 }
export function castCall(x: number | null | undefined): number { return (give(x) as number) + 1 }

// A library call whose element holds one nil, and external calls.
export function bangGet(m: Map<string, number | null>, k: string): number { return m.get(k)! }
export function castGet(m: Map<string, number | null>, k: string): number { return m.get(k) as number }
export function bangAt(xs: readonly N[], i: number): number { return xs.at(i)! }
export function castAt(xs: readonly N[], i: number): number { return xs.at(i) as number }

// A field, a tuple member.
export function bangField(h: Holder): number { return h.v! }
export function bangMember(t: readonly [string, N]): number { return t[1]! }

// The payload is a receiver, and is bound to a local.
export function bangReceiver(r: Rule | null | undefined): string { return r!.name }
export function bangList(xs: readonly number[] | null | undefined): number { return xs!.length }
export function bangLocal(x: N): number { const v = x!; return v + v }
export function bangArm(x: N, c: boolean): number { return c ? x! : 0 }
export function bangEach(xs: readonly N[]): number[] { return xs.map((x) => x!) }

// The payload converts: into an option of either nil, into a record that keeps fewer fields.
export function bangWidened(x: N): number | undefined { return x! }
export function castRebuilt(r: Noted | null | undefined): Rule { return r as Rule }

// A projection follows: a union arm, a member of a primitive union.
export function bangUnion(s: Shape | null | undefined): string { return s!._tag }
export function castUnion(s: Shape | null | undefined): Shape { return s as Shape }
export function castArm(s: Shape | null | undefined): number { return (s as Extract<Shape, { readonly _tag: "Circle" }>).r }
export function castInline(s: Shape | null | undefined): number { return (s as { readonly _tag: "Circle"; readonly r: number }).r }
export function castPrimitive(v: string | number | null | undefined): string { return v as string }

// Controls: one nil only.
export function onlyUndefined(x: number | undefined): number { return x! }
export function onlyNull(x: number | null): number { return x as number }

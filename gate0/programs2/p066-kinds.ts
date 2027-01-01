// typeof and isArray where the type seems to settle it
export function fnKind(f: () => number): string { return typeof f }
export function dateKind(d: Date): string { return typeof d }
export function listKind(l: readonly number[]): string { return typeof l + String(Array.isArray(l)) }
export function objKind(o: object): string { return typeof o }
export function objList(o: object): boolean { return Array.isArray(o) }
export function anyKind(o: {}): string { return typeof o }
export function anyText(o: {}): boolean { return typeof o === "string" }
export function runs(): string { return [objKind({}), objKind([]), objKind(() => 1), objList([1]), anyKind("a"), anyKind(1), anyText("a"), anyKind([]), objList(new Date(0))].join() }
export function run2(): string { return objKind(() => 1) + objKind([1]) + String(objList([1])) + anyKind("a") + String(anyText("b")) }
export function litKinds(): string { return typeof [] + typeof null + typeof undefined + typeof (() => 1) + typeof new Date(0) + typeof 1n + typeof "" }
export function unionKind(x: string | readonly number[] | undefined): string { return typeof x + String(Array.isArray(x)) }
export function mapKind(m: ReadonlyMap<string, number>): string { return typeof m + String(Array.isArray(m)) }
export function tupleKind(t: readonly [number, string]): string { return typeof t + String(Array.isArray(t)) }

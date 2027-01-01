// an instance of a class where an interface is asked
interface Shape { readonly name: string; readonly area: () => number }
class Square { readonly name = "sq"; readonly side: number; constructor(s: number) { this.side = s } area(): number { return this.side * this.side } }
class Tag { readonly id: number; constructor(id: number) { this.id = id } toString(): string { return `#${this.id}` } toJSON(): string { return "J" } }
interface HasId { readonly id: number }
const asId = (t: HasId): HasId => t
export function keys(): string { return Object.keys(new Square(2)).join() }
export function json(): string { return JSON.stringify(new Square(2)) }
export function jsonTag(): string { return JSON.stringify(new Tag(1)) }
export function jsonTagAs(): string { return JSON.stringify(asId(new Tag(1))) }
export function jsonIn(): string { const o: { readonly t: HasId } = { t: new Tag(1) }; return JSON.stringify(o) }
export function spreadTag(): string { return JSON.stringify({ ...new Tag(1) }) }
export function viaShape(s: Shape): number { return s.area() }
export function run(): number { return viaShape(new Square(3)) }
export function text(): string { return `${new Tag(4)}` }
export function inst(x: HasId): boolean { return x instanceof Tag }
export function runInst(): string { return `${inst(new Tag(1))} ${inst({ id: 1 })}` }
export function plainTag(): string { const t: Tag = { id: 3, toString: () => "fake", toJSON: () => "F" }; return `${t instanceof Tag} ${t.toString()}` }
export function ctor(): boolean { const t = new Tag(1); return "id" in t }
export function unknownJson(x: unknown): string { return JSON.stringify(x) ?? "none" }
export function runUnknown(): string { return unknownJson(new Tag(1)) }

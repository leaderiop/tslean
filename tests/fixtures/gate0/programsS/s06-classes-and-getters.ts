/** ECMA-262 15.7, 10.2.1.3, 13.3.7: when a field gets its value, which method is found, and how often a getter runs. */
class Base { readonly log: string[] = []; n = this.start(); constructor() { this.log.push(`base ${this.n}`) } start(): number { return 1 } who(): string { return "base" } greet(): string { return `I am ${this.who()}` } }
class Derived extends Base { m = 5; override n = this.m + 1; constructor() { super(); this.log.push(`derived ${this.n} ${this.m}`) } override who(): string { return `derived of ${super.who()}` } }
export function fieldsInOrder(): string { const d = new Derived(); return `${d.log.join("; ")} ${d.greet()}` }
class Late extends Base { k = 3; override start(): number { return this.k === undefined ? -1 : this.k } }
export function methodBeforeField(): string { const l = new Late(); return `${l.n} ${l.k} ${l.log.join()}` }
class Counter { #n = 0; get next(): number { return ++this.#n } get same(): number { return this.#n } set same(v: number) { this.#n = v * 2 } static made = 0; static make(): Counter { Counter.made++; return new Counter() } has(o: object): boolean { return #n in o } }
export function getterRuns(): string { const c = new Counter(); const a = c.next + c.next * 10; return `${a} ${c.same} ${c.next === c.next}` }
export function setterRuns(): string { const c = new Counter(); c.same = 5; c.same += 1; c.same++; return String(c.same) }
export function setterValue(): string { const c = new Counter(); const r = (c.same = 5); return `${r} ${c.same}` }
export function staticCount(): string { const before = Counter.made; Counter.make(); Counter.make(); return String(Counter.made - before) }
export function privateIn(): string { const c = new Counter(); return `${c.has(c)} ${c.has({})}` }
class Shape { constructor(readonly w: number, readonly h: number = w) {} get area(): number { return this.w * this.h } scaled(k: number): Shape { return new Shape(this.w * k, this.h * k) } toString(): string { return `${this.w}x${this.h}` } }
class Square extends Shape { constructor(s: number) { super(s) } override scaled(k: number): Square { return new Square(this.w * k) } get [Symbol.toStringTag](): string { return "Sq" } }
export function shapes(n: number): string { const xs: Shape[] = [new Shape(n, 2), new Square(n)]; return xs.map((s) => `${s} ${s.scaled(2).area} ${s instanceof Square}`).join("|") }
export function toTextInTemplate(n: number): string { const s = new Shape(n); return `${s}` + s + [s, s].join("/") + String(s) }
class Money { constructor(readonly cents: number) {} valueOf(): number { return this.cents } toJSON(): string { return `$${this.cents}` } }
export function valueInCompare(a: number, b: number): string { const x = new Money(a), y = new Money(b); return `${x < y} ${x > y} ${x === y} ${JSON.stringify({ x, y: [y] })}` }
export function literalGetter(): string { let n = 0; const o = { get v(): number { return ++n }, w: 1 }; const p = { ...o }; const q = { ...o }; return `${p.v} ${q.v} ${p.v} ${o.v} ${n}` }
export function destructuredGetter(): string { let n = 0; const o = { get v(): number { return ++n } }; const { v, v: u } = o; return `${v} ${u} ${n}` }
export function methodTaken(): string { const o = { k: 2, f: (n: number): number => n * 2, g(n: number): number { return n * this.k } }; const { f } = o; return `${f(3)} ${o.g(4)} ${[1, 2].map(o.f).join()}` }
export function nameOf(): string { const f = (): number => 1; const o = { g: (): number => 2, h(): number { return 3 } }; return `${f.name} ${o.g.name} ${o.h.name} ${((): number => 1).name}| ${Base.name} ${new Derived().constructor.name}` }
export function lengthOf(): string { const f = (a: number, b = 1, c?: number): number => a + b + (c ?? 0); const g = (...xs: number[]): number => xs.length; return `${f.length} ${g.length} ${((a: number, b: number): number => a + b).length}` }
class Stack<T> { private items: T[] = []; push(x: T): this { this.items.push(x); return this } pop(): T | undefined { return this.items.pop() } get size(): number { return this.items.length } *[Symbol.iterator](): Generator<T> { for (let i = this.items.length - 1; i >= 0; i--) yield this.items[i]! } }
export function stacked(xs: readonly number[]): string { const s = new Stack<number>(); for (const x of xs) s.push(x).push(-x); s.pop(); return `${[...s].join()} ${s.size} ${Math.max(0, ...s)}` }

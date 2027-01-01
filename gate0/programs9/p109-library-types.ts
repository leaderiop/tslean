// library functions whose declared result type is not what they give
const kind = (x: readonly number[] | undefined): string => typeof x
const kindL = (x: readonly number[] | undefined): string => String(Array.isArray(x))
export function concat1(): string { const a: number[][] = [[1]]; const b = a.concat([[2]], [3]); return b.map((x) => typeof x).join() }
export function concat2(): string { const a: number[][] = [[1]]; const one: number[] = [3]; return kind(a.concat([one], one)[2]) }
export function concat3(): string { const a: number[][] = []; const one: number[] = [3]; const b = a.concat(one); return kindL(b[0]) }
export function concatP(a: readonly (readonly number[])[], one: readonly number[]): number { const b = a.concat([one], one); return b.length }
export function concatS(): string { const a: string[] = ["x"]; return a.concat("yz", ["w"]).join("|") }
export function flatM1(): string { const b: readonly number[][] = [1, 2].flatMap<number[]>((x) => [x]); return b.map((x) => typeof x).join() }
export function flatM2(): number { const b = [1, 2].flatMap<number[]>((x) => [x, x]); return b.length }
export function flatM3(): string { const b = [1].flatMap<readonly number[]>((x) => [[x]]); return kind(b[0]) }
export function flat1(): string { const a: readonly (number | readonly number[])[] = [1, [2, 3]]; return String(a.flat().length) }
export function flat2(): string { const a: readonly (readonly (readonly number[])[])[] = [[[1], [2, 3]]]; return a.flat().map((x) => typeof x).join() + String(a.flat(2).length) }
export function flat0(): number { const a: readonly (readonly number[])[] = [[1, 2], [3]]; return a.flat(0).length }
export function from1(): string { const a = Array.from({ length: 2 }); return a.map((x) => typeof x).join() }
export function from2(): string { const a: number[] = Array.from({ length: 2, 0: 5 }); return typeof a[1] }
export function of1(): string { const a = Array.of<number | undefined>(undefined); return typeof a[0] + String(a.length) }
export function filt(): string { const a: (number | undefined)[] = [1, undefined]; const b = a.filter((x) => x !== undefined); return b.map((x) => typeof x).join() }
export function filtW(): string { const a: (number | undefined)[] = [1, undefined]; const b = a.filter((x): x is number => true); return b.map((x) => typeof x).join() }
export function redL(): string { const r = [[1], [2]].reduce((a, b) => a.concat(b)); return r.join() + typeof r[0] }
export function redI(): string { const r = [1, 2].reduce<string>((a, b) => a + b, ""); return r }
export function splitL(s: string): string { const [a, b] = s.split(",", 1); return typeof a + typeof b }
export function fromEnt(): string { const o = Object.fromEntries([["a", 1], ["a", 2], ["b", 3]]); return Object.entries(o).map(([k, v]) => `${k}${v}`).join() }
export function fromEntM(m: ReadonlyMap<string, number>): number { return Object.keys(Object.fromEntries(m)).length - m.size }
export function atU(xs: readonly number[]): string { return typeof xs.at(-1) + typeof xs.at(0) }
export function findU(xs: readonly (number | undefined)[]): string { return typeof xs.find((x) => x === undefined) }
export function popU(): string { const a: (number | undefined)[] = [undefined]; return String(a.pop() === undefined) }
export function incl(xs: readonly number[]): boolean { return xs.includes(NaN) }
export function minE(): string { return `${Math.min(...([0].slice(1)))}` }
export function mapK(): string { const m = new Map<number, string>([[0, "z"], [-0, "n"], [NaN, "q"], [NaN, "r"]]); return `${m.size}${m.get(0)}${m.get(NaN)}` }
export function joinNest(): string { const a: readonly (readonly (number | null)[])[] = [[1, null], [], [null]]; return a.join(";") }
export function toStrL(): string { const a: readonly (readonly number[])[] = [[1, 2], [3]]; return `${a.toString()}` }

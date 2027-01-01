// lists with empty places, without a cast
export function arr(n: number): string { const a = new Array<number>(3); return typeof a[0] + a.length }
export function arr2(): number { return new Array<number>(3).map(() => 1).filter((x) => x === 1).length }
export function arr3(): string { return [...new Array<number>(2)].map((x) => `${x}`).join() }
export function fill(): number { return new Array<number>(3).fill(1).length }
export function from(): number { return Array.from({ length: 3 }, (_, i) => i).length }
export function from2(): string { return Array.from({ length: 2 }, (_, i) => i * 2).join() }
export function fromS(s: string): number { return Array.from(s).length }
export function grow(): string { const a: number[] = [1]; a[3] = 4; return `${a.length} ${a[1]}` }
export function grow2(): number { const a: number[] = []; a[2] = 1; let n = 0; a.forEach(() => { n++ }); return n }
export function len(): string { const a = [1, 2]; a.length = 3; return typeof a[2] }
export function lit(): number { const a = [1, , 2]; return a.map(() => 1).filter((x) => x === 1).length + a.length }
export function litSome(): boolean { return [1, , 2].some((x) => x === undefined) }
export function litEvery(): boolean { return [, ,].every(() => false) }
export function litUndef(): boolean { return [undefined, undefined].every(() => false) }
export function of(): string { return Array.of(7).join() + Array.of(1, 2).length }
export function del(): number { return [1, 2, 3].toSpliced(0, 1).length }
export function redE(xs: readonly number[]): string { try { return `${xs.reduce((a, b) => a + b)}` } catch { return "threw" } }

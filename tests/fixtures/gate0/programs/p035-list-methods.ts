export function sp(xs: readonly number[], a: number, n: number): string { const c = [...xs]; const r = c.splice(a, n, 7, 8); return `${JSON.stringify(c)} ${JSON.stringify(r)}` }
export function sp1(xs: readonly number[], a: number): string { const c = [...xs]; const r = c.splice(a); return `${JSON.stringify(c)} ${JSON.stringify(r)}` }
export function sl(xs: readonly number[], a: number, b: number): readonly number[] { return xs.slice(a, b) }
export function at(xs: readonly number[], i: number): string { return `${xs.at(i)} ${xs[i]}` }
export function io(xs: readonly number[], x: number): string { return `${xs.indexOf(x)} ${xs.lastIndexOf(x)} ${xs.includes(x)} ${xs.indexOf(x, -1)}` }
export function un(xs: readonly number[]): string { const c = [...xs]; const n = c.unshift(1, 2); const m = c.push(3, 4); return `${n} ${m} ${JSON.stringify(c)}` }
export function popShift(xs: readonly number[]): string { const c = [...xs]; return `${c.pop()} ${c.shift()} ${c.length}` }
export function cat(xs: readonly number[], ys: readonly (readonly number[])[]): number { return xs.concat(...ys, 5).length }
export function flat(ys: readonly (number | readonly number[])[]): readonly number[] { return ys.flat() }
export function fm(xs: readonly number[]): readonly number[] { return xs.flatMap((x) => (x > 1 ? [x, x] : [])) }
export function wi(xs: readonly number[], i: number): string { try { return JSON.stringify(xs.with(i, 0)) } catch (e) { return e instanceof RangeError ? "range" : "other" } }
export function rev(xs: readonly number[]): string { const c = [...xs]; const r = c.reverse(); r.push(1); return `${JSON.stringify(c)} ${JSON.stringify(xs.toReversed())}` }
export function red(xs: readonly number[]): string { try { return String(xs.reduce((a, b) => a - b)) } catch (e) { return e instanceof TypeError ? "type" : "other" } }
export function redr(xs: readonly string[]): string { return xs.reduceRight((a, b, i) => a + b + i, "") }
export function fill(xs: readonly number[], a: number, b: number): readonly number[] { return [...xs].fill(0, a, b) }
export function every(xs: readonly number[]): string { return `${xs.every((x) => x > 0)} ${xs.some((x) => x > 0)} ${xs.findIndex((x) => x > 1)} ${xs.findLast((x) => x > 1)} ${xs.findLastIndex((x) => x > 1)}` }
export function trunc(xs: readonly number[], n: number): string { const c = [...xs]; c.length = n; return `${c.length} ${c[n - 1]}` }
export function past(xs: readonly number[]): string { const c = [...xs]; c[c.length + 1] = 5; return `${c.length} ${c.includes(5)} ${c.indexOf(5)}` }
export function made(n: number): string { const a = new Array<number>(n); return `${a.length} ${a[0]}` }
export function of(n: number): number { return Array.of(n).length }
export function from(n: number): readonly number[] { return Array.from({ length: n }, (_, i) => i * i) }
export function ks(xs: readonly string[]): string { return [...xs.keys()].join() + [...xs.entries()].map(([i, v]) => `${i}${v}`).join() }

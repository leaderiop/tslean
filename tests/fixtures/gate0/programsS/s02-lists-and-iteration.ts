/** ECMA-262 23.1.3, 7.4, 14.7.5: what a loop sees of a change to its list, where a callback stops, and what becomes of a place that is not there. */
export function forOfSeesPush(): string { const xs = [1, 2]; const out: number[] = []; for (const x of xs) { out.push(x); if (x < 3) xs.push(x + 2) } return out.join() }
export function forOfSeesRemoval(): string { const xs = [1, 2, 3, 4]; const out: number[] = []; for (const x of xs) { out.push(x); if (x === 1) xs.shift() } return out.join() }
export function forEachFixedEnd(): string { const xs = [1, 2]; const out: number[] = []; xs.forEach((x) => { out.push(x); xs.push(x) }); return `${out.join()} ${xs.length}` }
export function forEachRemoval(): string { const xs = [1, 2, 3, 4]; const out: number[] = []; xs.forEach((x, i) => { out.push(x); if (i === 1) xs.pop() }); return out.join() }
export function mapWithChange(): string { const xs = [1, 2, 3]; const ys = xs.map((x, i) => { if (i === 0) xs[2] = 9; return x * 2 }); return ys.join() }
export function mapWithRemoval(): string { const xs = [1, 2, 3]; const ys = xs.map((x, i) => { if (i === 0) xs.length = 2; return x }); return `${ys.length} ${ys.join()} ${2 in ys}` }
export function filterWithChange(): string { const xs = [1, 2, 3, 4]; return xs.filter((x, i) => { xs[i + 1] = 0; return x > 0 }).join() }
export function thirdArgument(xs: readonly number[]): number { return xs.reduce((a, x, i, all) => a + x * (all.length - i), 0) }
export function reduceRight(xs: readonly number[]): string { return xs.reduceRight((a, x, i) => `${a}|${i}:${x}`, "") }
export function reduceEmpty(xs: readonly number[]): number { return xs.reduce((a, x) => a - x) }
export function innerListOfFill(): string { const xs = new Array<number[]>(3).fill([]); xs[0]!.push(1); return JSON.stringify(xs) }
export function innerListOfFrom(): string { const xs = Array.from({ length: 3 }, (): number[] => []); xs[0]!.push(1); return JSON.stringify(xs) }
export function sharedRow(): string { const row = [0, 0]; const g = [row, row, [...row]]; g[0]![1] = 5; return JSON.stringify(g) }
export function aliasSort(): string { const xs = [3, 1, 2]; const ys = xs.sort((a, b) => a - b); ys.push(0); return `${xs.join()} ${xs === ys}` }
export function aliasReverse(): string { const xs = [1, 2, 3]; const ys = xs.reverse(); ys[0] = 9; return xs.join() }
export function sortNaN(xs: readonly number[]): string { return [...xs].sort((a, b) => a - b).join() }
export function sortDefault(xs: readonly number[]): string { return [...xs].sort().join() }
export function sortUndefined(): string { const xs: (number | undefined)[] = [3, undefined, 1, undefined, 2]; return JSON.stringify(xs.sort((a, b) => (b ?? 0) - (a ?? 0))) }
export function sortBooleans(xs: readonly number[]): string { return xs.toSorted((a, b) => Number(a > b)).join() }
export function joinNothing(): string { return [1, null, undefined, "", [2, [null, 3]], -0].join("-") }
export function textOfLists(): string { return `${[1, [2, 3], []]}|${[null]}|${[undefined, 1]}|${String([])}` }
export function includesNaN(xs: readonly number[], n: number): string { return `${xs.includes(n)} ${xs.indexOf(n)} ${xs.lastIndexOf(n)} ${xs.findIndex((x) => x === n)}` }
export function fromEnd(xs: readonly number[], n: number): string { return `${xs.at(n)} ${xs.slice(n).join()} ${xs.slice(0, n).join()} ${xs.indexOf(1, n)} ${xs.lastIndexOf(1, n)} ${xs.includes(1, n)}` }
export function spliced(n: number, m: number): string { const xs = [1, 2, 3, 4]; const cut = xs.splice(n, m, 9, 8); return `${cut.join()}|${xs.join()}` }
export function splicedOne(n: number): string { const xs = [1, 2, 3, 4]; const cut = xs.splice(n); return `${cut.join()}|${xs.join()}` }
export function copied(a: number, b: number, c: number): string { return [1, 2, 3, 4, 5].copyWithin(a, b, c).join() }
export function filled(a: number, b: number): string { return [1, 2, 3, 4].fill(0, a, b).join() }
export function withAt(n: number): string { try { return [1, 2, 3].with(n, 9).join() } catch (e) { return e instanceof RangeError ? "range" : "other" } }
export function flatDeep(n: number): string { return JSON.stringify([1, [2, [3, [4]]]].flat(n)) }
export function lengthCut(n: number): string { const xs = [1, 2, 3]; try { xs.length = n } catch (e) { return e instanceof RangeError ? "range" : "other" } return `${xs.length} ${xs.join()}` }
export function letterOfText(s: string): string { const [a, b = "-"] = s; return `${a}|${b}|${s[0]}|${[...s].length}|${Array.from(s).length}|${s.length}` }
export function restOfText(s: string): string { const [, ...r] = s; return r.join("+") }
export function entriesOf(xs: readonly number[]): string { let t = ""; for (const [i, x] of xs.entries()) t += `${i}=${x};`; return t + [...xs.keys()].join() }
export function unshiftMany(): string { const xs = [3]; const n = xs.unshift(1, 2, xs.length); return `${n} ${xs.join()}` }
export function nestedBreak(xs: readonly number[]): string { const out: number[] = []; rows: for (const x of xs) { for (let j = 0; ; j++) { if (j > x) continue rows; if (j === 3) break rows; out.push(x * 10 + j) } } return out.join() }
export function concatNested(): string { return JSON.stringify([1].concat([2, 3], 4)) }
export function findLastOf(xs: readonly number[]): string { return `${xs.findLast((x) => x < 3)} ${xs.findLastIndex((x) => x < 3)}` }
export function everyEmpty(): string { const e: number[] = []; return `${e.every((x) => x > 0)} ${e.some((x) => x > 0)} ${Math.max(...e)} ${Math.min(...e)} ${e.at(0)} ${e.pop()} ${e.join()}|` }
export function sortedText(xs: readonly string[]): string { return [...xs].sort().join() }

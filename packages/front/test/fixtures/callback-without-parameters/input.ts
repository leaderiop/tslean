/** T-P6-261: calls of list methods with a function that declares fewer parameters than the method passes. Each function is on one line. */

const one = (): number => 1

// In a form of the call: the element is not read, or only the first of two arguments is.
export function map(ns: readonly number[]): readonly number[] { return ns.map(() => 1) }
export function filter(ns: readonly number[]): readonly number[] { return ns.filter(() => true) }
export function find(ns: readonly number[]): number | undefined { return ns.find(() => true) }
export function some(ns: readonly number[]): boolean { return ns.some(() => true) }
export function every(ns: readonly number[]): boolean { return ns.every(() => true) }
export function reduce(ns: readonly number[]): number { return ns.reduce(() => 1, 0) }
export function reduceOne(ns: readonly number[]): number { return ns.reduce((total) => total + 1, 0) }
export function sort(ns: readonly number[]): readonly number[] { return [...ns].sort(() => 0) }
export function sortOne(ns: readonly number[]): readonly number[] { return [...ns].sort((a) => a) }
export function sortRest(ns: readonly number[]): readonly number[] { return [...ns].sort((...pair: readonly number[]) => pair.length) }
export function toSorted(ns: readonly number[]): readonly number[] { return ns.toSorted(() => 0) }
export function named(ns: readonly number[]): readonly number[] { return ns.map(one) }
export function expression(ns: readonly number[]): readonly number[] { return ns.map(function () { return 1 }) }
export function byDefault(ns: readonly number[]): readonly number[] { return ns.map((n = 1) => n) }
export function held(x: unknown, ns: readonly number[]): readonly { readonly v: unknown }[] { return ns.map(() => ({ v: x })) }

// A function of the caller may read what its type does not show.
export function givenMap(ns: readonly number[], g: () => number): readonly number[] { return ns.map(g) }
export function givenReduce(ns: readonly number[], g: () => number): number { return ns.reduce(g, 0) }
export function givenSort(ns: readonly number[], g: () => number): readonly number[] { return [...ns].sort(g) }
export function givenChoice(ns: readonly number[], g: () => number, b: boolean): readonly number[] { return ns.map(b ? g : one) }

// In no form: the member has none, or the function takes the array too.
export function findIndex(ns: readonly number[]): number { return ns.findIndex(() => true) }
export function array(ns: readonly number[]): readonly number[] { return ns.map((_n, _i, all) => all.length) }

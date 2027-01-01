import * as p from "./index.ts"
/** An ordinary map with a default value: no cast, no change of a built-in object. */
class Counts extends Map<string, number> { override get(k: string): number { return super.get(k) ?? 0 } }
/** A date that gives the next second at each reading. */
class Ticking extends Date { #n = 0; override getTime(): number { return super.getTime() + 1000 * this.#n++ } }
const list: ReadonlyMap<string, number> = Object.assign([1], { size: 0, has: () => false, get: () => 1, forEach: () => {}, entries: () => new Map<string, number>().entries(), keys: () => new Map<string, number>().keys(), values: () => new Map<string, number>().values(), [Symbol.iterator]: () => new Map<string, number>().entries() })
console.log("absent_always:", p.absent(new Counts(), "a"), "absentM_always:", p.absentM(new Counts(), "a"))
console.log("inside:", p.inside())
console.log("isListM_never:", p.isListM(list))
console.log("steady:", p.steady(new Ticking(0)), new Ticking(0) instanceof Date)

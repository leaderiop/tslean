import first, { beside } from "./anonymous.ts"
import ofRecord from "./anonymous-beside.ts"
import overloaded from "./anonymous-overloads.ts"
import second from "./lib/anonymous.ts"
import { default as again } from "./anonymous.ts"
export { default as passedOn } from "./anonymous.ts"
export function callFirst(): number { return first(1) }
export function callBoth(): number { return first(1) + 10 * second(2) }
export function callAgain(): number { return again(3, 4) + beside() }
export function asValue(): readonly number[] { return [1, 2, 3].map((n) => first(n)) }
export function callBeside(): number { return ofRecord({ a: 1, tags: ["q", "r"] }) }
export function callOverloads(): number { return overloaded(4) * 10 + overloaded("four!") }

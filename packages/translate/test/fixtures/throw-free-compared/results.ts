/** T-P6-597: results of each kind that Lean compares. Each holds the number 7 where only its own kind of comparison reads it. */

type Dot = { readonly k: "dot"; readonly at: number }
type Line = { readonly k: "line"; readonly from: Dot; readonly to: Dot }
export type Shape = Dot | Line
export interface Tree { readonly n: number; readonly kids: readonly Tree[] }
type Leaf = { readonly k: "leaf"; readonly n: number }
type Node = { readonly k: "node"; readonly left: Sum; readonly right: Sum }
export type Sum = Leaf | Node
/** It goes back to itself through a list whose members are of two kinds. */
type Parts = readonly (string | Nest)[]
export interface Nest { readonly n: number; readonly parts: Parts }
/** Equal types, two that hold each other and one that holds itself: Lean has one. */
export interface Ping { readonly n: number; readonly next: Pong | null }
export interface Pong { readonly n: number; readonly next: Ping | null }
export interface Again { readonly n: number; readonly next: Again | null }

export function inRecord(s: string): { readonly s: string; readonly n: number } { return { s, n: 7 } }
export function inUnion(at: number): Shape { return { k: "line", from: { k: "dot", at }, to: { k: "dot", at: 7 } } }
/** No other result reaches this union. */
export function inField(n: number): { readonly state: { readonly k: "on"; readonly n: number; readonly m: number } | { readonly k: "off" } } { return { state: { k: "on", n, m: 7 } } }
export function inPing(n: number): Ping { return { n, next: { n: 7, next: null } } }
export function inAgain(n: number): Again { return { n, next: { n: 7, next: null } } }
export function inTree(n: number): Tree { return { n, kids: [{ n: 1, kids: [{ n: 7, kids: [] }] }] } }
export function inSum(n: number): Sum { return { k: "node", left: { k: "leaf", n }, right: { k: "leaf", n: 7 } } }
export function inNest(n: number): Nest { return { n, parts: ["a", { n: 7, parts: [] }] } }
export function inTuple(s: string): readonly [string, { readonly n: number }] { return [s, { n: 7 }] }
export function inMap(s: string): ReadonlyMap<string, { readonly n: number }> { return new Map([[s, { n: 7 }]]) }
export function inDictionary(n: number): Readonly<Record<string, Shape>> { return { first: { k: "dot", at: n }, second: { k: "dot", at: 7 } } }
export function inSet(): ReadonlySet<number> { return new Set([1, 7]) }
export function inMixed(b: boolean): string | { readonly n: number } { return b ? { n: 7 } : { n: 7 } }
export function inUnknown(): unknown { return { n: 7 } }
export function inDate(): Date { return new Date(7) }
/** A predicate that is wrong for every text but one: Lean keeps the texts, as Node does. */
export function claimedField(xs: readonly string[]): { readonly n: number; readonly xs: readonly "a"[] } { return { n: 7, xs: xs.filter((x): x is "a" => x.length > 0) } }
/** No value is compared, also where the function is absent. */
export function held(n: number): { readonly n: number; readonly add?: (m: number) => number } { return { n } }
export function nothing(n: number): void { if (n > 1) return }

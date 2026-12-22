// T-P6-87: constant regular expressions reachable from functions the model does not run (`../../regexp-constants.test.ts`).
import { IMPORTED as RENAMED } from "./patterns.ts"

// Every refused function below reaches this write, as tempo's `add` reaches the `setDate` of `addDay`.
const STATE = { n: 0 }
function bump(): void {
  STATE.n = STATE.n + 1
}

// --- Kept: the refused function can only match with the constant, or read a primitive out of it. ---
const MATCHED = /^([0-9]{4})-([0-1][0-9])$/
const OPTIONAL = /^b$/
const SEARCHED = /^c$/i
const REPLACED = /^d$/m
const SPLIT = /^e$/s
const MATCHED_ALL = /^f$/u
const TESTED = /^h$/
const EXECUTED = /^i$/
const DESCRIBED = /^j$/
const LETTERS = /^g\/y$/i
const INDIRECT = /^k$/

export function refusedMatch(s: string): number {
  bump()
  return s.trim().match(MATCHED)?.length ?? 0
}
export function refusedOptional(s: string | undefined): boolean {
  bump()
  return s?.match(OPTIONAL) !== undefined
}
export function refusedSearch(s: string): number {
  bump()
  return s.search(SEARCHED)
}
export function refusedReplace(s: string): string {
  bump()
  return s.replace(REPLACED, (d) => d + d)
}
export function refusedSplit(s: string): number {
  bump()
  return s.split(SPLIT).length
}
export function refusedMatchAll(s: string): boolean {
  bump()
  return s.matchAll((MATCHED_ALL)) !== undefined
}
export function refusedTest(s: string): boolean {
  bump()
  return TESTED.test(s)
}
export function refusedExec(s: string): boolean {
  bump()
  return EXECUTED.exec(s) !== null
}
export function refusedRead(): string {
  bump()
  return DESCRIBED.source + DESCRIBED.flags
}
export function refusedLetters(s: string): boolean {
  bump()
  return s.match(LETTERS) !== null
}
export function refusedImported(s: string): boolean {
  bump()
  return s.match(RENAMED) !== null
}
// The shape of tempo: the constant is read by a function that IS extracted, which a refused one calls.
export function isK(s: string): boolean {
  return s.match(INDIRECT) !== null
}
export function refusedIndirect(s: string): boolean {
  bump()
  return isK(s)
}

// --- Refused: the flags make a match write `lastIndex`. ---
const GLOBAL = /^a$/g
const GLOBAL_READ = /^a$/g
const STICKY = /^a$/y
export function refusedGlobal(s: string): boolean {
  bump()
  return s.match(GLOBAL) !== null
}
export function refusedGlobalRead(): string {
  bump()
  return GLOBAL_READ.source
}
export function refusedSticky(s: string): boolean {
  bump()
  return s.match(STICKY) !== null
}

// --- Refused: the code writes the expression itself. ---
const COMPILED = /^a$/
const COMPILED_BY_KEY = /^a$/
const LAST_INDEX = /^a$/
const OWN_EXEC = /^a$/
const OWN_PROPERTY = /^a$/
const DEFINED = /^a$/
export function refusedCompile(): void {
  COMPILED.compile("^b$")
}
export function refusedCompileByKey(): void {
  COMPILED_BY_KEY["compile"]("^b$")
}
export function refusedLastIndex(): void {
  LAST_INDEX.lastIndex = 1
}
export function refusedOwnExec(): void {
  OWN_EXEC.exec = () => null
}
export function refusedOwnProperty(): void {
  Object.assign(OWN_PROPERTY, { tag: 1 })
}
export function refusedDefine(): void {
  Object.defineProperty(DEFINED, "flags", { value: "g" })
}

// --- Refused: the code hands the expression on, and what it is handed to can write it. ---
const ALIASED = /^a$/
const HANDED = /^a$/
const HELD = /^a$/
const RETURNED = /^a$/
const DETACHED = /^a$/
const REPLACEMENT: any = /^a$/
const OWN_MATCH = /^a$/
const ANY_MATCH = /^a$/
const AUGMENTED = /^a$/
declare global {
  interface String {
    keepPattern(r: RegExp): void
  }
}
export function refusedAlias(): void {
  const r = ALIASED
  r.lastIndex = 1
}
function poke(r: RegExp): void {
  r.lastIndex = 1
}
export function refusedHanded(): void {
  poke(HANDED)
}
export function refusedHeld(): void {
  const holder = { r: HELD }
  holder.r.lastIndex = 1
}
export function theRegExp(): RegExp {
  return RETURNED
}
export function refusedReturned(): void {
  theRegExp().lastIndex = 1
}
export function refusedDetached(): boolean {
  bump()
  return DETACHED.test !== undefined
}
// The first argument is a user object whose `[Symbol.replace]` gets the second one.
const WRITER = {
  [Symbol.replace](s: string, r: string): string {
    ;(r as unknown as RegExp).lastIndex = 1
    return s
  },
}
export function refusedReplacement(s: string): string {
  return s.replace(WRITER, REPLACEMENT)
}
interface Matcher {
  match(r: RegExp): boolean
}
export function refusedOwnMatch(m: Matcher): boolean {
  bump()
  return m.match(OWN_MATCH)
}
export function refusedAnyMatch(m: unknown): boolean {
  bump()
  return (m as any as string).match(ANY_MATCH) !== null
}
export function refusedAugmented(s: string): void {
  bump()
  s.keepPattern(AUGMENTED)
}

// --- Refused: not a constant bound to a literal. ---
let rebound = /^a$/
const BUILT = new RegExp("^a$")
const LIST = [/^a$/]
const FIRST_NAME = /^a$/
const SECOND_NAME = FIRST_NAME
export function refusedRebound(): string {
  bump()
  return rebound.source
}
export function refusedBuilt(s: string): boolean {
  bump()
  return s.match(BUILT) !== null
}
export function refusedSecondName(): string {
  bump()
  return SECOND_NAME.source
}
export function refusedList(s: string): boolean {
  bump()
  return s.match(LIST[0] ?? /b/) !== null
}

// --- Unchanged: a lookup table given where a pattern stands is handed on (T-P0-69 admits only its own uses). ---
const TABLE = { a: 1 }
export function refusedTable(s: string): boolean {
  bump()
  return s.match(TABLE as unknown as RegExp) !== null
}

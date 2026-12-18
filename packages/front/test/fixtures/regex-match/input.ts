// T-P6-44: the match forms and the module-state scan of `RegExp#test` / `exec` (`../../regex-match.test.ts`).

// Constants without `g`: their `lastIndex` is neither read nor written by `test` / `exec`.
const ISO = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/
const TESTED = /^[a-z]+$/
const EXECUTED = /^(x)(y)?$/
const DETACHED = /^[0-9]+$/
const PASSED = /^[a-f]+$/
const HANDED = /^[g-k]+$/
const READ_ONLY = /^[m-p]+$/
const READ_ONLY_EXEC = /^[r-u]+$/
// A `g` constant: `test` / `exec` write its `lastIndex`.
const GLOBAL_TESTED = /a/g
const GLOBAL_EXECUTED = /b/g
const GLOBAL_REPLACED = /c/g
let rebound = /a/

export function year(s: string): string | undefined {
  const m = s.match(ISO)
  if (m) return m[1]
  return undefined
}
export function firstExec(s: string): string | undefined {
  const m = ISO.exec(s)
  return m === null ? undefined : m[0]
}
export function where(s: string): number {
  return s.search(/\d/)
}
export function all(s: string): string {
  return s.replaceAll(/a/g, "b")
}
export function everyMatch(s: string): number {
  const m = s.match(/a/g)
  return m === null ? 0 : m.length
}
export function lengthOf(m: RegExpMatchArray): number {
  return m.length
}
export function captureOf(m: RegExpExecArray): string | undefined {
  return m[1]
}

// Refused member reads of a match array.
export function idx(s: string): number | undefined {
  return s.match(ISO)?.index
}
export function input(s: string): string | undefined {
  const m = ISO.exec(s)
  return m === null ? undefined : m.input
}
export function groups(s: string): unknown {
  return s.match(ISO)?.groups
}
export function indices(m: RegExpExecArray): unknown {
  return m.indices
}

// Not a form: the call stays the opaque external (and keeps its `lastIndex` write).
export function replaceAllConst(s: string): string {
  return s.replaceAll(GLOBAL_REPLACED, "b")
}
export function replaceAllNoG(s: string): string {
  return s.replaceAll(/a/, "b")
}
export function execParam(re: RegExp, s: string): RegExpExecArray | null {
  return re.exec(s)
}
export function matchLet(s: string): RegExpMatchArray | null {
  return s.match(rebound)
}
export function execGlobalConst(s: string): boolean {
  return GLOBAL_EXECUTED.exec(s) !== null
}
export function searchParam(re: RegExp, s: string): number {
  return s.search(re)
}
export function matchString(s: string): RegExpMatchArray | null {
  return s.match("a")
}

// Refused functions (a tagged template, TSL-E206) whose code the model does not run: the module-state scan reads their
// calls. `test` / `exec` on a constant without `g` write nothing; on a `g` constant they write its `lastIndex`.
export function refusedTest(s: string): boolean {
  return String.raw`${s}` !== "" && TESTED.test(s)
}
export function refusedExec(s: string): boolean {
  return String.raw`${s}` !== "" && EXECUTED.exec(s) !== null
}
export function refusedGlobal(s: string): boolean {
  return String.raw`${s}` !== "" && GLOBAL_TESTED.test(s)
}
export function refusedDetached(s: string): boolean {
  const t = DETACHED.test
  return String.raw`${s}` !== "" && t !== undefined
}
// `test` given as an argument (a call's argument, not its callee): the call is another function's, so the write stays
// counted (`lastIndexFreeCall` reads only the call whose callee is the member access).
export function refusedPassed(s: string): boolean {
  return String.raw`${s}` !== "" && [s].some(PASSED.test)
}
function keep(f: (s: string) => boolean): boolean {
  return f("a")
}
export function refusedHanded(s: string): boolean {
  return String.raw`${s}` !== "" && keep(HANDED.test)
}
// `test` / `exec` on a regular-expression literal written at the call (review F3): a fresh object, so the call writes
// nothing the module can observe, and a constant the refused function only reads keeps no `TSL-E244`.
export function refusedFresh(s: string): boolean {
  return String.raw`${s}` !== "" && READ_ONLY.source !== "" && /^q+$/.test(s)
}
export function refusedFreshExec(s: string): boolean {
  return String.raw`${s}` !== "" && READ_ONLY_EXEC.source !== "" && /^(v)$/.exec(s) !== null
}
export function rebind(): void {
  rebound = /b/
}


/** See realms.mjs. */
export interface Realms {
  /** What each of `programs` says, in this order. A program is its scripts, which run one after the other in one new realm; it says what the last one gives. */
  answers(programs: readonly (string | readonly string[])[]): readonly unknown[]
  /** What one program says. */
  answer(program: string | readonly string[]): unknown
}
/** The realms of a test file, in a thread of their own. Called once, at the top of the file. `stillMs`: see realms.mjs. */
export declare function realmsApart(options?: { readonly stillMs?: number }): Realms
/** The same without a test file around it: who asks for it ends it. */
export declare function openRealms(options?: { readonly stillMs?: number }): Realms & { end(): Promise<void> }

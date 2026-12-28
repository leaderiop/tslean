/** The text of the `tsconfig.json` of a small program that a test writes.
 *
 * The checker checks the declaration files of TypeScript itself again for every program, `lib.dom.d.ts` among them: 0.3 processor
 * seconds, more than the program (T-P6-477). They are the same files each time, so the small programs leave that out. It is
 * `skipDefaultLibCheck`, never `skipLibCheck`: a `.d.ts` that the test writes is still checked, and so is what a program adds to a
 * declaration of the library. A program that needs the full check says `skipDefaultLibCheck: false`. */
export function programConfig(config: { readonly compilerOptions: object; readonly [key: string]: unknown }): string {
  return JSON.stringify({ ...config, compilerOptions: { skipDefaultLibCheck: true, ...config.compilerOptions } })
}

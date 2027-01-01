/** `main.ts` is CommonJS, so it gets this file by `require`, and Node refuses that for an ES module with an `await` at its top. */
export const rate = 2
export const ready = await Promise.resolve(true)

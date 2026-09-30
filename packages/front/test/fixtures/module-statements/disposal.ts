// `using` disposes its value when the module body ends.
const log: { n: number } = { n: 0 }
using res = { [Symbol.dispose]: (): void => { log.n = 1 } }
await using ares = { [Symbol.asyncDispose]: async (): Promise<void> => { log.n = 2 } }
export const logVal = (k: number): number => log.n + k

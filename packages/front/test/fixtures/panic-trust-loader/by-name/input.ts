// T-P6-618: the name of the file that `load` asks for is behind a constant. The text of this file has a word with "repl", so the analysis asks whether it is a debugger.
const STATE: { n: number } = { n: 1 }
export const readState = (k: number): number => STATE.n + k
const REPLACED = "./other.ts"
export const load = (): Promise<unknown> => import(REPLACED)
{ STATE.n = 2 }

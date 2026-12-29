// T-P6-618: a debugger refuses every declaration, also one that reads no state. That `load` takes one shows in the answers about its constant.
const NAME = "node:inspector"
export const load = (): Promise<unknown> => import(NAME)
export const plain = (k: number): number => k + 1

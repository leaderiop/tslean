// The lists of `../names.ts` that no call may have written. They are a program of their own: a call there is of a member that nobody knows, and
// that refuses the module state of its whole program (T-P6-461). `push` stands here too: a call that may be of it writes its list.
const index = (): number => 0
export const noWritten: number[] = [1]
const a4 = noWritten["push"](7)
export const okIndex: number[] = [1]
const b3 = okIndex[index()]
export const okCast: number[] = [1]
const b4 = okCast["at" as string as "at"](0)

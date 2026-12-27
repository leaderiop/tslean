// T-P6-407: a member that is called while the module loads. Its name is what is written, never what the type of the key says. The
// lists named `no…` may have been written by the call, so what reads them is no value of the model.
const str = (s: string): string => s
const index = (): number => 0
const isIndex = (k: string | number): k is number => k !== 3
const one = (): number => 1

const PUSH = str("push") as "at"
export const noCast: number[] = [1]
const a1 = noCast[PUSH](7)
export const noInline = new Map<string, number>([["a", 1]])
const a2 = noInline[str("clear") as "keys"]()
export const noSide: number[] = [1]
const a3 = noSide[one() === 1 ? PUSH : "at"](7)
export const noWritten: number[] = [1]
const a4 = noWritten["push"](7)
const NAME: string | number = str("push") as string | number
export const noKind: ((f?: () => number) => number)[] = [one]
const a5 = isIndex(NAME) ? noKind[NAME]!(one) : 0
const PUSHES = "push"
export const noNamed: number[] = [1]
const a7 = noNamed[PUSHES](7)
// The key of an object that is written before the call.
const KEYS: { name: "at" | "push" } = { name: "at" }
KEYS.name = str("push") as "at"
export const noMember: number[] = [1]
const a6 = noMember[KEYS.name as "at"](7)
// An enum is an object too, and any code that has it may write it.
enum Names { at = "at" }
export const noEnum: number[] = [1]
const a8 = noEnum[Names.at](7)
export const noMemberByKey: number[] = [1]
const a10 = noMemberByKey[KEYS["name"] as "at"](7)
// A `let` of the module is state too.
let LATER: "at" | "push" = "at"
export const noLet: number[] = [1]
const a11 = noLet[LATER as "at"](7)

const AT = "at"
export const okWritten: number[] = [1]
const b1 = okWritten[AT](0)
export const okSides: number[] = [1]
const b2 = okSides[one() === 1 ? AT : "indexOf"](0)
export const okIndex: number[] = [1]
const b3 = okIndex[index()]
export const okCast: number[] = [1]
const b4 = okCast["at" as string as "at"](0)

// T-P6-407: a member called while the module loads by a name that is not the one its type says.
const str = (s: string): string => s
const isIndex = (k: string | number): k is number => k !== 3
const one = (): number => 1
const PUSH = str("push") as "at"
const LIST: number[] = [1]
const pushed = LIST[PUSH](7)
export function l02pushed(): number { return LIST.length }
const SIDES: number[] = [1]
const pushedSide = SIDES[one() === 1 ? PUSH : "at"](7)
export function l02side(): number { return SIDES.length }
const TABLE = new Map<string, number>([["a", 1]])
const cleared = TABLE[str("clear") as "keys"]()
export function l02cleared(): number { return TABLE.size }
const CALLS: ((f?: () => number) => number)[] = [one]
const NAME: string | number = str("push") as string | number
const called = isIndex(NAME) ? CALLS[NAME]!(one) : 0
export function l02kind(): number { return CALLS.length }

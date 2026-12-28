// T-P6-449: code that is refused takes a member that writes out of its owner, and writes the constant that a function reads.
const kAssigned = { x: 1 }
const wAssigned = (o: { x: number }): void => { let p: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 }) }
const dAssigned = wAssigned(kAssigned)
export function t449assigned(): number { return kAssigned.x }
const kComputed = { x: 1 }
const wComputed = (o: { x: number }): void => { const { ["assign"]: p } = Object; p(o, { x: 2 }) }
const dComputed = wComputed(kComputed)
export function t449computed(): number { return kComputed.x }
const kByName = { x: 1 }
const wByName = (o: { x: number }): void => { Reflect.get(Object, "assign")(o, { x: 2 }) }
const dByName = wByName(kByName)
export function t449byName(): number { return kByName.x }
const kDescriptor = { x: 1 }
const wDescriptor = (o: { x: number }): void => { Object.getOwnPropertyDescriptor(Object, "assign")!.value(o, { x: 2 }) }
const dDescriptor = wDescriptor(kDescriptor)
export function t449descriptor(): number { return kDescriptor.x }
const lAnyString: number[] = [1]
const wAnyString = (xs: number[], k: string): void => { const a = [] as unknown as Record<string, (n: number) => void>; const p = a[k]!; [2].forEach(p, xs) }
const dAnyString = wAnyString(lAnyString, "push")
export function t449anyString(): number { return lAnyString.length }

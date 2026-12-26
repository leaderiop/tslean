// T-P6-217, with `noUncheckedIndexedAccess` off: a read whose place takes `undefined`, or seems to, and around which the checker
// types something by the element. Each is refused: the program could use the element that is not there as one.

interface Box { readonly v: unknown }
function same<T>(v: T): T { return v }
function held<T>(b: { readonly v: T }): T { return b.v }
function boxed<T extends { readonly v: unknown }>(b: T): T { return b }
export function needed(xs: string[]): number { return xs[0].length }
export function inferredResult(xs: string[]) { return xs[0] }
export function inferredArrow(xs: string[]): number { const f = () => xs[0]; return f().length }
export function inferredCallback(xs: string[], is: number[]): unknown[] { return is.map((i) => xs[i]) }
export function inferredRecord(xs: string[]): number { const o = { v: xs[0] }; return o.v.length }
export function satisfied(xs: string[]): number { const o = { v: xs[0] } satisfies Box; return o.v.length }
export function satisfiedMember(xs: string[]): number { return ({ v: xs[0] } satisfies Box).v.length }
export function constant(xs: string[]): Box { return { v: [xs[0]] as const } }
export function typeArgument(xs: string[]): unknown { return same(xs[0]) }
export function typeArgumentMember(xs: string[]): unknown { return held({ v: xs[0] }) }
export function typeArgumentBound(xs: string[]): number { return boxed({ v: xs[0] }).v.length }
export function assignmentValue(xs: string[]): number { let y: unknown = 1; return (y = xs[0]).length }
export function assignmentCondition(xs: string[]): unknown { let y: unknown = 1; for (; (y = xs[0]).length > 9; ) { y = 2 } return y }
export function narrowedByAssignment(xs: string[]): number { let y: string | undefined; y = xs[0]; return y.length }
export function narrowedByDeclaration(xs: string[]): number { const y: string | undefined = xs[0]; return y.length }
export function defaulted(xs: string[]): unknown { return xs[0] ?? 1 }
export function castToElement(xs: string[]): unknown { return xs[0] as string }
// The value of an assignment is typed by what is assigned, with every literal, conditional and function around the element.
export function assignedRecord(xs: string[]): number { let o: Box = { v: 1 }; return (o = { v: xs[0] }).v.length + show(o.v) }
export function assignedShorthand(xs: string[]): number { let o: Box = { v: 1 }; const v = xs[0]; return (o = { v }).v.length + show(o.v) }
export function assignedArm(xs: string[], b: boolean): number { let y: unknown = 1; return (y = b ? xs[0] : "z").length + show(y) }
export function assignedList(xs: string[]): number { let o: readonly unknown[] = []; return (o = [xs[0]])[0]!.length + o.length }
export function assignedArrow(xs: string[]): number { let f: () => unknown = () => 1; const g = (f = () => xs[0]); return g().length + show(f()) }
export function assignedFunction(xs: string[]): number { let f: () => unknown = () => 1; const g = (f = () => { if (xs.length > 3) { return xs[0] } return "a" }); return g().length + show(f()) }
export function assignedTwice(xs: string[]): number { let y: unknown = 1; let z: unknown = 1; y = z = xs[0]; return show(y) + show(z) }
export function assignedTest(xs: string[]): number { let y: unknown = 1; for (; (y = xs[0]); ) { return 1 } return show(y) }
export function satisfiedShorthand(xs: string[]): number { const v = xs[0]; const o = { v } satisfies Box; return o.v.length }
export function satisfiedFunction(xs: string[]): number { const f = (() => { return xs[0] }) satisfies () => unknown; return f().length }
function show(v: unknown): number { return typeof v === "string" ? v.length : 0 }
// The left operand of `??` is an `unknown` value here, and that is what is refused.
export function alternative(xs: string[], b: Box | undefined): Box { return b ?? { v: xs[0] } }

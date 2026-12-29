// T-P6-608: in each group the answer to one kind of question of the trust analysis is all that shows a write.
// The value of a shorthand (`shorthandValueSymbol`).
const SHORT: { n: number } = { n: 1 }
{ const box = { SHORT }; box.SHORT.n = 2 }
export const readShort = (k: number): number => SHORT.n + k
// The elements of a list, which are objects (`typeArguments`).
const OBJECTS: { n: number }[] = [{ n: 1 }]
for (const o of OBJECTS) o.n = 2
export const readObjects = (k: number): number => OBJECTS.length + k
// A function with a property of its own (`properties`).
export function counted(k: number): number { return k }
counted.calls = 0
export const readCounted = (k: number): number => counted.calls + k
// A function that a client gives is handed on with the object, and any code of the program can be that function (`callSignatures`, `typesAt`).
const TO_FUNCTION: { n: number } = { n: 1 }
export function giveFunction(f: (o: { n: number }) => void): void { const pair: unknown[] = [f, TO_FUNCTION]; void pair }
export const readToFunction = (k: number): number => TO_FUNCTION.n + k
// So is a class (`constructSignatures`).
const TO_CLASS: { n: number } = { n: 1 }
export function giveClass(C: new (o: { n: number }) => object): void { const pair: unknown[] = [C, TO_CLASS]; void pair }
export const readToClass = (k: number): number => TO_CLASS.n + k
// What a dictionary has beside its named member, when it is read by a name that nobody knows (`indexInfos`).
const BY_NAME: { size: number } & { [name: string]: number | { n: number } } = { size: 1, a: { n: 1 } }
{ const name: string = "ab".charAt(0); const held = BY_NAME[name]; if (typeof held === "object") held.n = 2 }
export const readByName = (k: number): number => BY_NAME.size + k

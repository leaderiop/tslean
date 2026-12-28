// T-P6-441: code outside hands the constant that another one reads to a function of the program that the report refuses: itself, to what
// one gives back, inside another object, through a function, and a list that it holds.
export const K = { x: 1, l: [1] }
export function readK(): number { return K.x }
export function readMade(): number { return K.x }
export function readPart(): number { return K.x }
export function readGiven(): number { return K.x }
export function readL(): number { return K.l.length }
export function writeX(o: { x: number }): void { o.x = 2 }
export const makesWriter = () => (o: { x: number }): void => { o.x = 2 }
export function writesPart(b: { p: { x: number } }): void { b.p.x = 2 }
export function writesGiven(g: () => { x: number }): void { g().x = 2 }
export function writesList(l: number[]): void { l.push(2) }

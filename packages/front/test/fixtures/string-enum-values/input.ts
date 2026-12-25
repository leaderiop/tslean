/** T-P6-194: string enums whose member names are not their values. */

export enum Color { Red = "red", Blue = "blue" }
/** A name that is another member's value, a name that needs quotes, and the value of another member by reference. */
export enum Swap { a = "b", b = "a", "two words" = "2w", Again = a }
/** Two members of one value. */
export enum Twice { First = "x", Second = "x", Third = "y" }
/** Not a string enum. */
export enum Mixed { A = "a", B = 1 }

export function isRed(c: Color, s: string): boolean { return c === s }
export function size(s: ReadonlySet<Color>): number { return s.size }
export function entries(m: ReadonlyMap<Color, number>): number { return m.size }
export function swap(x: Swap): boolean { return x === "b" }
export function twice(x: Twice): boolean { return x === "x" }
export function mixed(x: Mixed): number { return x === "a" ? 1 : 0 }

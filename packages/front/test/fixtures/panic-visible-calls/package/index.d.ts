// The package of the fixture for calls in sight (T-P6-498): it is given values, and gives some back.
export interface Fn { (...args: readonly unknown[]): unknown }
export declare function last(): Fn
export interface Tool { readonly next: Tool; use(value: unknown): Tool }
export declare function tools(): Tool
export declare function map<A, B>(value: A, of: (value: A) => B): B

/** A method whose type has each form that is compared with the program without the project (T-P6-537). */
export declare class Kind { readonly kind: "k" }
export interface Wide {
  all<A extends string, B = 1>(this: Wide, as: A, pair: readonly [1, "x"], both: Tool & { readonly in: A }, any: object | readonly A[], under: { readonly [key: string]: number }, makes: typeof Kind, none?: B): as is A
}
export declare function wide(): Wide

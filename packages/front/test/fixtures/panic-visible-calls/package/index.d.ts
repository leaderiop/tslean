// The package of the fixture for calls in sight (T-P6-498): it is given values, and gives some back.
export interface Fn { (...args: readonly unknown[]): unknown }
export declare function last(): Fn
export interface Tool { readonly next: Tool; use(value: unknown): Tool }
export declare function tools(): Tool
export declare function map<A, B>(value: A, of: (value: A) => B): B

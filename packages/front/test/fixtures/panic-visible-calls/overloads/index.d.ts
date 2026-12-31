// The package of the fixture for a function with two signatures that both have a place for the argument (T-P6-327).
export interface Fn { (...args: readonly unknown[]): unknown }
export interface Cell { readonly use: Fn }
export interface Tool { use(value: unknown): Tool }
export declare function picked(at: number): Cell
export declare function picked(at: number | string): Tool

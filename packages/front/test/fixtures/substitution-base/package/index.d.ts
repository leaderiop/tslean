export interface Rec {
  readonly length: number
}
export declare function direct<T extends Rec>(x: NoInfer<T>): number
export declare function orNone<T extends Rec>(x: NoInfer<{ readonly v: T } | undefined>): number
export declare function lazy<T extends Rec>(x: NoInfer<(() => T) | undefined>): number
export declare function either<T>(x: NoInfer<{ readonly v: T; readonly t: number } | { readonly t: string }>): number

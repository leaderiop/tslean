// Apart from `callers.ts`, so that a reader of the type does not take the programs into its own type check.
export interface Call {
  readonly file: string
  readonly name: string
  readonly args?: readonly unknown[]
  readonly lean?: string
  /** The assumption, recorded with the module, that this caller breaks: the function claims nothing about it. */
  readonly breaks?: { readonly assumption: string; readonly says: RegExp }
  readonly node: () => unknown
}

/** T-P6-325: a constructor has no call signature, so the types of its parameters are read from its declaration. */
export class Started {
  readonly n: number
  constructor(n = 7, { by }: { readonly by: number } = { by: 1 }) {
    this.n = n + by
  }
}
export function startedDefault(): number { return new Started().n }

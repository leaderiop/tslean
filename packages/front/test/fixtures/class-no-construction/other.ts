export class Entity {
  readonly id!: string
  idLength(): number { return this.id.length }
}
/** An interface of this file merges with it. */
export class Merged { readonly m!: number }
export interface Merged { readonly m: number }
/** Its initialiser is refused. */
export class Numbered {
  readonly n = this.one()
  one(): number { return 1 }
}

/** Not marked: an accessor of the chain has the name of the field. An abstract one, since TypeScript refuses a field in the place of another. */
export abstract class Reads { abstract get t(): number }
export class Twice extends Reads { readonly t!: number }

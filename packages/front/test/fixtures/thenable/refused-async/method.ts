export class Store { readonly id: number; constructor(id: number) { this.id = id } async load(o: object): Promise<object> { return o } }

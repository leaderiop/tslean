interface HasId { readonly id: number }
export function isList(o: HasId): boolean { return Array.isArray(o) }
export function kind(o: HasId): string { return typeof o }

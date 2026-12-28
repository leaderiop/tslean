interface Group<T> { readonly items: readonly Item<T>[]; readonly name: string }
type Item<T> = { readonly k: "group"; readonly group: Group<T> } | { readonly k: "leaf"; readonly value: T }
export const f = (x: readonly Item<number>[]): number => x.length

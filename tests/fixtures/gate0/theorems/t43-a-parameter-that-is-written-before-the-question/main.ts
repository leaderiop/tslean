export type Dict = { readonly [key: string]: number }
/** Without the assignment the same question is refused (TSL-E305): a caller may have given the object a key that no loop shows. */
export const own = (o: Dict, k: string, b: boolean): boolean => {
  if (b) o = { a: 1 }
  return Object.hasOwn(o, k)
}

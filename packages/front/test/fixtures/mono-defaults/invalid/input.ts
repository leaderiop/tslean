// T-CHK-14: programs TypeScript itself rejects. The front end does not type-check; these record what the planner does with them.
export function one<T = string>(): T[] {
  return []
}
// too many explicit type arguments (TS2558)
export const tooMany = (): string[] => one<string, number>()

// a default that names a LATER parameter (TS2744)
export function later<T = U, U = string>(x?: T, y?: U): [T | undefined, U | undefined] {
  return [x, y]
}
export const useLater = (): [string | undefined, string | undefined] => later()

// a default that violates the constraint (TS2344)
export function violating<T extends string = 5>(): T[] {
  return []
}
export const useViolating = (): number[] => violating()

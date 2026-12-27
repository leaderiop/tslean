/** T-P6-321: code built at run time beside state that one extracted function hands to a client. A checker panic while that
 * function is read hides that it does: the state stays refused. */
const K = { x: 1 }
export const readK = (): number => K.x
export const held = (): { x: number } => K
export function builds(s: string): void {
  new Function(s)()
}

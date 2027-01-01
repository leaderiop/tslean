/** ECMA-262 16.2.3.7: an import is the binding itself, and `export default <expression>` is a copy of its value. */
export let count = 0
export function bump(): number { count += 1; return count }
let hidden = 10
export function raise(): number { hidden += 1; return hidden }
export { hidden as shown }
export default hidden
export const table = { n: 1 }

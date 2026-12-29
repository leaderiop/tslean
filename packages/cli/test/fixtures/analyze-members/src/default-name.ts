// T-P6-643: `export default f` names a declaration, and `f` is another one for the other modules.
const f = (x: number): number => x - 1
const g = (x: number): number => (x > 0 ? 1 : 2)
export default f
export { g as f }

// T-P6-38: a declaration named like the re-export row.
export const reexport = 1
export { reexport as r }
export default reexport
export function readReexport(): number { return reexport }

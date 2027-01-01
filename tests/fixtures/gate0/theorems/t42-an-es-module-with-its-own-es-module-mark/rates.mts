/** Node marks an ES module with `__esModule` for `require`, unless the module exports that name. Without the mark, what `tsc` writes for
 *  a default import takes the whole module for the default. */
const rate = 2
export { rate as default }
export const __esModule = false

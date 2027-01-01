// a function that reads a constant before it is there
const get = (): number => value
function safe(): number { try { return get() } catch { return -1 } }
export const before = safe()
const value = 5
export const after = safe()
export function now(): number { return before * 100 + after }

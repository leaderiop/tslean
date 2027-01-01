import { Q } from "./c.ts"
const safe = (): number => { try { return Q } catch { return 0 } }
export const D = safe()
export function dv(): number { return D }

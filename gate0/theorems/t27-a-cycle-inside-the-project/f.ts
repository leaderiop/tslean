import { K } from "./e.ts"
const safe = (): number => { try { return K } catch { return 0 } }
export const F = safe()
export function fv(): number { return F }

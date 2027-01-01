import { K, five } from "./a.ts"
const safe = (): number => { try { return K } catch { return 0 } }
const safe2 = (): number => { try { return five() } catch { return 0 } }
export const S = safe()
export const S2 = safe2()
export function s(): number { return S }
export function s2(): number { return S2 }

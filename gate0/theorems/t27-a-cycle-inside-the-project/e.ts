// an import() in a try inside a function
export const K = 5
export async function viaImport(): Promise<number> { try { const m = await import("./f.ts"); return m.fv() } catch { return 0 } }

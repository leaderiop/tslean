// what a name of the global object is, by the Node that runs it
export const w1 = (): boolean => typeof window === "undefined"
export const w2 = (): boolean => typeof localStorage === "undefined"
export const w3 = (): boolean => typeof URLPattern === "undefined"
export const w4 = (): boolean => typeof navigator === "undefined"
export const w5 = (): boolean => typeof document === "undefined"
export const w6 = (): string => typeof Storage
export const w7 = (): string => typeof ErrorEvent
export const w8 = (): boolean => "localStorage" in globalThis
export const w9 = (): boolean => typeof EventSource === "undefined"
export const w10 = (): boolean => typeof structuredClone === "function"
export const w11 = (): boolean => typeof Temporal === "undefined"
export const w12 = (): string => { try { return typeof localStorage } catch { return "threw" } }

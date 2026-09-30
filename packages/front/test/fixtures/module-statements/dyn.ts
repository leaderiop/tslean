// A dynamic import reaches every declaration of the module it loads.
const mod = await import("./dynvictim.ts")
;(mod.DV as { n: number }).n = 7

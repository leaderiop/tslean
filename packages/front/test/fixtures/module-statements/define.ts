const G = { A: "q" as const }
Object.defineProperty(G, "A", { get: () => "p" })
export const definedGetter = (n: number): number => (G.A === "q" ? n : -1)

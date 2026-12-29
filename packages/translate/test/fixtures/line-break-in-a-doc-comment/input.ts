// T-P6-359: names, tags and members that hold a line break. Each function stands below a doc comment that shows them.
type InTag = { readonly tag: "a\nb"; readonly v: number } | { readonly tag: "a\rb"; readonly v: number } | { readonly tag: "a\r\nb"; readonly w: string }
export const belowTag = (o: InTag): string => o.tag

type InTagField = { readonly "k\nd": "one"; readonly v: number } | { readonly "k\nd": "two"; readonly w: string }
export const belowTagField = (o: InTagField): boolean => o["k\nd"] === "one"

type InMembers = "m\nn" | "m\rn" | "m\r\nn"
export const belowMembers = (m: InMembers): boolean => m === "m\nn"

export const belowField = (o: { readonly "x\ny": number; readonly "x\rz": string; readonly "x\r\nw": boolean }): number => o["x\ny"]

type InTypeof = string | { readonly "p\nq": number }
export const belowTypeof = (v: InTypeof): number => (typeof v === "string" ? 0 : v["p\nq"])

export const LAST = 1

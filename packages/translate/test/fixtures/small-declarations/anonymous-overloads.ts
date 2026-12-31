/** T-P6-325: a default export with overloads, all without a name. */
export default function (x: number): number
export default function (x: string): number
export default function (x: number | string): number { return typeof x === "number" ? x : x.length }

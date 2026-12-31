/** T-P6-325: a default export without a name. */
export default function (n: number, by = 1): number {
  return n + by
}
/** In this module nothing can name it. */
export function beside(): number { return 40 }

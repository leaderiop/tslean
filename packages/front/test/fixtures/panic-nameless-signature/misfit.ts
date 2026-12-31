// The signature claims a text, and the body gives a number.
export default function(a: string): string
export default function claims(a: string | number): string | number {
  return 1
}
export const wrong = (): number => claims("x").length

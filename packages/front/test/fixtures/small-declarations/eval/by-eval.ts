let seen = 1
export const readSeen = (): number => seen
export function run(text: string): void {
  eval(text)
}

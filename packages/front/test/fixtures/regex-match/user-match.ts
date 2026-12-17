// T-P6-44: a program type of the lib's name is not the lib's match array (`isEsLibRegExp`).
export interface RegExpMatchArray {
  readonly first: string
}
export function userMatch(m: RegExpMatchArray): string {
  return m.first
}

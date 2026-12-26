/** A match array the program gives a member: it is no list, so an empty list is no value of it. */
declare global {
  interface RegExpMatchArray {
    extra: number
  }
}
export function alone(x: RegExpMatchArray): number { return x.extra }
export function beside(x: RegExpMatchArray | []): boolean { return x === undefined }

// T-P6-87: code built at run time can write any constant, a regular expression too (`../../../regexp-constants.test.ts`).
export const ISO = /^[0-9]{4}$/

export function build(code: string): void {
  eval(code)
}

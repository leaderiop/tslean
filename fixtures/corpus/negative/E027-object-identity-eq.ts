// expect-reject: E027
export interface Cred {
  readonly user: string
  readonly permission: string
}

export const sameCred = (a: Cred, b: Cred): boolean => a === b

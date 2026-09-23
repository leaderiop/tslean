import { Effect } from "effect"

export interface Account { readonly id: string; readonly balance: number }
export type Accounts = ReadonlyArray<Account>

export const balanceOf = (accounts: Accounts, id: string): number => {
  const source = accounts.find((a) => a.id === id)
  if (source === undefined) {
    return 0
  }
  const scaled = source.balance + 0
  return scaled
}

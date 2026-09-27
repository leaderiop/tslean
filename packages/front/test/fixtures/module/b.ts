import { formatPrice } from "./a.ts"

export interface Invoice {
  readonly id: string
  readonly total: number
}

export const makeInvoice = (id: string, total: number): Invoice => ({ id, total })

export const renderInvoice = (invoice: Invoice): string => `${invoice.id}: ${formatPrice(invoice.total)}`

export const broken = (): string => eval("1 + 1")

export class ReceiptBook {
  readonly label: string

  priceFor(cents: number): string {
    return formatPrice(cents)
  }
}

export const firstIdentity = <T>(value: T): T => value

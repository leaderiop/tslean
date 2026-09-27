export const formatPrice = (cents: number): string => `${cents}c`

export const taxRate = 19

interface Internal {
  readonly secret: string
}

export const hide = (value: Internal): string => value.secret

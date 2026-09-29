// T-P0-35 fixture: switch labels compare by strict equality.

export const intLabels = (x: number): number => {
  switch (x) {
    case 1:
      return 1
    case 2:
      return 2
    default:
      return 0
  }
}

export const fractionalLabel = (x: number): number => {
  switch (x) {
    case 0.5:
      return 1
    default:
      return 0
  }
}

export const fractionalOptional = (x: number | undefined): number => {
  switch (x) {
    case 1.5:
      return 1
    default:
      return 0
  }
}

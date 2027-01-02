export const inner = (o: object): (() => Promise<object>) => async () => o

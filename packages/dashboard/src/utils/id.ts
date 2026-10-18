const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Random id from the Web Crypto API (no Math.random). */
export function nanoid(size = 10): string {
  const bytes = new Uint8Array(size)
  globalThis.crypto.getRandomValues(bytes)
  let id = ''
  for (const b of bytes) id += ALPHABET[b % ALPHABET.length]
  return id
}

export const nativeFilterId = () => `NATIVE_FILTER-${nanoid()}`
export const metricOptionName = () => `metric_${nanoid(8)}`
export const itemId = (prefix: string) => `${prefix}-${nanoid(8)}`

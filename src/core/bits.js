/**
 * Extracts word[hi:lo] as an unsigned number.
 * @param {number} word 32-bit value (signed or unsigned).
 * @param {number} hi Most significant bit of the range.
 * @param {number} lo Least significant bit of the range.
 * @returns {number}
 */
export function extractBits(word, hi, lo) {
  // Shifting the range to the top first discards the higher bits; the unsigned
  // shift back down then fills with zeros. Unlike a `(1 << width) - 1` mask,
  // this also works for a full 32-bit range.
  return (word << (31 - hi)) >>> (31 - hi + lo);
}

/**
 * Formats the low `width` bits of a value as a binary string.
 * @param {number} value
 * @param {number} width
 * @returns {string}
 */
export function toBinary(value, width) {
  return (value >>> 0).toString(2).padStart(32, '0').slice(32 - width);
}

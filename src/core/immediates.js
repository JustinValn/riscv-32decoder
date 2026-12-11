import { extractBits, toBinary } from './bits.js';
import { IMMEDIATES } from './isa.js';

/**
 * Sign-extends a value from the given bit position to 32 bits.
 * @param {number} value
 * @param {number} signBit Index of the value's sign bit.
 * @returns {number} Signed 32-bit number.
 */
export function signExtend(value, signBit) {
  // Moving the sign bit up to bit 31 lets the arithmetic right shift (>>)
  // copy it back down through all the upper bits.
  const distance = 31 - signBit;
  return (value << distance) >> distance;
}

/**
 * Reassembles the immediate of an instruction word.
 * @param {number} word Instruction word.
 * @param {string} layout Key of LAYOUTS, e.g. 'B' or 'I_SHAMT'.
 * @returns {{ imm: number|null, immSegments: Array<{ immHi: number, immLo: number,
 *   instHi: number, instLo: number, bits: string }> }} `imm` is the assembly
 *   operand value (for U-type, the upper 20 bits), or null for R-type.
 */
export function extractImmediate(word, layout) {
  const rule = IMMEDIATES[layout];
  if (!rule) {
    return { imm: null, immSegments: [] };
  }
  let assembled = 0;
  const immSegments = rule.segments.map((segment) => {
    const value = extractBits(word, segment.instHi, segment.instLo);
    assembled |= value << segment.immLo;
    return { ...segment, bits: toBinary(value, segment.instHi - segment.instLo + 1) };
  });
  const imm =
    rule.signBit === null ? assembled >>> rule.scale : signExtend(assembled, rule.signBit);
  return { imm, immSegments };
}

/**
 * Scatters an immediate into its instruction-word positions: the inverse of
 * extractImmediate. The value must already be range-checked.
 * @param {number} imm Assembly operand value.
 * @param {string} layout Key of IMMEDIATES.
 * @returns {number} Word with only the immediate bits set (may be negative;
 *   callers normalize with >>> 0).
 */
export function insertImmediate(imm, layout) {
  const rule = IMMEDIATES[layout];
  const assembled = imm << rule.scale;
  return rule.segments.reduce(
    (word, { immHi, immLo, instLo }) => word | (extractBits(assembled, immHi, immLo) << instLo),
    0,
  );
}

/**
 * Produces the values shown in the immediate reassembly steps.
 * @param {object} decoded DecodedInstruction.
 * @returns {null | { kind: 'shamt', bits: string, value: number } | { kind: 'imm',
 *   assembled: string, implicitLowBits: number, extended: string|null, value: number }}
 *   null for R-type. `implicitLowBits` counts trailing zeros that are not stored
 *   in the instruction. `extended` is null for U-type, which is already 32 bits.
 */
export function explainImmediate(decoded) {
  const rule = IMMEDIATES[decoded.layout];
  if (!rule) {
    return null;
  }
  if (decoded.layout === 'I_SHAMT') {
    return { kind: 'shamt', bits: decoded.immSegments[0].bits, value: decoded.imm };
  }
  const value = decoded.imm << rule.scale;
  const topBit = rule.signBit ?? 31;
  return {
    kind: 'imm',
    assembled: toBinary(value, topBit + 1),
    implicitLowBits: Math.min(...rule.segments.map((segment) => segment.immLo)),
    extended: rule.signBit === null ? null : toBinary(value, 32),
    value,
  };
}

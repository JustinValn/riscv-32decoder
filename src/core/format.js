import { toBinary } from './bits.js';
import { ABI_NAMES } from './isa.js';

/**
 * Names a register.
 * @param {number} number Register number, 0 to 31.
 * @param {boolean} abiNames Use the ABI name instead of the x name.
 * @returns {string}
 */
export function formatRegister(number, abiNames = false) {
  return abiNames ? ABI_NAMES[number] : `x${number}`;
}

function formatOperand(operand, decoded, abiNames) {
  switch (operand) {
    case 'rd':
    case 'rs1':
    case 'rs2':
      return formatRegister(decoded[operand], abiNames);
    case 'imm(rs1)':
      return `${decoded.imm}(${formatRegister(decoded.rs1, abiNames)})`;
    case 'upper':
      return `0x${decoded.imm.toString(16)}`;
    default:
      return `${decoded.imm}`;
  }
}

/**
 * Formats a decoded instruction as canonical assembly.
 * @param {object} decoded DecodedInstruction.
 * @param {{ abiNames?: boolean }} [options]
 * @returns {string} For example 'beq x1, x2, -8'.
 */
export function formatAssembly(decoded, { abiNames = false } = {}) {
  const operands = decoded.operands.map((operand) => formatOperand(operand, decoded, abiNames));
  return `${decoded.mnemonic} ${operands.join(', ')}`;
}

/**
 * Formats a 32-bit value as hex.
 * @param {number} word
 * @returns {string} '0x' followed by 8 uppercase hex digits.
 */
export function formatHex(word) {
  return `0x${(word >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

/**
 * Formats an instruction word in binary with a space between fields.
 * @param {object} decoded DecodedInstruction.
 * @returns {string}
 */
export function formatBinary(decoded) {
  return decoded.fields.map(({ value, hi, lo }) => toBinary(value, hi - lo + 1)).join(' ');
}

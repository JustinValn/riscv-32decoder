import { DecodeError } from './errors.js';

const HEX_WORD = /^(?:0x)?([0-9a-f]{8})$/i;
const BINARY_WORD = /^(?:0b)?([01]{32})$/i;

/**
 * Parses a 32-bit instruction word written in hex or binary. Binary digits may
 * be separated by whitespace, such as the field groups this tool displays.
 * @param {string} text User input.
 * @returns {number} Unsigned 32-bit instruction word.
 * @throws {DecodeError} EMPTY or BAD_FORMAT.
 */
export function parseMachineCode(text) {
  const trimmed = text.trim();
  if (trimmed === '') {
    throw new DecodeError('EMPTY', 'Enter an instruction.');
  }
  // The two patterns need different digit counts (8 and 32), so no input can
  // match both. Eight 0/1 digits are therefore always hex.
  const hex = HEX_WORD.exec(trimmed);
  if (hex) {
    return Number.parseInt(hex[1], 16);
  }
  // Spaces are removed only after the hex check, so spaced hex stays an error
  // and a short group like '0000 0001' is not mistaken for 8 hex digits.
  const binary = BINARY_WORD.exec(trimmed.replace(/\s+/g, ''));
  if (binary) {
    return Number.parseInt(binary[1], 2);
  }
  throw new DecodeError(
    'BAD_FORMAT',
    'Enter exactly 8 hex digits (like 0x00500093) or 32 binary digits.',
  );
}

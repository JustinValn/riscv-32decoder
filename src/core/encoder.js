import { EncodeError } from './errors.js';
import { insertImmediate } from './immediates.js';
import { ABI_NAMES, FIELD_POSITIONS, IMMEDIATES, INSTRUCTIONS, REGISTER_ALIASES } from './isa.js';

const REGISTER_NUMBERS = new Map([
  ...ABI_NAMES.map((name, number) => [name, number]),
  ...ABI_NAMES.map((_, number) => [`x${number}`, number]),
  ...Object.entries(REGISTER_ALIASES),
]);

const DECIMAL = /^[+-]?\d+$/;
const HEX = /^-?0x[0-9a-f]+$/i;
const MEMORY_OPERAND = /^([^()]+)\(([^()]+)\)$/;

function parseRegister(token) {
  const number = REGISTER_NUMBERS.get(token.toLowerCase());
  if (number === undefined) {
    throw new EncodeError(
      'BAD_REGISTER',
      `"${token}" is not a valid register (use x0–x31 or an ABI name).`,
    );
  }
  return number;
}

function parseImmediate(token, { mnemonic, layout }) {
  if (!DECIMAL.test(token) && !HEX.test(token)) {
    throw new EncodeError(
      'BAD_IMMEDIATE',
      `"${token}" is not a valid immediate (use decimal or 0x hex).`,
    );
  }
  // BigInt keeps very large inputs exact, so the range error repeats the value
  // the user typed. It does not accept a sign before 0x, so split the sign off.
  const magnitude = BigInt(token.replace(/^[+-]/, ''));
  const value = token.startsWith('-') ? -magnitude : magnitude;

  const { min, max, even } = IMMEDIATES[layout];
  if (value < min || value > max) {
    throw new EncodeError(
      'IMM_RANGE',
      `Immediate ${value} is out of range for ${mnemonic} (${min} to ${max}).`,
    );
  }
  if (even && value % 2n !== 0n) {
    throw new EncodeError(
      'ODD_OFFSET',
      `Offset ${value} must be even (targets are 2-byte aligned).`,
    );
  }
  return Number(value);
}

function parseOperand(operand, token, instruction) {
  switch (operand) {
    case 'rd':
    case 'rs1':
    case 'rs2':
      return { [operand]: parseRegister(token) };
    case 'imm(rs1)': {
      const [, imm = '', rs1 = ''] = (MEMORY_OPERAND.exec(token) ?? []).map((part) => part.trim());
      if (imm === '' || rs1 === '') {
        throw new EncodeError('BAD_MEMORY_OPERAND', 'Expected a memory operand like 8(x2).');
      }
      return { imm: parseImmediate(imm, instruction), rs1: parseRegister(rs1) };
    }
    default:
      return { imm: parseImmediate(token, instruction) };
  }
}

/**
 * Encodes one line of RV32I assembly.
 * @param {string} assemblyText For example 'sw x5, 12(x2)'.
 * @returns {number} Unsigned 32-bit instruction word.
 * @throws {EncodeError} See §5.2 of the spec for the codes.
 */
export function encode(assemblyText) {
  const text = assemblyText.trim();
  if (text === '') {
    throw new EncodeError('EMPTY', 'Enter an instruction.');
  }

  const [mnemonicToken] = text.split(/\s/, 1);
  const instruction = INSTRUCTIONS.find(
    (entry) => entry.mnemonic === mnemonicToken.toLowerCase(),
  );
  if (!instruction) {
    throw new EncodeError(
      'UNKNOWN_MNEMONIC',
      `"${mnemonicToken}" is not an instruction this tool supports. ` +
        'It only knows the basic RV32I set (like add, lw, and beq), so multiply, divide, and shortcuts like nop or li will not work.',
    );
  }

  const { mnemonic, operands, layout } = instruction;
  const operandText = text.slice(mnemonicToken.length).trim();
  const tokens = operandText === '' ? [] : operandText.split(',').map((token) => token.trim());
  if (tokens.length !== operands.length) {
    throw new EncodeError(
      'OPERAND_COUNT',
      `${mnemonic} expects ${operands.length} operands: ${mnemonic} ${operands.join(', ')}.`,
    );
  }

  const { opcode, funct3, funct7 } = instruction;
  const values = { opcode, funct3, funct7 };
  operands.forEach((operand, index) => {
    Object.assign(values, parseOperand(operand, tokens[index], instruction));
  });

  let word = layout in IMMEDIATES ? insertImmediate(values.imm, layout) : 0;
  for (const [name, { lo }] of Object.entries(FIELD_POSITIONS)) {
    // Fields this format lacks are null or undefined and contribute no bits.
    word |= (values[name] ?? 0) << lo;
  }
  // Bitwise operators return signed results; >>> 0 makes the word unsigned.
  return word >>> 0;
}

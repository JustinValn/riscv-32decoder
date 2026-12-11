import { describe, expect, it } from 'vitest';
import { encode } from '../src/core/encoder.js';
import { EncodeError } from '../src/core/errors.js';
import { captureError, ENCODE_VECTORS } from './vectors.js';

describe('encode', () => {
  it.each(ENCODE_VECTORS)('encodes "%s"', (text, word) => {
    expect(encode(text)).toBe(word);
  });

  it.each([
    ['  addi\tx1 ,\tx0,5  ', 0x00500093],
    ['LW X5, 8 ( SP )', 0x00812283],
    ['addi x1, x0, +5', 0x00500093],
    ['addi x1, x0, -0x10', 0xff000093],
    ['addi x1, x0, 0X10', 0x01000093],
    ['addi s0, x0, 0', 0x00000413],
    ['addi fp, x0, 0', 0x00000413],
    ['jalr x0, 0(x1)', 0x00008067],
    ['addi x0, x0, 0', 0x00000013],
    ['slli x1, x2, 31', 0x01f11093],
    ['lui x5, 0', 0x000002b7],
  ])('accepts %j', (text, word) => {
    expect(encode(text)).toBe(word);
  });
});

describe('encode errors', () => {
  const register = (token) => `"${token}" is not a valid register (use x0–x31 or an ABI name).`;
  const immediate = (token) => `"${token}" is not a valid immediate (use decimal or 0x hex).`;
  const mnemonic = (token) =>
    `"${token}" is not an instruction this tool supports. It only knows the basic RV32I set (like add, lw, and beq), so multiply, divide, and shortcuts like nop or li will not work.`;
  const memory = 'Expected a memory operand like 8(x2).';

  it.each([
    ['', 'EMPTY', 'Enter an instruction.'],
    ['  \t ', 'EMPTY', 'Enter an instruction.'],
    ['mul x1, x2, x3', 'UNKNOWN_MNEMONIC', mnemonic('mul')],
    ['nop', 'UNKNOWN_MNEMONIC', mnemonic('nop')],
    ['add x1, x2', 'OPERAND_COUNT', 'add expects 3 operands: add rd, rs1, rs2.'],
    ['add x1 x2, x3', 'OPERAND_COUNT', 'add expects 3 operands: add rd, rs1, rs2.'],
    ['add x1, x2, x3,', 'OPERAND_COUNT', 'add expects 3 operands: add rd, rs1, rs2.'],
    ['lw', 'OPERAND_COUNT', 'lw expects 2 operands: lw rd, imm(rs1).'],
    ['add x32, x1, x2', 'BAD_REGISTER', register('x32')],
    ['add x01, x1, x2', 'BAD_REGISTER', register('x01')],
    ['add x1,, x2', 'BAD_REGISTER', register('')],
    ['lw x5, 8(y2)', 'BAD_REGISTER', register('y2')],
    ['addi x1, x0, abc', 'BAD_IMMEDIATE', immediate('abc')],
    ['addi x1, x0, 1.5', 'BAD_IMMEDIATE', immediate('1.5')],
    ['addi x1, x0, 0x', 'BAD_IMMEDIATE', immediate('0x')],
    ['lw x5, q(x2)', 'BAD_IMMEDIATE', immediate('q')],
    ['addi x1, x0, 2048', 'IMM_RANGE', 'Immediate 2048 is out of range for addi (-2048 to 2047).'],
    ['addi x1, x0, -2049', 'IMM_RANGE', 'Immediate -2049 is out of range for addi (-2048 to 2047).'],
    ['addi x1, x0, 0xFFF', 'IMM_RANGE', 'Immediate 4095 is out of range for addi (-2048 to 2047).'],
    [
      'addi x1, x0, 99999999999999999999',
      'IMM_RANGE',
      'Immediate 99999999999999999999 is out of range for addi (-2048 to 2047).',
    ],
    ['beq x1, x2, 3', 'ODD_OFFSET', 'Offset 3 must be even (targets are 2-byte aligned).'],
    ['jal x1, -3', 'ODD_OFFSET', 'Offset -3 must be even (targets are 2-byte aligned).'],
    ['beq x1, x2, 4096', 'IMM_RANGE', 'Immediate 4096 is out of range for beq (-4096 to 4094).'],
    ['jal x1, 1048576', 'IMM_RANGE', 'Immediate 1048576 is out of range for jal (-1048576 to 1048574).'],
    ['slli x1, x2, 32', 'IMM_RANGE', 'Immediate 32 is out of range for slli (0 to 31).'],
    ['srai x1, x2, -1', 'IMM_RANGE', 'Immediate -1 is out of range for srai (0 to 31).'],
    ['lui x5, 0x100000', 'IMM_RANGE', 'Immediate 1048576 is out of range for lui (0 to 1048575).'],
    ['lui x5, -1', 'IMM_RANGE', 'Immediate -1 is out of range for lui (0 to 1048575).'],
    ['lw x5, 8 x2', 'BAD_MEMORY_OPERAND', memory],
    ['lw x5, (x2)', 'BAD_MEMORY_OPERAND', memory],
    ['lw x5, 8()', 'BAD_MEMORY_OPERAND', memory],
    ['lw x5, 8', 'BAD_MEMORY_OPERAND', memory],
    ['jalr x0, x1', 'BAD_MEMORY_OPERAND', memory],
  ])('rejects %j with %s', (text, code, message) => {
    const error = captureError(() => encode(text));
    expect(error).toBeInstanceOf(EncodeError);
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
  });
});

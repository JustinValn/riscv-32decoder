import { describe, expect, it } from 'vitest';
import { SIGNAL_MEANINGS } from '../src/core/control.js';
import { decode } from '../src/core/decoder.js';
import { encode } from '../src/core/encoder.js';

const SIGNALS = [
  'RegWrite', 'ALUSrcA', 'ALUSrcB', 'MemRead', 'MemWrite', 'WBSel', 'Branch', 'Jump', 'ALUOp',
];

// The table in R6.1, followed by the ALU operation and next PC from R6.3.
const CASES = [
  ['sub x3, x1, x2', [1, 'rs1', 'rs2', 0, 0, 'ALU', 0, 0, '10'], 'sub', 'PC + 4'],
  ['addi x1, x0, -1', [1, 'rs1', 'imm', 0, 0, 'ALU', 0, 0, '11'], 'add', 'PC + 4'],
  ['srai x1, x2, 3', [1, 'rs1', 'imm', 0, 0, 'ALU', 0, 0, '11'], 'sra', 'PC + 4'],
  ['lw x5, 8(x2)', [1, 'rs1', 'imm', 1, 0, 'Mem', 0, 0, '00'], 'add', 'PC + 4'],
  ['sw x5, 12(x2)', [0, 'rs1', 'imm', 0, 1, 'X', 0, 0, '00'], 'add', 'PC + 4'],
  [
    'beq x1, x2, -8',
    [0, 'rs1', 'rs2', 0, 0, 'X', 1, 0, '01'],
    'compare (rs1 == rs2)',
    'PC + (-8) if rs1 == rs2, else PC + 4',
  ],
  ['jal x1, 16', [1, 'X', 'X', 0, 0, 'PC+4', 0, 1, 'X'], 'none', 'PC + 16'],
  ['jalr x0, 0(x1)', [1, 'rs1', 'imm', 0, 0, 'PC+4', 0, 1, '00'], 'add', '(rs1 + 0) & ~1'],
  ['lui x5, 0x12345', [1, 'zero', 'imm', 0, 0, 'ALU', 0, 0, '00'], 'add', 'PC + 4'],
  ['auipc x10, 0x1', [1, 'PC', 'imm', 0, 0, 'ALU', 0, 0, '00'], 'add', 'PC + 4'],
];

describe('control signals', () => {
  it.each(CASES)('derives every signal for "%s"', (assembly, values, aluOperation, nextPc) => {
    expect(decode(encode(assembly)).control).toEqual({
      ...Object.fromEntries(SIGNALS.map((name, index) => [name, values[index]])),
      aluOperation,
      nextPc,
    });
  });

  it.each([
    ['bne', 'compare (rs1 != rs2)'],
    ['blt', 'compare (rs1 < rs2, signed)'],
    ['bge', 'compare (rs1 >= rs2, signed)'],
    ['bltu', 'compare (rs1 < rs2, unsigned)'],
    ['bgeu', 'compare (rs1 >= rs2, unsigned)'],
  ])('describes the comparison of %s', (mnemonic, expected) => {
    expect(decode(encode(`${mnemonic} x1, x2, 8`)).control.aluOperation).toBe(expected);
  });

  it.each([
    ['sltiu x1, x2, 3', 'sltu'],
    ['slti x1, x2, 3', 'slt'],
    ['andi x1, x2, 3', 'and'],
    ['sltu x1, x2, x3', 'sltu'],
    ['sra x1, x2, x3', 'sra'],
  ])('names the ALU operation of "%s"', (assembly, expected) => {
    expect(decode(encode(assembly)).control.aluOperation).toBe(expected);
  });

  it('has a description for every signal, in table order', () => {
    expect(Object.keys(SIGNAL_MEANINGS)).toEqual(SIGNALS);
  });
});

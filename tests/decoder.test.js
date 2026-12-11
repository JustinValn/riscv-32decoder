import { describe, expect, it } from 'vitest';
import { decode } from '../src/core/decoder.js';
import { describeField } from '../src/core/describe.js';
import { DecodeError } from '../src/core/errors.js';
import { formatAssembly } from '../src/core/format.js';
import { parseMachineCode } from '../src/core/input.js';
import { INSTRUCTIONS } from '../src/core/isa.js';
import { captureError, DECODE_VECTORS } from './vectors.js';

// The table in R3.1, written out independently of src/core/isa.js.
// Each word is the instruction with every register and immediate bit set to 0.
const ALL_INSTRUCTIONS = [
  ['lui', 'U', 0x00000037], ['auipc', 'U', 0x00000017],
  ['jal', 'J', 0x0000006f], ['jalr', 'I', 0x00000067],
  ['beq', 'B', 0x00000063], ['bne', 'B', 0x00001063],
  ['blt', 'B', 0x00004063], ['bge', 'B', 0x00005063],
  ['bltu', 'B', 0x00006063], ['bgeu', 'B', 0x00007063],
  ['lb', 'I', 0x00000003], ['lh', 'I', 0x00001003], ['lw', 'I', 0x00002003],
  ['lbu', 'I', 0x00004003], ['lhu', 'I', 0x00005003],
  ['sb', 'S', 0x00000023], ['sh', 'S', 0x00001023], ['sw', 'S', 0x00002023],
  ['addi', 'I', 0x00000013], ['slti', 'I', 0x00002013], ['sltiu', 'I', 0x00003013],
  ['xori', 'I', 0x00004013], ['ori', 'I', 0x00006013], ['andi', 'I', 0x00007013],
  ['slli', 'I', 0x00001013], ['srli', 'I', 0x00005013], ['srai', 'I', 0x40005013],
  ['add', 'R', 0x00000033], ['sub', 'R', 0x40000033], ['sll', 'R', 0x00001033],
  ['slt', 'R', 0x00002033], ['sltu', 'R', 0x00003033], ['xor', 'R', 0x00004033],
  ['srl', 'R', 0x00005033], ['sra', 'R', 0x40005033], ['or', 'R', 0x00006033],
  ['and', 'R', 0x00007033],
];

describe('decode', () => {
  it('supports exactly the 37 instructions of R3.1', () => {
    expect(ALL_INSTRUCTIONS).toHaveLength(37);
    expect(INSTRUCTIONS.map((entry) => entry.mnemonic).sort()).toEqual(
      ALL_INSTRUCTIONS.map(([mnemonic]) => mnemonic).sort(),
    );
  });

  it.each(ALL_INSTRUCTIONS)('identifies %s', (mnemonic, format, word) => {
    expect(decode(word)).toMatchObject({ mnemonic, format, word });
  });

  it.each(DECODE_VECTORS)('decodes %i to "%s"', (word, assembly) => {
    expect(formatAssembly(decode(word))).toBe(assembly);
  });

  it('accepts a word that a bitwise operation made negative', () => {
    expect(decode(0xfe208ce3 | 0).word).toBe(0xfe208ce3);
  });

  it('exposes the fields of an R-type instruction from bit 31 down', () => {
    expect(decode(0x402081b3).fields).toEqual([
      { name: 'funct7', hi: 31, lo: 25, value: 0b0100000, category: 'funct7' },
      { name: 'rs2', hi: 24, lo: 20, value: 2, category: 'rs2' },
      { name: 'rs1', hi: 19, lo: 15, value: 1, category: 'rs1' },
      { name: 'funct3', hi: 14, lo: 12, value: 0, category: 'funct3' },
      { name: 'rd', hi: 11, lo: 7, value: 3, category: 'rd' },
      { name: 'opcode', hi: 6, lo: 0, value: 0b0110011, category: 'opcode' },
    ]);
  });

  it.each(ALL_INSTRUCTIONS)('covers all 32 bits of %s without gaps', (_, __, word) => {
    let next = 31;
    for (const { hi, lo } of decode(word).fields) {
      expect(hi).toBe(next);
      next = lo - 1;
    }
    expect(next).toBe(-1);
  });

  it('uses null for operands the format does not have', () => {
    expect(decode(0x002081b3)).toMatchObject({ rd: 3, rs1: 1, rs2: 2, imm: null, immSegments: [] });
    expect(decode(0x00512623)).toMatchObject({ rd: null, rs1: 2, rs2: 5, imm: 12 });
    expect(decode(0x123452b7)).toMatchObject({ rd: 5, rs1: null, rs2: null, imm: 0x12345 });
    expect(decode(0x40315093)).toMatchObject({ rd: 1, rs1: 2, rs2: null, imm: 3 });
  });
});

describe('decode errors', () => {
  it.each([
    ['0x00000000', 'ALL_ZERO', '0x00000000 is defined as an illegal instruction in RISC-V.'],
    [
      '0x00000001',
      'COMPRESSED',
      'Bits 1–0 are not 11, so this is a 16-bit compressed (RVC) instruction, which this tool does not support.',
    ],
    [
      '0x00000073',
      'UNSUPPORTED',
      'SYSTEM instructions (opcode 0b1110011) are not supported by this tool.',
    ],
    [
      '0x0000000F',
      'UNSUPPORTED',
      'FENCE instructions (opcode 0b0001111) are not supported by this tool.',
    ],
    ['0xFFFFFFFF', 'UNKNOWN_OPCODE', 'Unknown opcode 0b1111111: not an RV32I instruction.'],
    [
      '0x02000033',
      'BAD_FUNCT',
      'Invalid funct3/funct7 for opcode 0b0110011 (funct3=0b000, funct7=0b0000001).',
    ],
    ['0x00003003', 'BAD_FUNCT', 'Invalid funct3/funct7 for opcode 0b0000011 (funct3=0b011).'],
    ['0x00002063', 'BAD_FUNCT', 'Invalid funct3/funct7 for opcode 0b1100011 (funct3=0b010).'],
    [
      '0x40001013',
      'BAD_FUNCT',
      'Invalid funct3/funct7 for opcode 0b0010011 (funct3=0b001, funct7=0b0100000).',
    ],
    ['0x00001067', 'BAD_FUNCT', 'Invalid funct3/funct7 for opcode 0b1100111 (funct3=0b001).'],
  ])('rejects %s with %s', (text, code, message) => {
    const error = captureError(() => decode(parseMachineCode(text)));
    expect(error).toBeInstanceOf(DecodeError);
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
  });
});

describe('descriptions', () => {
  it.each([
    [0x002081b3, 'Sets x3 to x1 + x2.'],
    [0x00812283, 'Loads a 32-bit word from memory address x2 + 8 into x5.'],
    [0xfe208ce3, 'If x1 equals x2, jumps to PC − 8; otherwise continues to PC + 4.'],
    [0xfff58503, 'Loads a byte, sign-extended to 32 bits, from memory address x11 − 1 into x10.'],
    [0x00512623, 'Stores the 32-bit word in x5 to memory address x2 + 12.'],
    [0x010000ef, 'Jumps to PC + 16 and saves the return address (PC + 4) in x1.'],
    [0x00008067, 'Jumps to x1 + 0 (with bit 0 cleared) without saving a return address.'],
    [0x00000013, 'Sets x0 to x0 + 0, but x0 always reads as 0, so the result is discarded.'],
    [
      0xfff13093,
      'Sets x1 to 1 if x2 < 4294967295, the sign-extended −1 (unsigned comparison), otherwise 0.',
    ],
  ])('describes %i', (word, sentence) => {
    expect(decode(word).description).toBe(sentence);
  });

  it.each(ALL_INSTRUCTIONS)('produces a complete sentence for %s', (_, __, word) => {
    const { description } = decode(word);
    expect(description).toMatch(/^[A-Z].*\.$/);
    expect(description).not.toMatch(/undefined|null|NaN/);
  });

  it('explains each field of the field table', () => {
    const decoded = decode(0x002081b3);
    const meanings = decoded.fields.map((field) => describeField(decoded, field));
    expect(meanings).toEqual([
      '0000000 (add)',
      'x2 (sp)',
      'x1 (ra)',
      '000 (add/sub)',
      'x3 (gp)',
      '0110011 (OP: R-type ALU)',
    ]);
    expect(describeField(decoded, decoded.fields[4], { abiNames: true })).toBe('gp (x3)');
  });
});

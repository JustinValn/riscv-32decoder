/*
 * Single source of truth for the RV32I encoding. The decoder, encoder, UI, and
 * tests all read these tables; no other file hard-codes an opcode, a funct
 * value, or a bit position.
 */

/** Opcode names. `unsupported` marks real RV32I opcodes this tool rejects. */
export const OPCODES = {
  LUI: { value: 0b0110111, meaning: 'LUI: load upper immediate' },
  AUIPC: { value: 0b0010111, meaning: 'AUIPC: add upper immediate to PC' },
  JAL: { value: 0b1101111, meaning: 'JAL: jump and link' },
  JALR: { value: 0b1100111, meaning: 'JALR: jump and link register' },
  BRANCH: { value: 0b1100011, meaning: 'BRANCH: conditional branch' },
  LOAD: { value: 0b0000011, meaning: 'LOAD: read memory' },
  STORE: { value: 0b0100011, meaning: 'STORE: write memory' },
  OP_IMM: { value: 0b0010011, meaning: 'OP-IMM: I-type ALU' },
  OP: { value: 0b0110011, meaning: 'OP: R-type ALU' },
  FENCE: { value: 0b0001111, meaning: 'FENCE', unsupported: true },
  SYSTEM: { value: 0b1110011, meaning: 'SYSTEM', unsupported: true },
};

/**
 * Instruction groups. Every instruction in a group shares an opcode, a format,
 * an operand order, and a row of the control signal table (control.js).
 * `operands` is both the canonical operand order and the encoder's grammar.
 */
export const GROUPS = {
  lui: { opcode: OPCODES.LUI.value, format: 'U', operands: ['rd', 'upper'] },
  auipc: { opcode: OPCODES.AUIPC.value, format: 'U', operands: ['rd', 'upper'] },
  jal: { opcode: OPCODES.JAL.value, format: 'J', operands: ['rd', 'offset'] },
  jalr: { opcode: OPCODES.JALR.value, format: 'I', operands: ['rd', 'imm(rs1)'] },
  branch: { opcode: OPCODES.BRANCH.value, format: 'B', operands: ['rs1', 'rs2', 'offset'] },
  load: { opcode: OPCODES.LOAD.value, format: 'I', operands: ['rd', 'imm(rs1)'] },
  store: { opcode: OPCODES.STORE.value, format: 'S', operands: ['rs2', 'imm(rs1)'] },
  immAlu: { opcode: OPCODES.OP_IMM.value, format: 'I', operands: ['rd', 'rs1', 'imm'] },
  // Shift-immediates are I-type, but their immediate area is funct7 + shamt.
  immShift: {
    opcode: OPCODES.OP_IMM.value,
    format: 'I',
    layout: 'I_SHAMT',
    operands: ['rd', 'rs1', 'shamt'],
  },
  regAlu: { opcode: OPCODES.OP.value, format: 'R', operands: ['rd', 'rs1', 'rs2'] },
};

// `funct3` and `funct7` are null when the instruction has no such field.
// `alu` is the ALU operation for register/immediate arithmetic.
// `condition` describes when a branch is taken.
const ROWS = [
  { mnemonic: 'lui', group: 'lui' },
  { mnemonic: 'auipc', group: 'auipc' },
  { mnemonic: 'jal', group: 'jal' },
  { mnemonic: 'jalr', group: 'jalr', funct3: 0b000 },

  { mnemonic: 'beq', group: 'branch', funct3: 0b000, condition: { test: 'rs1 == rs2' } },
  { mnemonic: 'bne', group: 'branch', funct3: 0b001, condition: { test: 'rs1 != rs2' } },
  { mnemonic: 'blt', group: 'branch', funct3: 0b100, condition: { test: 'rs1 < rs2', compare: 'signed' } },
  { mnemonic: 'bge', group: 'branch', funct3: 0b101, condition: { test: 'rs1 >= rs2', compare: 'signed' } },
  { mnemonic: 'bltu', group: 'branch', funct3: 0b110, condition: { test: 'rs1 < rs2', compare: 'unsigned' } },
  { mnemonic: 'bgeu', group: 'branch', funct3: 0b111, condition: { test: 'rs1 >= rs2', compare: 'unsigned' } },

  { mnemonic: 'lb', group: 'load', funct3: 0b000 },
  { mnemonic: 'lh', group: 'load', funct3: 0b001 },
  { mnemonic: 'lw', group: 'load', funct3: 0b010 },
  { mnemonic: 'lbu', group: 'load', funct3: 0b100 },
  { mnemonic: 'lhu', group: 'load', funct3: 0b101 },

  { mnemonic: 'sb', group: 'store', funct3: 0b000 },
  { mnemonic: 'sh', group: 'store', funct3: 0b001 },
  { mnemonic: 'sw', group: 'store', funct3: 0b010 },

  { mnemonic: 'addi', group: 'immAlu', funct3: 0b000, alu: 'add' },
  { mnemonic: 'slti', group: 'immAlu', funct3: 0b010, alu: 'slt' },
  { mnemonic: 'sltiu', group: 'immAlu', funct3: 0b011, alu: 'sltu' },
  { mnemonic: 'xori', group: 'immAlu', funct3: 0b100, alu: 'xor' },
  { mnemonic: 'ori', group: 'immAlu', funct3: 0b110, alu: 'or' },
  { mnemonic: 'andi', group: 'immAlu', funct3: 0b111, alu: 'and' },

  { mnemonic: 'slli', group: 'immShift', funct3: 0b001, funct7: 0b0000000, alu: 'sll' },
  { mnemonic: 'srli', group: 'immShift', funct3: 0b101, funct7: 0b0000000, alu: 'srl' },
  { mnemonic: 'srai', group: 'immShift', funct3: 0b101, funct7: 0b0100000, alu: 'sra' },

  { mnemonic: 'add', group: 'regAlu', funct3: 0b000, funct7: 0b0000000, alu: 'add' },
  { mnemonic: 'sub', group: 'regAlu', funct3: 0b000, funct7: 0b0100000, alu: 'sub' },
  { mnemonic: 'sll', group: 'regAlu', funct3: 0b001, funct7: 0b0000000, alu: 'sll' },
  { mnemonic: 'slt', group: 'regAlu', funct3: 0b010, funct7: 0b0000000, alu: 'slt' },
  { mnemonic: 'sltu', group: 'regAlu', funct3: 0b011, funct7: 0b0000000, alu: 'sltu' },
  { mnemonic: 'xor', group: 'regAlu', funct3: 0b100, funct7: 0b0000000, alu: 'xor' },
  { mnemonic: 'srl', group: 'regAlu', funct3: 0b101, funct7: 0b0000000, alu: 'srl' },
  { mnemonic: 'sra', group: 'regAlu', funct3: 0b101, funct7: 0b0100000, alu: 'sra' },
  { mnemonic: 'or', group: 'regAlu', funct3: 0b110, funct7: 0b0000000, alu: 'or' },
  { mnemonic: 'and', group: 'regAlu', funct3: 0b111, funct7: 0b0000000, alu: 'and' },
];

/** The 37 supported instructions, each merged with its group's properties. */
export const INSTRUCTIONS = ROWS.map((row) => {
  const group = GROUPS[row.group];
  return {
    funct3: null,
    funct7: null,
    ...row,
    opcode: group.opcode,
    format: group.format,
    layout: group.layout ?? group.format,
    operands: group.operands,
  };
});

/** Positions of the non-immediate fields: identical in every format that has them. */
export const FIELD_POSITIONS = {
  funct7: { hi: 31, lo: 25 },
  rs2: { hi: 24, lo: 20 },
  rs1: { hi: 19, lo: 15 },
  funct3: { hi: 14, lo: 12 },
  rd: { hi: 11, lo: 7 },
  opcode: { hi: 6, lo: 0 },
};

const fixed = (name) => ({ name, ...FIELD_POSITIONS[name], category: name });
const immediate = (name, hi, lo) => ({ name, hi, lo, category: 'imm' });

/** Fields of each layout, from bit 31 down to bit 0. */
export const LAYOUTS = {
  R: [fixed('funct7'), fixed('rs2'), fixed('rs1'), fixed('funct3'), fixed('rd'), fixed('opcode')],
  I: [
    immediate('imm[11:5]', 31, 25),
    immediate('imm[4:0]', 24, 20),
    fixed('rs1'),
    fixed('funct3'),
    fixed('rd'),
    fixed('opcode'),
  ],
  I_SHAMT: [
    fixed('funct7'),
    immediate('shamt', 24, 20),
    fixed('rs1'),
    fixed('funct3'),
    fixed('rd'),
    fixed('opcode'),
  ],
  S: [
    immediate('imm[11:5]', 31, 25),
    fixed('rs2'),
    fixed('rs1'),
    fixed('funct3'),
    immediate('imm[4:0]', 11, 7),
    fixed('opcode'),
  ],
  B: [
    immediate('imm[12|10:5]', 31, 25),
    fixed('rs2'),
    fixed('rs1'),
    fixed('funct3'),
    immediate('imm[4:1|11]', 11, 7),
    fixed('opcode'),
  ],
  U: [immediate('imm[31:12]', 31, 12), fixed('rd'), fixed('opcode')],
  J: [immediate('imm[20|10:1|11|19:12]', 31, 12), fixed('rd'), fixed('opcode')],
};

const segment = (immHi, immLo, instHi, instLo) => ({ immHi, immLo, instHi, instLo });

/**
 * How each layout's immediate is scattered through the instruction word.
 * - `segments`: which instruction bits supply which immediate bits.
 * - `signBit`: immediate bit to sign-extend from, or null if unsigned.
 * - `scale`: the assembly operand is the immediate shifted right by this much.
 *   Only U-type uses it, because its operand is the upper 20 bits.
 * - `min`, `max`, `even`: the operand values the encoder accepts.
 */
export const IMMEDIATES = {
  I: { segments: [segment(11, 0, 31, 20)], signBit: 11, scale: 0, min: -2048, max: 2047, even: false },
  I_SHAMT: { segments: [segment(4, 0, 24, 20)], signBit: null, scale: 0, min: 0, max: 31, even: false },
  S: {
    segments: [segment(11, 5, 31, 25), segment(4, 0, 11, 7)],
    signBit: 11,
    scale: 0,
    min: -2048,
    max: 2047,
    even: false,
  },
  B: {
    segments: [segment(12, 12, 31, 31), segment(11, 11, 7, 7), segment(10, 5, 30, 25), segment(4, 1, 11, 8)],
    signBit: 12,
    scale: 0,
    min: -4096,
    max: 4094,
    even: true,
  },
  U: { segments: [segment(31, 12, 31, 12)], signBit: null, scale: 12, min: 0, max: 0xfffff, even: false },
  J: {
    segments: [segment(20, 20, 31, 31), segment(19, 12, 19, 12), segment(11, 11, 20, 20), segment(10, 1, 30, 21)],
    signBit: 20,
    scale: 0,
    min: -1048576,
    max: 1048574,
    even: true,
  },
};

/** ABI register names; the array index is the register number. */
export const ABI_NAMES = [
  'zero', 'ra', 'sp', 'gp', 'tp', 't0', 't1', 't2',
  's0', 's1', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5',
  'a6', 'a7', 's2', 's3', 's4', 's5', 's6', 's7',
  's8', 's9', 's10', 's11', 't3', 't4', 't5', 't6',
];

/** Extra names accepted on input but never used for output. */
export const REGISTER_ALIASES = { fp: 8 };

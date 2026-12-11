import { toBinary } from './bits.js';
import { formatHex, formatRegister } from './format.js';
import { ABI_NAMES, INSTRUCTIONS, OPCODES } from './isa.js';

const MINUS = '−';

const ARITHMETIC = {
  add: (a, b) => `${a} + ${b}`,
  sub: (a, b) => `${a} ${MINUS} ${b}`,
  xor: (a, b) => `${a} XOR ${b} (bitwise)`,
  or: (a, b) => `${a} OR ${b} (bitwise)`,
  and: (a, b) => `${a} AND ${b} (bitwise)`,
  slt: (a, b) => `1 if ${a} < ${b} (signed comparison), otherwise 0`,
  sltu: (a, b) => `1 if ${a} < ${b} (unsigned comparison), otherwise 0`,
  sll: (a, b) => `${a} shifted left by ${b}, filling with zeros`,
  srl: (a, b) => `${a} shifted right by ${b}, filling with zeros`,
  sra: (a, b) => `${a} shifted right by ${b}, filling with copies of the sign bit`,
};

const SHIFTS = new Set(['sll', 'srl', 'sra']);

const LOADS = {
  lb: 'a byte, sign-extended to 32 bits,',
  lh: 'a 16-bit halfword, sign-extended to 32 bits,',
  lw: 'a 32-bit word',
  lbu: 'a byte, zero-extended to 32 bits,',
  lhu: 'a 16-bit halfword, zero-extended to 32 bits,',
};

const STORES = {
  sb: 'the low byte of',
  sh: 'the low 16-bit halfword of',
  sw: 'the 32-bit word in',
};

const COMPARISONS = {
  beq: 'equals',
  bne: 'does not equal',
  blt: 'is less than',
  bge: 'is greater than or equal to',
  bltu: 'is less than',
  bgeu: 'is greater than or equal to',
};

/** Writes base + offset, turning a negative offset into a subtraction. */
function addOffset(base, offset) {
  return offset < 0 ? `${base} ${MINUS} ${-offset}` : `${base} + ${offset}`;
}

function formatSigned(value) {
  return value < 0 ? `${MINUS}${-value}` : `${value}`;
}

function describeArithmetic({ alu, group, imm }, rd, rs1, rs2) {
  let result;
  if (alu === 'add' && group === 'immAlu') {
    result = addOffset(rs1, imm);
  } else if (alu === 'sltu' && group === 'immAlu' && imm < 0) {
    // sltiu sign-extends its immediate, then compares it as unsigned.
    result = ARITHMETIC.sltu(rs1, `${imm >>> 0}, the sign-extended ${formatSigned(imm)}`);
  } else if (SHIFTS.has(alu) && group === 'regAlu') {
    result = ARITHMETIC[alu](rs1, `the low 5 bits of ${rs2}`);
  } else if (SHIFTS.has(alu)) {
    result = ARITHMETIC[alu](rs1, imm === 1 ? '1 bit' : `${imm} bits`);
  } else {
    result = ARITHMETIC[alu](rs1, rs2 ?? formatSigned(imm));
  }
  return `Sets ${rd} to ${result}.`;
}

function describeAction(decoded, rd, rs1, rs2) {
  const { group, mnemonic, imm, condition } = decoded;
  // Jumping with rd = x0 is the standard way to discard the return address.
  const link =
    decoded.rd === 0
      ? ' without saving a return address'
      : ` and saves the return address (PC + 4) in ${rd}`;
  switch (group) {
    case 'lui':
      return `Sets ${rd} to ${formatHex(imm << 12)} (the immediate in the upper 20 bits, zeros below).`;
    case 'auipc':
      return `Sets ${rd} to PC + ${formatHex(imm << 12)} (the immediate in the upper 20 bits, zeros below).`;
    case 'jal':
      return `Jumps to ${addOffset('PC', imm)}${link}.`;
    case 'jalr':
      return `Jumps to ${addOffset(rs1, imm)} (with bit 0 cleared)${link}.`;
    case 'branch': {
      const compare = condition.compare ? ` (${condition.compare} comparison)` : '';
      const test = `${rs1} ${COMPARISONS[mnemonic]} ${rs2}${compare}`;
      return `If ${test}, jumps to ${addOffset('PC', imm)}; otherwise continues to PC + 4.`;
    }
    case 'load':
      return `Loads ${LOADS[mnemonic]} from memory address ${addOffset(rs1, imm)} into ${rd}.`;
    case 'store':
      return `Stores ${STORES[mnemonic]} ${rs2} to memory address ${addOffset(rs1, imm)}.`;
    default:
      return describeArithmetic(decoded, rd, rs1, rs2);
  }
}

/**
 * Describes in plain English what an instruction does.
 * @param {object} decoded DecodedInstruction.
 * @param {{ abiNames?: boolean }} [options]
 * @returns {string} One sentence.
 */
export function describeInstruction(decoded, { abiNames = false } = {}) {
  const [rd, rs1, rs2] = [decoded.rd, decoded.rs1, decoded.rs2].map((register) =>
    register === null ? null : formatRegister(register, abiNames),
  );
  const sentence = describeAction(decoded, rd, rs1, rs2);
  const isJump = decoded.group === 'jal' || decoded.group === 'jalr';
  if (decoded.rd !== 0 || isJump) {
    return sentence;
  }
  return `${sentence.slice(0, -1)}, but ${rd} always reads as 0, so the result is discarded.`;
}

/**
 * Explains one field's value for the field table.
 * @param {object} decoded DecodedInstruction.
 * @param {{ name: string, value: number, category: string }} field
 * @param {{ abiNames?: boolean }} [options]
 * @returns {string} For example 'x3 (gp)' or '000 (add/sub)'.
 */
export function describeField(decoded, field, { abiNames = false } = {}) {
  const { category, value } = field;
  switch (category) {
    case 'opcode': {
      const opcode = Object.values(OPCODES).find((entry) => entry.value === value);
      return `${toBinary(value, 7)} (${opcode.meaning})`;
    }
    case 'funct3': {
      const sharing = INSTRUCTIONS.filter(
        (entry) => entry.opcode === decoded.opcode && entry.funct3 === value,
      );
      return `${toBinary(value, 3)} (${sharing.map((entry) => entry.mnemonic).join('/')})`;
    }
    case 'funct7':
      return `${toBinary(value, 7)} (${decoded.mnemonic})`;
    case 'imm':
      return field.name === 'shamt'
        ? `shift amount ${value}`
        : `immediate bits ${field.name.slice('imm'.length)}`;
    default:
      return abiNames ? `${ABI_NAMES[value]} (x${value})` : `x${value} (${ABI_NAMES[value]})`;
  }
}

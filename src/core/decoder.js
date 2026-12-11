import { extractBits, toBinary } from './bits.js';
import { deriveControl } from './control.js';
import { describeInstruction } from './describe.js';
import { DecodeError } from './errors.js';
import { extractImmediate } from './immediates.js';
import { FIELD_POSITIONS, INSTRUCTIONS, LAYOUTS, OPCODES } from './isa.js';

const extractField = (word, name) =>
  extractBits(word, FIELD_POSITIONS[name].hi, FIELD_POSITIONS[name].lo);

/** Finds the table entry for a word, or throws the first error that applies. */
function identify(word) {
  if (word === 0) {
    throw new DecodeError(
      'ALL_ZERO',
      '0x00000000 is defined as an illegal instruction in RISC-V.',
    );
  }
  if (extractBits(word, 1, 0) !== 0b11) {
    throw new DecodeError(
      'COMPRESSED',
      'Bits 1–0 are not 11, so this is a 16-bit compressed (RVC) instruction, which this tool does not support.',
    );
  }

  const opcode = extractField(word, 'opcode');
  const opcodeText = `0b${toBinary(opcode, 7)}`;
  const unsupported = Object.values(OPCODES).find(
    (entry) => entry.unsupported && entry.value === opcode,
  );
  if (unsupported) {
    throw new DecodeError(
      'UNSUPPORTED',
      `${unsupported.meaning} instructions (opcode ${opcodeText}) are not supported by this tool.`,
    );
  }
  const candidates = INSTRUCTIONS.filter((entry) => entry.opcode === opcode);
  if (candidates.length === 0) {
    throw new DecodeError(
      'UNKNOWN_OPCODE',
      `Unknown opcode ${opcodeText}: not an RV32I instruction.`,
    );
  }

  const funct3 = extractField(word, 'funct3');
  const funct7 = extractField(word, 'funct7');
  const match = candidates.find(
    (entry) =>
      (entry.funct3 === null || entry.funct3 === funct3) &&
      (entry.funct7 === null || entry.funct7 === funct7),
  );
  if (!match) {
    const usesFunct7 = candidates.some((entry) => entry.funct7 !== null);
    const funct7Text = usesFunct7 ? `, funct7=0b${toBinary(funct7, 7)}` : '';
    throw new DecodeError(
      'BAD_FUNCT',
      `Invalid funct3/funct7 for opcode ${opcodeText} (funct3=0b${toBinary(funct3, 3)}${funct7Text}).`,
    );
  }
  return match;
}

/**
 * Decodes an RV32I instruction word.
 * @param {number} word 32-bit instruction word.
 * @returns {object} DecodedInstruction: the instruction's table entry
 *   (mnemonic, format, opcode, operands, ...) plus `word`, `fields`, `rd`,
 *   `rs1`, `rs2`, `imm`, `immSegments`, `control`, and `description`.
 *   Registers and `imm` are null when the format does not have them.
 * @throws {DecodeError} ALL_ZERO, COMPRESSED, UNSUPPORTED, UNKNOWN_OPCODE, or BAD_FUNCT.
 */
export function decode(word) {
  const unsignedWord = word >>> 0;
  const instruction = identify(unsignedWord);
  const fields = LAYOUTS[instruction.layout].map((field) => ({
    ...field,
    value: extractBits(unsignedWord, field.hi, field.lo),
  }));
  const valueOf = (name) => fields.find((field) => field.name === name)?.value ?? null;
  const { imm, immSegments } = extractImmediate(unsignedWord, instruction.layout);

  const decoded = {
    ...instruction,
    word: unsignedWord,
    fields,
    rd: valueOf('rd'),
    rs1: valueOf('rs1'),
    rs2: valueOf('rs2'),
    imm,
    immSegments,
    control: deriveControl(instruction, imm),
  };
  return { ...decoded, description: describeInstruction(decoded) };
}

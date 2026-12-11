const X = 'X';

const SIGNAL_NAMES = [
  'RegWrite', 'ALUSrcA', 'ALUSrcB', 'MemRead', 'MemWrite', 'WBSel', 'Branch', 'Jump', 'ALUOp',
];

// Single-cycle datapath of Patterson & Hennessy (RISC-V Edition, Chapter 4),
// extended to cover I-type ALU, jal, jalr, lui, and auipc.
// Columns are in SIGNAL_NAMES order; X means "don't care".
const SIGNAL_ROWS = {
  regAlu: [1, 'rs1', 'rs2', 0, 0, 'ALU', 0, 0, '10'],
  immAlu: [1, 'rs1', 'imm', 0, 0, 'ALU', 0, 0, '11'],
  immShift: [1, 'rs1', 'imm', 0, 0, 'ALU', 0, 0, '11'],
  load: [1, 'rs1', 'imm', 1, 0, 'Mem', 0, 0, '00'],
  store: [0, 'rs1', 'imm', 0, 1, X, 0, 0, '00'],
  branch: [0, 'rs1', 'rs2', 0, 0, X, 1, 0, '01'],
  jal: [1, X, X, 0, 0, 'PC+4', 0, 1, X],
  jalr: [1, 'rs1', 'imm', 0, 0, 'PC+4', 0, 1, '00'],
  lui: [1, 'zero', 'imm', 0, 0, 'ALU', 0, 0, '00'],
  auipc: [1, 'PC', 'imm', 0, 0, 'ALU', 0, 0, '00'],
};

/** Control signals in display order, each with a short description for the UI. */
export const SIGNAL_MEANINGS = {
  RegWrite: '1 = write the result into register rd.',
  ALUSrcA: 'First ALU operand: the rs1 value, the PC, or the constant zero.',
  ALUSrcB: 'Second ALU operand: the rs2 value or the generated immediate.',
  MemRead: '1 = read data memory.',
  MemWrite: '1 = write the rs2 value to data memory.',
  WBSel: 'Value written to rd: the ALU result, memory data (Mem), or PC+4.',
  Branch: '1 = conditional branch; the next PC is PC + imm if the condition holds.',
  Jump: '1 = unconditional jump.',
  ALUOp:
    'Main control to ALU control: 00 = add, 01 = branch comparison (chosen by funct3), ' +
    '10 = R-type (funct3 and funct7 bit 30), 11 = I-type ALU (funct3; bit 30 only for srli/srai).',
};

function deriveAluOperation({ group, alu, condition }) {
  if (alu) {
    return alu;
  }
  if (condition) {
    const suffix = condition.compare ? `, ${condition.compare}` : '';
    return `compare (${condition.test}${suffix})`;
  }
  return group === 'jal' ? 'none' : 'add';
}

function deriveNextPc({ group, condition }, imm) {
  const offset = imm < 0 ? `(${imm})` : `${imm}`;
  if (condition) {
    const suffix = condition.compare ? ` (${condition.compare})` : '';
    return `PC + ${offset} if ${condition.test}${suffix}, else PC + 4`;
  }
  if (group === 'jal') {
    return `PC + ${offset}`;
  }
  if (group === 'jalr') {
    return `(rs1 + ${offset}) & ~1`;
  }
  return 'PC + 4';
}

/**
 * Derives the single-cycle control signals for an instruction.
 * @param {object} instruction Entry of INSTRUCTIONS.
 * @param {number|null} imm Immediate, used in the next-PC expression.
 * @returns {object} The nine signals plus `aluOperation` and `nextPc`.
 */
export function deriveControl(instruction, imm) {
  const row = SIGNAL_ROWS[instruction.group];
  return {
    ...Object.fromEntries(SIGNAL_NAMES.map((name, index) => [name, row[index]])),
    aluOperation: deriveAluOperation(instruction),
    nextPc: deriveNextPc(instruction, imm),
  };
}

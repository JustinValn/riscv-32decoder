# spec.md — RV32I Instruction Decoder and Encoder

**Course:** CS 351 — Computer Architecture
**Author:** Justin Valencia Ivarra
**Date:** November 23, 2026

---

## 1. Overview

I collaborated with Claude (AI) to develop this spec.md. I have reviewed all of it, understand the design decisions, and have a full plan for building the project.

### 1.1 What will be built

A single-page, browser-based tool that converts RISC-V RV32I instructions between **machine code** (a 32-bit instruction word in hex or binary) and **assembly** (for example, `beq x1, x2, -8`), and visually explains *how* the instruction word is laid out and *what the processor's control unit does with it*.

For every valid instruction the tool shows:

1. The canonical assembly text and the instruction format (R, I, S, B, U, or J).
2. All 32 bits, color-coded by field (opcode, rd, funct3, rs1, rs2, funct7, immediate).
3. A step-by-step reassembly of the immediate value from its scattered bit positions, including sign extension.
4. The control signals a single-cycle RV32I datapath would generate for that instruction.

### 1.2 Computer architecture concept illustrated

**Instruction set encoding and instruction decoding** — the interface between software and hardware. The tool demonstrates:

- How the six RV32I formats pack operation, register, and immediate information into exactly 32 bits.
- Why RISC-V keeps `rs1`, `rs2`, and `rd` in the same bit positions in every format that uses them (so the register file can be read in parallel with decoding).
- Why the immediate's sign bit is always instruction bit 31 (so sign extension can begin before the format is known).
- Why B-type and J-type immediates are "scrambled" (to maximize overlap of immediate bits with the I- and S-type layouts, simplifying the immediate-generation hardware) and why they omit bit 0 (branch and jump targets are always multiples of 2 bytes).
- How the opcode and funct fields drive the main control unit and ALU control in a single-cycle datapath.

### 1.3 Intended purpose and audience

An educational aid for computer architecture students who are learning RISC-V encodings and the single-cycle datapath. It is intended to replace hand-decoding with a reference card and to make visible the design decisions behind the encoding.

### 1.4 Deliverables

| # | Deliverable | Description |
|---|-------------|-------------|
| D1 | Web application | Static HTML/CSS/JavaScript site, built into `dist/` and deployed to Cloudflare Workers (static assets) at <https://riscv-32decoder.valenciajustin6.workers.dev/>. |
| D2 | Source code | Organized as described in §6.3, in a Git repository shared with the instructor (GitHub user `srivoire`) or submitted as a `.zip`. |
| D3 | Automated test suite | Vitest unit tests covering every requirement marked *[Tested]* in §4 and every test vector in §8. |
| D4 | `README.md` | Purpose, usage URL, setup, run, test, and deploy instructions, design decisions, known limitations, and a list of agent prompt files (see §9). |
| D5 | Agent prompt files | This `spec.md` and any other files used to prompt coding agents, stored in `prompts/`. |

### 1.5 Non-goals (explicitly out of scope)

The agent **must not** implement these. Inputs that fall into these categories produce the specific errors defined in §5.

- **Extensions other than RV32I base:** no M, A, F, D, C (compressed), Zicsr, or Zifencei instructions.
- **FENCE, ECALL, and EBREAK** (opcodes `0001111` and `1110011`): recognized only so they can be reported as unsupported.
- **RV64I** instructions (for example, `ld`, `sd`, `addiw`).
- **Execution or simulation:** the tool does not run instructions, hold register values, or model memory.
- **Labels and multi-line programs:** branch and jump offsets are numeric byte offsets only.
- **Pseudo-instructions as input** (`li`, `mv`, `nop`, `j`, `ret`, `beqz`, …) are rejected in the encoder. (Displaying aliases on output is optional feature O4.)
- **Byte-order conversion:** input is the 32-bit instruction *word value*, not a sequence of bytes from a little-endian memory dump.
- **Back-end server, accounts, persistence, or analytics.**

---

## 2. Terminology

These terms are used consistently throughout this document and must be used consistently in the code and UI.

| Term | Meaning |
|------|---------|
| **Instruction word** | The 32-bit unsigned value of one RV32I instruction (bits 31 down to 0). |
| **Field** | A contiguous bit range of the instruction word with one role: `opcode`, `rd`, `funct3`, `rs1`, `rs2`, `funct7`, or an immediate segment. |
| **Format** | One of R, I, S, B, U, J (RISC-V Unprivileged ISA, RV32I chapter). Shift-immediate instructions are I-type with a `shamt` field. |
| **Immediate** | The signed (or, for U-type, upper) constant encoded in the instruction, after reassembly and sign extension. |
| **Immediate segment** | One contiguous piece of immediate bits taken from the instruction word, e.g. `imm[10:5] ← inst[30:25]`. |
| **Canonical assembly** | The exact output text format defined in §4.3. |
| **Decode mode / Encode mode** | The two input modes of the UI (§4.1). |
| **Result panel** | The area showing the breakdown of the current valid instruction (§4.4–4.7). |
| **Control signals** | The single-cycle datapath control values defined in §4.6. |

---

## 3. User Stories

1. As a student, I paste `0xFE208CE3` from a disassembly and immediately see that it is `beq x1, x2, -8`, with each bit's role highlighted.
2. As a student, I type `sw x5, 12(x2)` and see its machine code in hex and binary, with the split immediate (`imm[11:5]` and `imm[4:0]`) explained.
3. As a student, I see which control signals (RegWrite, MemWrite, ALUSrcB, …) are asserted for a load versus a store versus a branch, to understand the datapath.
4. As a student, when I enter something invalid, I get a specific message explaining *why* it is not a valid RV32I instruction.

---

## 4. Functional Requirements

Requirements are **Required** unless listed in §4.9 (Optional). *[Tested]* marks requirements that must have automated tests.

### 4.1 Page layout and input modes (Required)

- **R1.1** The application is a single page with, top to bottom: a header with the title "RV32I Instruction Decoder", the input area, the examples bar, the result panel, a "How to use" section (R1.9), and an "About RV32I encoding" section (§4.8).
- **R1.2** The input area has a mode selector with two options, **Encode** and **Decode**, in that order, implemented as a labeled radio group or segmented control. The default mode is Encode.
- **R1.3** In **Decode** mode there is one text input labeled "Machine code (hex or binary)". In **Encode** mode there is one text input labeled "Assembly".
- **R1.4** Results update live on every `input` event; there is no submit button. Switching modes clears the input field and the error message and shows the empty-state message (R1.7).
- **R1.5** A **register name toggle** ("Register names: `x0`–`x31` / ABI") changes how registers are displayed in all output. The default is `x` names. Changing it re-renders the current result without changing the input.
- **R1.6** On initial load the page is in Encode mode with an empty input. The input's placeholder suggests an instruction, prefixed with `ex: `: `ex: addi x1, x0, 5` in Encode mode (`ex: addi ra, zero, 5` with ABI names) and `ex: 0x00500093` in Decode mode.
- **R1.7** When the input is empty or invalid, the result panel is replaced by the text "Enter a valid instruction to see its breakdown." When it is invalid, an error message (§5) is also shown directly below the input field.
- **R1.8** An **examples bar** contains one button per entry below. Clicking a button switches to Decode mode, fills the input with that value, and shows its result.

| Button label | Value |
|--------------|-------|
| `add` (R) | `0x002081B3` |
| `addi` (I) | `0x00500093` |
| `lw` (I) | `0x00812283` |
| `sw` (S) | `0x00512623` |
| `beq` (B) | `0xFE208CE3` |
| `lui` (U) | `0x123452B7` |
| `jal` (J) | `0x010000EF` |
| Invalid | `0x02000033` |

- **R1.9** A static **"How to use" section** explains the tool in four short steps, followed by one worked example using the suggested instruction (R1.6): a line labeled "Example:" with both sides of the conversion (`addi x1, x0, 5 → 0x00500093`, reversed in Decode mode), its description (R7.1), and its bit grid (R5.2). The example follows the mode and the register name toggle, and does not change as the user types.

### 4.2 Machine code input (Decode mode) *[Tested]*

- **R2.1** Leading and trailing whitespace is ignored. Interior whitespace is allowed in binary input only (R2.3). Underscores are **not** allowed.
- **R2.2** **Hex** input: an optional `0x` or `0X` prefix followed by **exactly 8** hex digits (case-insensitive). Shorter input is an error; it is **not** zero-padded.
- **R2.3** **Binary** input: either a `0b` or `0B` prefix followed by exactly 32 binary digits, or exactly 32 binary digits with no prefix. Spaces or tabs may separate the digits in any grouping (e.g. `0000000 00101 00000 000 00001 0010011`).
- **R2.4** An 8-character string consisting only of `0` and `1` characters (no prefix) is interpreted as **hex**.
- **R2.5** The parsed value is treated as an unsigned 32-bit instruction word.

### 4.3 Supported instructions and canonical assembly *[Tested]*

**R3.1** The tool supports exactly these **37** RV32I instructions. Encodings follow the RISC-V Unprivileged ISA Specification (RV32I Base Integer Instruction Set, ratified version 20191213).

| Format | Mnemonic | opcode | funct3 | funct7 |
|--------|----------|--------|--------|--------|
| U | `lui` | `0110111` | — | — |
| U | `auipc` | `0010111` | — | — |
| J | `jal` | `1101111` | — | — |
| I | `jalr` | `1100111` | `000` | — |
| B | `beq` / `bne` | `1100011` | `000` / `001` | — |
| B | `blt` / `bge` | `1100011` | `100` / `101` | — |
| B | `bltu` / `bgeu` | `1100011` | `110` / `111` | — |
| I | `lb` / `lh` / `lw` | `0000011` | `000` / `001` / `010` | — |
| I | `lbu` / `lhu` | `0000011` | `100` / `101` | — |
| S | `sb` / `sh` / `sw` | `0100011` | `000` / `001` / `010` | — |
| I | `addi` / `slti` / `sltiu` | `0010011` | `000` / `010` / `011` | — |
| I | `xori` / `ori` / `andi` | `0010011` | `100` / `110` / `111` | — |
| I (shamt) | `slli` | `0010011` | `001` | `0000000` |
| I (shamt) | `srli` / `srai` | `0010011` | `101` | `0000000` / `0100000` |
| R | `add` / `sub` | `0110011` | `000` | `0000000` / `0100000` |
| R | `sll` / `slt` / `sltu` | `0110011` | `001` / `010` / `011` | `0000000` |
| R | `xor` | `0110011` | `100` | `0000000` |
| R | `srl` / `sra` | `0110011` | `101` | `0000000` / `0100000` |
| R | `or` / `and` | `0110011` | `110` / `111` | `0000000` |

**R3.2 Field bit positions** (bit 31 is the most significant):

| Format | 31–25 | 24–20 | 19–15 | 14–12 | 11–7 | 6–0 |
|--------|-------|-------|-------|-------|------|-----|
| R | funct7 | rs2 | rs1 | funct3 | rd | opcode |
| I | imm[11:5] | imm[4:0] | rs1 | funct3 | rd | opcode |
| I (shamt) | funct7 | shamt | rs1 | funct3 | rd | opcode |
| S | imm[11:5] | rs2 | rs1 | funct3 | imm[4:0] | opcode |
| B | imm[12\|10:5] | rs2 | rs1 | funct3 | imm[4:1\|11] | opcode |
| U | imm[31:12] (bits 31–12) | | | | rd | opcode |
| J | imm[20\|10:1\|11\|19:12] (bits 31–12) | | | | rd | opcode |

**R3.3 Immediate reassembly** (`inst[n]` is bit *n* of the instruction word):

| Format | Reassembly | Range of resulting immediate |
|--------|------------|------------------------------|
| I | `imm[11:0] = inst[31:20]`, sign-extended from bit 11 | −2048 … 2047 |
| I (shamt) | `shamt[4:0] = inst[24:20]`, unsigned | 0 … 31 |
| S | `imm[11:5] = inst[31:25]`, `imm[4:0] = inst[11:7]`, sign-extended | −2048 … 2047 |
| B | `imm[12] = inst[31]`, `imm[11] = inst[7]`, `imm[10:5] = inst[30:25]`, `imm[4:1] = inst[11:8]`, `imm[0] = 0`, sign-extended from bit 12 | −4096 … 4094, even |
| U | `imm[31:12] = inst[31:12]`, `imm[11:0] = 0` | upper value 0x00000 … 0xFFFFF |
| J | `imm[20] = inst[31]`, `imm[19:12] = inst[19:12]`, `imm[11] = inst[20]`, `imm[10:1] = inst[30:21]`, `imm[0] = 0`, sign-extended from bit 20 | −1048576 … 1048574, even |

**R3.4 Canonical assembly format** (used for all output; the encoder output must decode back to exactly this text):

- Lowercase mnemonic, one space, then operands separated by `", "` (comma + one space).
- Registers: `x0`–`x31` by default, or ABI names when the toggle is set (§4.3, R3.5).
- I, S, B, J immediates and `shamt`: signed decimal with no `+` sign (e.g. `-8`, `16`).
- U immediates: the 20-bit upper value as lowercase hex with a `0x` prefix and no leading zeros (e.g. `0x12345`, `0x0`, `0xfffff`).
- Operand order and shape:

| Kind | Canonical form | Example |
|------|----------------|---------|
| R-type | `op rd, rs1, rs2` | `add x3, x1, x2` |
| I-type ALU | `op rd, rs1, imm` | `addi x1, x0, -1` |
| Shift immediate | `op rd, rs1, shamt` | `srai x1, x2, 3` |
| Load | `op rd, imm(rs1)` | `lw x5, 8(x2)` |
| `jalr` | `jalr rd, imm(rs1)` | `jalr x0, 0(x1)` |
| Store | `op rs2, imm(rs1)` | `sw x5, 12(x2)` |
| Branch | `op rs1, rs2, offset` | `beq x1, x2, -8` |
| U-type | `op rd, upper` | `lui x5, 0x12345` |
| `jal` | `jal rd, offset` | `jal x1, 16` |

- Instruction word display: `0x` followed by 8 **uppercase** hex digits (e.g. `0xFE208CE3`).
- Binary display: 32 digits grouped by field with single spaces between fields (e.g. R-type `0000000 00010 00001 000 00011 0110011`). For U and J, the 20-bit immediate area is one group.
- Branch and `jal` offsets are byte offsets relative to the address of the branch/jump instruction itself.

**R3.5 ABI register names:** `x0 zero`, `x1 ra`, `x2 sp`, `x3 gp`, `x4 tp`, `x5–x7 t0–t2`, `x8 s0` (alias `fp`), `x9 s1`, `x10–x17 a0–a7`, `x18–x27 s2–s11`, `x28–x31 t3–t6`. Output uses `s0` for `x8`; the encoder accepts both `s0` and `fp`.

### 4.4 Assembly input (Encode mode) *[Tested]*

- **R4.1** Mnemonics and register names are case-insensitive. Any amount of spaces or tabs is allowed between tokens and around commas and parentheses. Operands must be separated by commas.
- **R4.2** Registers may be written as `x0`–`x31` or as any ABI name in R3.5 (including `fp`).
- **R4.3** Immediates may be signed decimal (`-8`, `+8`, `8`) or hex with a `0x`/`0X` prefix and an optional leading `-` (`0x10`, `-0x10`). The hex value is a magnitude, not a two's-complement bit pattern (so `0xFFF` means 4095).
- **R4.4** Every immediate is range-checked against R3.3. For U-type, the value is the 20-bit upper value (0 … 1048575). For branches and `jal`, the offset must also be even.
- **R4.5** Load, store, and `jalr` operands use `imm(rs1)` syntax. The immediate is required (write `0(x1)`, not `(x1)`).
- **R4.6** On success, the tool shows the instruction word in hex and binary (R3.4) and the full result panel for the encoded instruction, including its canonical assembly.

### 4.5 Result panel: bit fields and immediate (Required)

- **R5.1 Header:** canonical assembly (large monospace text), a format badge (`R-type`, `I-type`, `S-type`, `B-type`, `U-type`, `J-type`), the instruction word in hex, and the grouped binary string.
- **R5.2 Bit grid:** 32 cells laid out left to right from bit 31 to bit 0, each showing its bit value (0/1), with bit indices shown above at least at bits 31, 24, 19, 14, 11, 6, and 0. Each cell is colored by its field category: opcode, rd, rs1, rs2, funct3, funct7/funct, immediate. A row of labels under the grid spans each field and shows its name (e.g. `imm[4:1|11]`).
- **R5.3** Color must not be the only way a field is identified: every field also has a text label, and a legend lists the field categories.
- **R5.4 Field table:** one row per field showing name, bit range (e.g. `11–7`), binary value, decimal value, and meaning (e.g. `rd` → `x3 (gp)`; `funct3` → `000 (add/sub)`; `opcode` → `0110011 (OP: R-type ALU)`).
- **R5.5 Immediate reassembly** *[Tested via core output]*: for I, S, B, U, and J formats, list each immediate segment as `imm[hi:lo] ← inst[hi:lo] = <bits>` in the order of R3.3, then show:
  1. the assembled immediate bits (including the implicit `imm[0] = 0` for B and J, and the zero-filled low 12 bits for U),
  2. the 32-bit sign-extended value in binary (not applicable to U, whose value is already 32 bits),
  3. the final value in signed decimal and in 32-bit hex.
  For shift-immediate instructions, show `shamt = inst[24:20] = <bits> = <decimal>`. For R-type, show "R-type instructions have no immediate."

### 4.6 Result panel: control signals (Required) *[Tested]*

**R6.1** Show the control signals below for the current instruction. The values follow the single-cycle RISC-V datapath of Patterson and Hennessy, *Computer Organization and Design, RISC-V Edition* (Chapter 4), **extended** to cover I-type ALU, `jal`, `jalr`, `lui`, and `auipc`. These values are fixed by this spec; the agent must not change them.

| Instruction group | RegWrite | ALUSrcA | ALUSrcB | MemRead | MemWrite | WBSel | Branch | Jump | ALUOp |
|-------------------|----------|---------|---------|---------|----------|-------|--------|------|-------|
| R-type | 1 | rs1 | rs2 | 0 | 0 | ALU | 0 | 0 | 10 |
| I-type ALU (incl. shifts) | 1 | rs1 | imm | 0 | 0 | ALU | 0 | 0 | 11 |
| Load | 1 | rs1 | imm | 1 | 0 | Mem | 0 | 0 | 00 |
| Store | 0 | rs1 | imm | 0 | 1 | X | 0 | 0 | 00 |
| Branch | 0 | rs1 | rs2 | 0 | 0 | X | 1 | 0 | 01 |
| `jal` | 1 | X | X | 0 | 0 | PC+4 | 0 | 1 | X |
| `jalr` | 1 | rs1 | imm | 0 | 0 | PC+4 | 0 | 1 | 00 |
| `lui` | 1 | zero | imm | 0 | 0 | ALU | 0 | 0 | 00 |
| `auipc` | 1 | PC | imm | 0 | 0 | ALU | 0 | 0 | 00 |

`X` means "don't care" and is displayed as `X`.

**R6.2 Signal meanings** (shown in the UI as short descriptions next to each signal):

| Signal | Meaning |
|--------|---------|
| RegWrite | 1 = write the result into register `rd`. |
| ALUSrcA | First ALU operand: `rs1` value, the `PC`, or constant `zero`. |
| ALUSrcB | Second ALU operand: `rs2` value or the generated immediate. |
| MemRead | 1 = read data memory. |
| MemWrite | 1 = write `rs2` value to data memory. |
| WBSel | Value written to `rd`: ALU result, memory data (`Mem`), or `PC+4`. |
| Branch | 1 = this is a conditional branch; the next PC is `PC + imm` if the condition holds. |
| Jump | 1 = unconditional jump. |
| ALUOp | Main control → ALU control: `00` add (address/upper-immediate calculation), `01` branch comparison (operation chosen by funct3), `10` R-type (operation from funct3 and funct7 bit 30), `11` I-type ALU (operation from funct3; funct7 bit 30 is used **only** for `srli`/`srai`, because in other I-type instructions bit 30 is part of the immediate). |

**R6.3** Also show:
- **ALU operation:** the specific operation the ALU performs: the mnemonic's operation for R-type and I-type ALU (e.g. `sub`, `sra`, `sltu`); `add` for loads, stores, `jalr`, `lui` (0 + imm), and `auipc` (PC + imm); `compare (<funct3 condition>)` for branches (e.g. `compare (rs1 < rs2, signed)` for `blt`); `none` for `jal`.
- **Next PC:** `PC + 4` for all non-control-flow instructions; `PC + imm if <condition>, else PC + 4` for branches (e.g. `PC + (-8) if rs1 == rs2, else PC + 4`); `PC + imm` for `jal`; `(rs1 + imm) & ~1` for `jalr`.

### 4.7 Result panel: worked explanation line (Required)

**R7.1** Show one plain-English sentence describing what the instruction does, generated from its fields, e.g.:
- `add x3, x1, x2` → "Sets x3 to x1 + x2."
- `lw x5, 8(x2)` → "Loads a 32-bit word from memory address x2 + 8 into x5."
- `beq x1, x2, -8` → "If x1 equals x2, jumps to PC − 8; otherwise continues to PC + 4."

The agent may choose the exact wording for each mnemonic, provided it is technically correct (signedness, sign/zero extension for `lb`/`lbu`/`lh`/`lhu`, width for loads and stores).

### 4.8 "About RV32I encoding" section (Required)

**R8.1** A static explanatory section (collapsible is fine) of 150–400 words that covers, accurately:
1. All RV32I base instructions are 32 bits; the low two bits are always `11` (other values indicate 16-bit compressed instructions).
2. The six formats and what each is used for.
3. `rs1`, `rs2`, and `rd` occupy fixed positions in every format that has them, so register reads can start before decoding finishes.
4. The immediate's sign bit is always bit 31, so sign extension can proceed in parallel with decoding.
5. B and J immediates omit bit 0 because targets are 2-byte aligned, which doubles the reachable range; their bit order is chosen so that most immediate bits occupy the same instruction positions as in I/S formats, simplifying the immediate generator.
6. The opcode drives the main control unit; funct3/funct7 refine the operation through ALU control.

### 4.9 Optional features (implement only after all Required items pass)

| ID | Feature |
|----|---------|
| O1 | Clicking a bit in the bit grid toggles it and re-decodes live (Decode mode only). |
| O2 | An SVG single-cycle datapath diagram that highlights the active paths according to the control signals. |
| O3 | Multi-line mode: paste several hex words (one per line) to get a disassembly listing. |
| O4 | Display standard pseudo-instruction aliases alongside canonical output (e.g. `addi x0, x0, 0` → `nop`, `jalr x0, 0(x1)` → `ret`). |
| O5 | Copy-to-clipboard buttons for hex, binary, and assembly. |
| O6 | Dark mode that follows `prefers-color-scheme`. |

---

## 5. Error Handling

**E0.1** Errors are shown below the input field in an element with `role="alert"`, and the result panel shows the empty-state message (R1.7). Errors disappear as soon as the input becomes valid or empty.

**E0.2** The core library raises errors as instances of `DecodeError` or `EncodeError`, each with a `code` (string constant below) and a `message`. The UI displays `message` verbatim, except for `EMPTY`: empty input shows no error message (R1.7). Error **codes and message text are fixed by this spec**; `<…>` placeholders are filled in at runtime.

### 5.1 Decode errors (checked in this order)

| Code | Condition | Message |
|------|-----------|---------|
| `EMPTY` | Input is empty or only whitespace | `Enter an instruction.` |
| `BAD_FORMAT` | Not valid per R2.2/R2.3 | `Enter exactly 8 hex digits (like 0x00500093) or 32 binary digits.` |
| `ALL_ZERO` | Instruction word is `0x00000000` | `0x00000000 is defined as an illegal instruction in RISC-V.` |
| `COMPRESSED` | Bits 1–0 are not `11` | `Bits 1–0 are not 11, so this is a 16-bit compressed (RVC) instruction, which this tool does not support.` |
| `UNSUPPORTED` | opcode is `0001111` (FENCE) or `1110011` (SYSTEM) | `<FENCE or SYSTEM> instructions (opcode 0b<opcode>) are not supported by this tool.` |
| `UNKNOWN_OPCODE` | opcode not in R3.1 | `Unknown opcode 0b<opcode>: not an RV32I instruction.` |
| `BAD_FUNCT` | opcode is known but funct3/funct7 matches no row in R3.1 | `Invalid funct3/funct7 for opcode 0b<opcode> (funct3=0b<funct3>, funct7=0b<funct7>).` For opcodes with no funct7 field, omit the funct7 part. |

### 5.2 Encode errors

| Code | Condition | Message |
|------|-----------|---------|
| `EMPTY` | Input is empty or only whitespace | `Enter an instruction.` |
| `UNKNOWN_MNEMONIC` | First token is not one of the 37 mnemonics | `Unknown mnemonic "<token>". Supported: RV32I base instructions (no pseudo-instructions).` |
| `OPERAND_COUNT` | Wrong number of operands | `<mnemonic> expects <n> operands: <canonical form>.` (e.g. `add expects 3 operands: add rd, rs1, rs2.`) |
| `BAD_REGISTER` | Operand is not a valid register | `"<token>" is not a valid register (use x0–x31 or an ABI name).` |
| `BAD_IMMEDIATE` | Immediate is not a valid number per R4.3 | `"<token>" is not a valid immediate (use decimal or 0x hex).` |
| `IMM_RANGE` | Immediate outside R3.3 range | `Immediate <value> is out of range for <mnemonic> (<min> to <max>).` |
| `ODD_OFFSET` | Branch or `jal` offset is odd | `Offset <value> must be even (targets are 2-byte aligned).` |
| `BAD_MEMORY_OPERAND` | Load/store/`jalr` operand not in `imm(rs1)` form | `Expected a memory operand like 8(x2).` |

Shift amounts use `IMM_RANGE` with the range `0 to 31`. U-type values use `IMM_RANGE` with the range `0 to 1048575`.

### 5.3 Edge cases that are valid (must **not** error)

- `rd = x0` (e.g. `addi x0, x0, 0`, `jal x0, -4`) — writes to `x0` are legal encodings.
- Maximum and minimum immediates in every format.
- Uppercase hex digits and prefixes; uppercase mnemonics in Encode mode.
- `0xFFFFFFFF` is **not** valid: it reports `UNKNOWN_OPCODE` (opcode `1111111`).

---

## 6. Technical Details and Constraints

### 6.1 Stack

| Item | Choice |
|------|--------|
| Language | JavaScript (ES2022 modules), HTML5, CSS3. No TypeScript. |
| UI framework | **None** (vanilla DOM APIs). |
| Build / dev server | **Vite 5** or later, configured with `base: './'` so the built site works from any subdirectory. |
| Tests | **Vitest** (latest stable). |
| Runtime for tooling | Node.js 22.12 or later (required by the current Vitest), npm. |
| Hosting | **Cloudflare Workers** static assets, connected to the GitHub repository. Cloudflare runs Wrangler during the deploy; it is not a project dependency. |
| Runtime dependencies | **None.** Only `vite` and `vitest` as devDependencies (plus `@vitest/coverage-v8` if coverage is added). No other packages without the author's approval. |
| Target browsers | Current versions of Chrome, Firefox, Safari, and Edge. |

### 6.2 Architecture

- **Core / UI separation:** all ISA logic lives in `src/core/` as **pure functions with no DOM access**. `src/ui/` only reads input, calls the core, and renders results. This is what makes the core fully unit-testable.
- **Single source of truth:** the instruction table (R3.1), format layouts (R3.2), and control signal table (R6.1) are each defined **once** as data in `src/core/` and used by the decoder, encoder, UI, and tests. The decoder and encoder must not have separately hard-coded opcode values.
- **Required core API** (names are fixed; internal helpers are up to the agent):

```js
// src/core/input.js
parseMachineCode(text)  // → number (uint32); throws DecodeError (EMPTY, BAD_FORMAT)

// src/core/decoder.js
decode(word)            // → DecodedInstruction; throws DecodeError
                        //   (ALL_ZERO, COMPRESSED, UNSUPPORTED, UNKNOWN_OPCODE, BAD_FUNCT)

// src/core/encoder.js
encode(assemblyText)    // → number (uint32); throws EncodeError

// src/core/format.js
formatAssembly(decoded, { abiNames = false } = {})  // → canonical string (R3.4)
formatHex(word)         // → "0x" + 8 uppercase hex digits
formatBinary(decoded)   // → field-grouped binary string

// src/core/errors.js
class DecodeError extends Error { code }   class EncodeError extends Error { code }
```

- **`DecodedInstruction`** is a plain object with at least: `word`, `mnemonic`, `format` (`'R'|'I'|'S'|'B'|'U'|'J'`), `fields` (array of `{ name, hi, lo, value, category }` in bit order from 31 down), `rd`, `rs1`, `rs2` (number or `null` when not present), `imm` (number or `null`), `immSegments` (array of `{ immHi, immLo, instHi, instLo, bits }`), `control` (object with the keys of R6.1 plus `aluOperation` and `nextPc`), and `description` (R7.1).

### 6.3 Directory layout

```
rv32i-decoder/
├── README.md
├── package.json
├── vite.config.js
├── index.html
├── .gitignore            # node_modules/, dist/
├── prompts/
│   ├── spec.md           # this file
│   └── follow-up-requests.md # later design requests made in chat
├── src/
│   ├── core/             # pure ISA logic, no DOM
│   │   ├── bits.js       # bit extraction and binary formatting helpers
│   │   ├── isa.js        # instruction table, format layouts, register names
│   │   ├── control.js    # control signal table and derivation
│   │   ├── immediates.js # immediate extraction, reassembly, sign extension
│   │   ├── input.js
│   │   ├── decoder.js
│   │   ├── encoder.js
│   │   ├── format.js
│   │   ├── describe.js   # plain-English descriptions (R7.1) and field meanings (R5.4)
│   │   └── errors.js
│   ├── ui/               # DOM rendering and event handling
│   │   ├── main.js
│   │   ├── render.js     # result panel and usage example
│   │   ├── bit-grid.js   # 32-bit grid and legend (R5.2)
│   │   └── dom.js        # element creation helper
│   └── styles/
│       └── main.css
├── tests/                # Vitest test files (§8)
└── dist/                 # build output (generated, not committed)
```

### 6.4 Implementation constraints

- **32-bit arithmetic:** JavaScript bitwise operators work on signed 32-bit integers. Use `>>> 0` to normalize instruction words to unsigned, `>>>` for unsigned field extraction, and `>>` only where arithmetic (sign-extending) shift is intended. Tests must cover words with bit 31 set.
- **Security:** never insert user-provided text with `innerHTML`; use `textContent` or DOM construction. No `eval` or `new Function`.
- **No network requests at runtime** (no CDNs, fonts, or analytics); everything is bundled.
- **Performance:** decoding and rendering must complete within 50 ms per keystroke on a typical laptop (the work is trivial; this rules out unnecessary heavy computation).
- **Accessibility:** all controls are keyboard-operable and have visible labels; focus is visible; text contrast meets WCAG 2.1 AA (4.5:1); field identification does not depend on color alone (R5.3); the error region uses `role="alert"`.
- **Responsive:** usable without horizontal page scrolling at viewport widths of 360 px and up (the bit grid may shrink or wrap into two rows of 16 bits on narrow screens).
- **Code style:** consistent formatting (2-space indentation, semicolons, single quotes); descriptive names; JSDoc comments on exported core functions; comments explain *why* for non-obvious bit manipulation.

### 6.5 Decisions left to the agent

The agent **may** decide independently:
- Visual design: colors (subject to contrast rules), typography, spacing, and layout details.
- Internal helper functions, file splitting within `src/core/` and `src/ui/`, and test file organization beyond §8.
- Exact wording of R7.1 descriptions and the R6.2 short descriptions, provided they remain technically correct.
- Whether the "About" section is collapsible.

The agent **must not** change without the author's approval:
- The supported instruction set (R3.1), encodings, and immediate rules (R3.2–R3.3).
- The canonical assembly format (R3.4).
- The control signal table (R6.1) and ALUOp meanings (R6.2).
- Error codes and message text (§5).
- The core API names (§6.2), the stack (§6.1), or the directory layout (§6.3).
- The non-goals (§1.5). Do not add features from §1.5.
- This `spec.md` file.

### 6.6 Assumptions

- The instructor will use a current desktop browser.
- Cloudflare Workers serves the contents of `dist/` over HTTPS as static files; no server-side code is needed.
- Node.js is available on the author's development machine and in the Cloudflare build environment.
- Branch and jump offsets are interpreted relative to the instruction's own address, as in the RISC-V specification.

---

## 7. Build, Run, and Deploy

| Task | Command |
|------|---------|
| Install dependencies | `npm install` |
| Run development server | `npm run dev` |
| Run tests | `npm test` (runs `vitest run`) |
| Build static site | `npm run build` (outputs to `dist/`) |
| Preview the build locally | `npm run preview` |

**Deploy to Cloudflare Workers** (one-time setup in the Cloudflare dashboard):

1. Under **Workers & Pages**, create an application and import the GitHub repository.
2. Use these build settings:

| Setting | Value |
|---------|-------|
| Production branch | `main` |
| Build command | `npm test && npm run build` (a failing test blocks the deploy) |
| Deploy command | `npx wrangler deploy` (the default; Wrangler detects the Vite project and publishes `dist/`) |
| Build variable | `NODE_VERSION` = `24` |

3. Leave Cloudflare Web Analytics off: it injects a script, which would violate §1.5 and §6.4.

After that, every push to `main` builds and deploys automatically. The site is available at <https://riscv-32decoder.valenciajustin6.workers.dev/>. The README also gives this URL.

---

## 8. Acceptance Criteria and Testing

### 8.1 Required automated tests (Vitest, in `tests/`)

Each test file maps to requirements:

| Test file | Covers |
|-----------|--------|
| `input.test.js` | R2.1–R2.5, decode errors `EMPTY`, `BAD_FORMAT` |
| `decoder.test.js` | R3.1–R3.4 decoding; all decode vectors in §8.2; decode errors in §8.4 |
| `immediates.test.js` | R3.3 reassembly and sign extension for I, S, B, U, J and shamt, including min/max values |
| `encoder.test.js` | R4.1–R4.6; all encode vectors in §8.3; encode errors in §8.5 |
| `roundtrip.test.js` | §8.6 properties |
| `control.test.js` | R6.1–R6.3: one instruction from each group in the R6.1 table, checking every signal, `aluOperation`, and `nextPc` |
| `format.test.js` | R3.4–R3.5: hex/binary formatting, `x` and ABI register names |

### 8.2 Decode test vectors (normal and boundary)

| Instruction word | Expected canonical assembly | Notes |
|------------------|-----------------------------|-------|
| `0x00500093` | `addi x1, x0, 5` | I-type |
| `0x002081B3` | `add x3, x1, x2` | R-type |
| `0x402081B3` | `sub x3, x1, x2` | funct7 distinguishes from `add` |
| `0x00812283` | `lw x5, 8(x2)` | load |
| `0xFFF58503` | `lb x10, -1(x11)` | negative load offset |
| `0x00512623` | `sw x5, 12(x2)` | S-type split immediate |
| `0x80112023` | `sw x1, -2048(x2)` | S-type minimum immediate |
| `0xFE208CE3` | `beq x1, x2, -8` | B-type negative offset |
| `0x7E000FE3` | `beq x0, x0, 4094` | B-type maximum offset |
| `0x80000063` | `beq x0, x0, -4096` | B-type minimum offset |
| `0x123452B7` | `lui x5, 0x12345` | U-type |
| `0xFFFFFFB7` | `lui x31, 0xfffff` | U-type maximum |
| `0x00001517` | `auipc x10, 0x1` | auipc |
| `0x010000EF` | `jal x1, 16` | J-type |
| `0xFFDFF06F` | `jal x0, -4` | J-type negative, `rd = x0` |
| `0x7FFFF06F` | `jal x0, 1048574` | J-type maximum |
| `0x8000006F` | `jal x0, -1048576` | J-type minimum |
| `0x00008067` | `jalr x0, 0(x1)` | jalr |
| `0xFFF00093` | `addi x1, x0, -1` | all-ones immediate |
| `0x7FF00093` | `addi x1, x0, 2047` | I-type maximum |
| `0x80000093` | `addi x1, x0, -2048` | I-type minimum, bit 31 set |
| `0x40315093` | `srai x1, x2, 3` | shift with funct7 = `0100000` |

With ABI names enabled: `0x00812283` → `lw t0, 8(sp)`; `0x00008067` → `jalr zero, 0(ra)`.

### 8.3 Encode test vectors

| Input | Expected word |
|-------|---------------|
| `addi x1, x0, 5` | `0x00500093` |
| `ADD   x3,x1 ,  x2` | `0x002081B3` (case and whitespace) |
| `addi t0, zero, 5` | `0x00500293` (ABI names) |
| `lw a0, 0(sp)` | `0x00012503` |
| `addi x1, x0, 0x10` | `0x01000093` (hex immediate) |
| `sw x1, -2048(x2)` | `0x80112023` |
| `beq x1, x2, -8` | `0xFE208CE3` |
| `jal x0, -4` | `0xFFDFF06F` |
| `lui x31, 0xfffff` | `0xFFFFFFB7` |
| `srai x1, x2, 3` | `0x40315093` |

### 8.4 Decode failure cases

| Input | Expected code |
|-------|---------------|
| `` (empty) and `   ` | `EMPTY` |
| `0x1234` | `BAD_FORMAT` (too short, not padded) |
| `0x0050009G` | `BAD_FORMAT` |
| `0x00500093 ` (trailing space) | *valid* — decodes to `addi x1, x0, 5` |
| `0x0050_0093` | `BAD_FORMAT` |
| `0x0050 0093` | `BAD_FORMAT` (spaces are allowed only in binary) |
| `0000 0001` | `BAD_FORMAT` (not read as hex) |
| `0000000 00101 00000 000 00001 0010011` | *valid* — `addi x1, x0, 5` |
| `0x00000000` | `ALL_ZERO` |
| `0x00000001` | `COMPRESSED` |
| `0x00000073` (ecall) | `UNSUPPORTED` |
| `0x0000000F` (fence) | `UNSUPPORTED` |
| `0xFFFFFFFF` | `UNKNOWN_OPCODE` |
| `0x02000033` (`mul`, M extension) | `BAD_FUNCT` |
| `0x00003003` (`ld`, RV64) | `BAD_FUNCT` |
| `0x00002063` (branch funct3 = `010`) | `BAD_FUNCT` |
| `0x40001013` (`slli` with funct7 = `0100000`) | `BAD_FUNCT` |
| `0b00000000010100000000000010010011` | *valid* — `addi x1, x0, 5` |

### 8.5 Encode failure cases

| Input | Expected code |
|-------|---------------|
| `mul x1, x2, x3` | `UNKNOWN_MNEMONIC` |
| `nop` | `UNKNOWN_MNEMONIC` (pseudo-instruction) |
| `add x1, x2` | `OPERAND_COUNT` |
| `add x32, x1, x2` | `BAD_REGISTER` |
| `addi x1, x0, abc` | `BAD_IMMEDIATE` |
| `addi x1, x0, 2048` | `IMM_RANGE` |
| `addi x1, x0, 0xFFF` | `IMM_RANGE` |
| `beq x1, x2, 3` | `ODD_OFFSET` |
| `beq x1, x2, 4096` | `IMM_RANGE` |
| `slli x1, x2, 32` | `IMM_RANGE` |
| `lui x5, 0x100000` | `IMM_RANGE` |
| `lw x5, 8 x2` | `BAD_MEMORY_OPERAND` |
| `lw x5, (x2)` | `BAD_MEMORY_OPERAND` |

### 8.6 Round-trip properties

1. For every vector in §8.2: `encode(formatAssembly(decode(w))) === w`.
2. For every vector in §8.3: `formatAssembly(decode(encode(s)))` equals the canonical form of `s`.
3. **Generated test:** using a deterministic, seeded pseudo-random generator, build at least 10,000 valid instruction words (random choice of the 37 instructions, random registers, random in-range immediates including the endpoints) and check property 1 for each.

### 8.7 Manual verification procedure

Perform on the deployed site in Chrome and Firefox:

1. Page loads in Encode mode with an empty input, the placeholder `ex: addi x1, x0, 5`, the empty-state message, the "How to use" section with its example, and no console errors. Switching to Decode mode changes the placeholder and reverses the example.
2. Click each example button; each shows the correct assembly and format badge; **Invalid** shows the `BAD_FUNCT` message.
3. For `beq` (B), confirm the immediate reassembly lists the four segments in the R3.3 order, shows the implicit `imm[0] = 0`, and ends with `-8`.
4. Toggle ABI names; the assembly changes from `x` names to ABI names without changing the input.
5. Switch to Encode mode, type `sw x5, 12(x2)`, and confirm the output `0x00512623`.
6. Type `addi x1, x0, 2048` and confirm the `IMM_RANGE` message appears and the result panel shows the empty state.
7. Complete one decode using only the keyboard (Tab, arrow keys, typing).
8. At 360 px window width, confirm there is no horizontal page scrolling.
9. Confirm the control signals for `lw` and `sw` match the R6.1 table.

### 8.8 Definition of done

The project is complete when **all** of the following are true:

- [ ] Every Required item in §4 and §5 is implemented.
- [ ] `npm test` passes with all tests in §8.1–8.6 present.
- [ ] `npm run build` succeeds with no errors or warnings.
- [ ] The site is deployed on Cloudflare Workers, publicly reachable, and passes the manual checks in §8.7.
- [ ] `README.md` meets §9.
- [ ] No placeholder code, `console.log` debugging statements, commented-out code, or unused files remain.
- [ ] The author has reviewed all generated code and can explain it.

---

## 9. README Requirements

`README.md` must contain:

1. Project purpose and the architecture concept illustrated.
2. The live URL on `workers.dev`.
3. Where the code is (repository link or `.zip` note).
4. Setup, run, test, build, and deploy instructions (§7), including the Node.js version.
5. A short usage guide for Decode and Encode modes.
6. Key design decisions (core/UI split, single-source ISA tables, control-signal extensions to the textbook datapath).
7. Known limitations (the non-goals in §1.5, plus anything discovered during implementation).
8. **Agent prompt files:** a list of every file used to prompt coding agents (at minimum `prompts/spec.md`), with one sentence each on what it was used for.

---

## 10. References

- *The RISC-V Instruction Set Manual, Volume I: Unprivileged ISA*, Document Version 20191213 — Chapter 2 (RV32I Base Integer Instruction Set) and the RV32/64G Instruction Set Listings chapter.
- D. A. Patterson and J. L. Hennessy, *Computer Organization and Design RISC-V Edition: The Hardware/Software Interface*, Chapter 4 (The Processor).

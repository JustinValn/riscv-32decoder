# RV32I Instruction Decoder

A browser tool that converts RISC-V RV32I instructions between machine code and assembly. It shows
what each of the 32 bits means, how the immediate is reassembled, and which control signals a
single-cycle datapath would generate.

Built for CS 351 (Computer Architecture) by Justin Valencia Ivarra. It illustrates **instruction set
encoding and instruction decoding**, the interface between software and hardware.

- **Live site:** not deployed yet
- **Source code:** this Git repository

## Usage

**Encode mode** takes one line of assembly, such as `sw x5, 12(x2)`. Registers can be `x0`–`x31` or
ABI names. Immediates can be decimal or `0x` hex. Branch and jump offsets are in bytes, relative to
the instruction itself. For `lui` and `auipc`, write the 20-bit upper value.

**Decode mode** takes one instruction word, as 8 hex digits (`0xFE208CE3`, prefix optional) or 32
binary digits (`0b` prefix optional). Binary digits can be separated by spaces; hex
digits cannot. Eight digits that are all 0 or 1 are read as hex.

Results update as you type. While the input is empty, the page shows a suggested instruction and its
breakdown as an example. The **Register names** switch changes how registers are displayed, and
the example buttons load one instruction of each format.

## Setup

Requires **Node.js 22.12 or later** (developed on Node 24).

| Task | Command |
|------|---------|
| Install dependencies | `npm install` |
| Run the development server | `npm run dev` |
| Run the tests | `npm test` |
| Build the site into `dist/` | `npm run build` |
| Preview the build | `npm run preview` |

## Deployment

The site is hosted on Cloudflare Pages, connected to the GitHub repository. Every push to `main`
builds and deploys it. One-time setup in the Cloudflare dashboard:

1. Create a Pages project and connect this repository.
2. Use these settings:

   | Setting | Value |
   |---------|-------|
   | Production branch | `main` |
   | Build command | `npm test && npm run build` |
   | Build output directory | `dist` |
   | Environment variable | `NODE_VERSION` = `24` |

3. Leave Web Analytics off. It injects a script, and this site makes no third-party requests.

Because the build command runs the tests first, a failing test blocks the deploy.

## Design decisions

- **The core has no DOM access.** `src/core/` holds all the instruction logic as pure functions, and
  `src/ui/` only reads input and renders results. The tests run without a browser.
- **The ISA is data, defined once.** `src/core/isa.js` holds the instruction table, field positions,
  and immediate layouts. The decoder and encoder both read it, so they cannot disagree.
- **Tests do not trust those tables.** Expected values are written out separately in `tests/`, and
  20,000 generated instructions must survive a decode and re-encode.
- **The control signals extend the textbook datapath.** Patterson and Hennessy's single-cycle design
  covers R-type, `lw`, `sw`, and `beq`. This tool adds I-type ALU, `jal`, `jalr`, `lui`, and `auipc`.
  That requires `ALUSrcA` (to select the PC or zero), a `PC+4` option for `WBSel`, a `Jump` signal,
  and `ALUOp = 11`.

## Known limitations

- Only the 37 RV32I instructions listed in the spec are supported. `FENCE`, `ECALL`, `EBREAK`, RV64I,
  and all extensions (M, A, F, D, C, Zicsr, Zifencei) are rejected with an explanation.
- Pseudo-instructions such as `nop`, `li`, and `ret` are not accepted.
- One instruction at a time, with no labels.
- Nothing is executed or simulated.
- Input is the 32-bit word value, not bytes in little-endian memory order.

## Agent prompt files

- [`prompts/spec.md`](prompts/spec.md): the full project specification, used to prompt Claude Code to
  build the application, tests, and this README.

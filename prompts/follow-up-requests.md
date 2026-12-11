# Follow-up requests

`spec.md` is the original prompt and has not been changed since. This file records what came after it:
the design requests given to Claude Code in chat, quoted as typed, and the rules that resulted.

**Where this file and `spec.md` differ, this file is correct.** Section and rule numbers (such as §7 or
R1.2) refer to `spec.md`.

## 1. Hosting

> I want to make some changed about where it's going to be hosted. I want this to be hosted possibly
> on Cloudflare pages instead of blue

Replaces every mention of `blue.cs.sonoma.edu` (§1.4, §6.6, §7, §8.8, §9):

- The site is hosted as static files on Cloudflare Workers, at
  <https://riscv-32decoder.valenciajustin6.workers.dev/>. It was first planned for Cloudflare Pages.
- The GitHub repository is connected to Cloudflare, so every push to `main` builds and deploys the
  site. This replaces the `scp` and `chmod` steps in §7.
- Cloudflare runs Wrangler during the deploy. It is not a project dependency (§6.1).
- Cloudflare Web Analytics stays off: it injects a script, which would violate §1.5 and §6.4.

| Setting | Value |
|---------|-------|
| Production branch | `main` |
| Build command | `npm test && npm run build` (a failing test blocks the deploy) |
| Deploy command | `npx wrangler deploy` (the default; Wrangler detects the Vite project and publishes `dist/`) |
| Build variable | `NODE_VERSION` = `24` |

Dark mode (O6) was also chosen as the only optional feature to build.

## 2. Mode order and binary input

> First in the UI switch around Encode to be first, and Decode second. Then in the Decode section,
> when inputting the binary numbers allow it to accept spaces in between

- **R1.2** The mode selector lists **Encode** first and **Decode** second. The default mode is Encode.
- **R2.1** Interior whitespace is allowed in binary input only. Underscores are still not allowed.
- **R2.3** Spaces or tabs may separate the 32 binary digits in any grouping.

Additional cases for §8.4:

| Input | Expected result |
|-------|-----------------|
| `0000000 00101 00000 000 00001 0010011` | *valid*: `addi x1, x0, 5` |
| `0x0050 0093` | `BAD_FORMAT` (spaces are allowed only in binary) |
| `0000 0001` | `BAD_FORMAT` (not read as hex) |

## 3. Suggested instruction

> instead of having a prefilled encode/decode already in the input line, maybe put the same
> suggersted instruction, but disapears when the user starts typing. Instead a little bit below the
> decoder, put an example of what it looks like encoded/decoded when the user switches between the two.

- **R1.6** The page loads with an empty input. The suggested instruction is placeholder text, which
  disappears when the user types.

The example was first shown in the result panel. Request 4 moved it.

## 4. Usage guide

> Instead of having the example being right there without the user input, please put a section below
> that details simply in a few steps how to use this and move that example to that section. Keep the
> example in the input text, and change to something like "ex: addi ra, zero, 5"

- **R1.1** A "How to use" section sits between the result panel and the "About RV32I encoding" section.
- **R1.6** The placeholder is `ex: addi x1, x0, 5` in Encode mode (`ex: addi ra, zero, 5` with ABI
  names) and `ex: 0x00500093` in Decode mode.
- **R1.9** (new) The "How to use" section explains the tool in four short steps, followed by one worked
  example of the suggested instruction:
  - a line labeled "Example:" with both sides of the conversion (`addi x1, x0, 5 → 0x00500093`,
    reversed in Decode mode)
  - its description (R7.1) and its bit grid (R5.2)

  The example follows the mode and the register name toggle, and does not change as the user types.

While the input is empty, the result panel shows the empty-state message, as R1.7 already says.

## 5. Example buttons

> A bug I noticed was that when a user clicks on the example instructions to see the encode/decoding,
> the examples jump straight to decode instead of staying on their desired mode

- **R1.8** Clicking an example button keeps the current mode and fills the input with that mode's
  version of the instruction. In Encode mode, register names follow the register name toggle.

| Button label | Decode mode input | Encode mode input |
|--------------|-------------------|-------------------|
| `add` (R) | `0x002081B3` | `add x3, x1, x2` |
| `addi` (I) | `0x00500093` | `addi x1, x0, 5` |
| `lw` (I) | `0x00812283` | `lw x5, 8(x2)` |
| `sw` (S) | `0x00512623` | `sw x5, 12(x2)` |
| `beq` (B) | `0xFE208CE3` | `beq x1, x2, -8` |
| `lui` (U) | `0x123452B7` | `lui x5, 0x12345` |
| `jal` (J) | `0x010000EF` | `jal x1, 16` |
| Invalid | `0x02000033` | `mul x0, x0, x0` |

## 6. Clearer error message

> Another thing: Unknown mnemonic "mul". Supported: RV32I base instructions (no pseudo-instructions).
> Change this error to be more user friendly and a bit more understndable

- **§5.2** The `UNKNOWN_MNEMONIC` message is now: `"<token>" is not an instruction this tool supports. It only knows the basic RV32I set (like add, lw, and beq), so multiply, divide, and shortcuts like nop or li will not work.`

## Corrections found while building

These were not requested in chat. They fix points where `spec.md` did not match the tools or itself.

- **§6.1** Node.js 22.12 or later is required, not 20, because the current Vitest needs it.
- **E0.1, E0.2** Error messages are shown word for word, except `EMPTY`. Empty input shows no error,
  as R1.7 says, and clearing the input removes any error.
- **§6.3** The source has helper files that the original layout does not list:

| File | Purpose |
|------|---------|
| `src/core/bits.js` | Bit extraction and binary formatting |
| `src/core/describe.js` | Plain-English descriptions (R7.1) and field meanings (R5.4) |
| `src/ui/bit-grid.js` | The 32-bit grid and its legend (R5.2) |
| `src/ui/dom.js` | Element creation |
| `prompts/follow-up-requests.md` | This file |

## Updated manual checks

These replace steps 1 and 2 of §8.7. Steps 3 to 9 are unchanged.

1. The page loads in Encode mode with an empty input, the placeholder `ex: addi x1, x0, 5`, the
   empty-state message, the "How to use" section with its example, and no console errors. Switching to
   Decode mode changes the placeholder and reverses the example.
2. In each mode, click every example button. The mode does not change, and each button shows the correct
   assembly and format badge. **Invalid** shows the `BAD_FUNCT` message in Decode mode and the
   `UNKNOWN_MNEMONIC` message in Encode mode.

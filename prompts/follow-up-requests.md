# Follow-up requests

Design requests given to Claude Code in chat after `spec.md` was written, quoted as typed. Each
change was also made in `spec.md`, which describes the current behavior.

## 1. Hosting

> I want to make some changed about where it's going to be hosted. I want this to be hosted possibly
> on Cloudflare pages instead of blue

Hosting moved from `blue.cs.sonoma.edu` to Cloudflare. The site was first planned for Cloudflare
Pages and was deployed on Cloudflare Workers. Dark mode (O6) was chosen as the only optional feature.

## 2. Mode order and binary input

> First in the UI switch around Encode to be first, and Decode second. Then in the Decode section,
> when inputting the binary numbers allow it to accept spaces in between

Encode became the first and default mode (R1.2), and binary input accepts spaces (R2.1, R2.3).

## 3. Suggested instruction

> instead of having a prefilled encode/decode already in the input line, maybe put the same
> suggersted instruction, but disapears when the user starts typing. Instead a little bit below the
> decoder, put an example of what it looks like encoded/decoded when the user switches between the two.

The pre-filled input became placeholder text (R1.6), with an example shown below it.

## 4. Usage guide

> Instead of having the example being right there without the user input, please put a section below
> that details simply in a few steps how to use this and move that example to that section. Keep the
> example in the input text, and change to something like "ex: addi ra, zero, 5"

The example moved into a new "How to use" section (R1.9), and the placeholder gained its `ex: `
prefix (R1.6).

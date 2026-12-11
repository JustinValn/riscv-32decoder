import { describe, expect, it } from 'vitest';
import { decode } from '../src/core/decoder.js';
import { encode } from '../src/core/encoder.js';
import { formatAssembly } from '../src/core/format.js';
import { insertImmediate } from '../src/core/immediates.js';
import { FIELD_POSITIONS, IMMEDIATES, INSTRUCTIONS } from '../src/core/isa.js';
import { DECODE_VECTORS, ENCODE_VECTORS } from './vectors.js';

const SEED = 351;
const WORD_COUNT = 20000;

/** Mulberry32: a small deterministic generator, so failures are repeatable. */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function randomInteger(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Picks an in-range immediate, choosing each endpoint 10% of the time. */
function randomImmediate(random, { min, max, even }) {
  const choice = random();
  if (choice < 0.1) return min;
  if (choice < 0.2) return max;
  const value = randomInteger(random, min, max);
  return even ? value & ~1 : value;
}

/** Builds a word directly from the tables, without going through encode(). */
function randomWord(random) {
  const instruction = INSTRUCTIONS[randomInteger(random, 0, INSTRUCTIONS.length - 1)];
  const { opcode, funct3, funct7, layout, format } = instruction;
  const registers = {
    rd: format === 'S' || format === 'B' ? 0 : randomInteger(random, 0, 31),
    rs1: format === 'U' || format === 'J' ? 0 : randomInteger(random, 0, 31),
    rs2: ['R', 'S', 'B'].includes(format) ? randomInteger(random, 0, 31) : 0,
  };
  const rule = IMMEDIATES[layout];
  let word = rule ? insertImmediate(randomImmediate(random, rule), layout) : 0;
  for (const [name, value] of Object.entries({ opcode, funct3, funct7, ...registers })) {
    word |= (value ?? 0) << FIELD_POSITIONS[name].lo;
  }
  return { word: word >>> 0, mnemonic: instruction.mnemonic };
}

describe('round trips', () => {
  it.each(DECODE_VECTORS)('re-encodes word %i', (word) => {
    expect(encode(formatAssembly(decode(word)))).toBe(word);
    expect(encode(formatAssembly(decode(word), { abiNames: true }))).toBe(word);
  });

  it.each(ENCODE_VECTORS)('canonicalizes "%s"', (text, _, canonical) => {
    expect(formatAssembly(decode(encode(text)))).toBe(canonical);
  });

  it(`re-encodes ${WORD_COUNT} generated words`, () => {
    const random = createRandom(SEED);
    const seen = new Set();
    for (let count = 0; count < WORD_COUNT; count += 1) {
      const { word, mnemonic } = randomWord(random);
      const decoded = decode(word);
      const assembly = formatAssembly(decoded);
      expect(decoded.mnemonic).toBe(mnemonic);
      expect(encode(assembly), assembly).toBe(word);
      seen.add(mnemonic);
    }
    expect(seen.size).toBe(INSTRUCTIONS.length);
  });
});

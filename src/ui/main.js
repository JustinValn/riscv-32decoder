import { decode } from '../core/decoder.js';
import { encode } from '../core/encoder.js';
import { DecodeError, EncodeError } from '../core/errors.js';
import { formatAssembly, formatHex } from '../core/format.js';
import { parseMachineCode } from '../core/input.js';
import { createElement } from './dom.js';
import { renderResult } from './render.js';

// Suggested in the empty input and explained below it: addi x1, x0, 5.
const SUGGESTED_WORD = 0x00500093;

const INPUT_LABELS = {
  encode: 'Assembly',
  decode: 'Machine code (hex or binary)',
};

const EXAMPLES = [
  ['add', 'R', '0x002081B3'],
  ['addi', 'I', '0x00500093'],
  ['lw', 'I', '0x00812283'],
  ['sw', 'S', '0x00512623'],
  ['beq', 'B', '0xFE208CE3'],
  ['lui', 'U', '0x123452B7'],
  ['jal', 'J', '0x010000EF'],
  ['Invalid', null, '0x02000033'],
];

const input = document.querySelector('#instruction');
const inputLabel = document.querySelector('#instruction-label');
const errorMessage = document.querySelector('#error');
const result = document.querySelector('#result');
const examples = document.querySelector('#examples');
const modeRadios = document.querySelectorAll('input[name="mode"]');
const registerRadios = document.querySelectorAll('input[name="registers"]');

// Below this width 32 cells are too small to read, so the grid uses two rows.
const narrowScreen = window.matchMedia('(max-width: 760px)');

const state = { mode: 'encode', abiNames: false };

/**
 * Decodes the current input.
 * @returns {{ status: 'valid', decoded: object } | { status: 'empty' }
 *   | { status: 'invalid', message: string }}
 */
function evaluateInput() {
  try {
    const word = state.mode === 'decode' ? parseMachineCode(input.value) : encode(input.value);
    return { status: 'valid', decoded: decode(word) };
  } catch (error) {
    if (!(error instanceof DecodeError || error instanceof EncodeError)) {
      throw error;
    }
    // Empty input is a starting point, not a mistake, so it is not an error.
    return error.code === 'EMPTY'
      ? { status: 'empty' }
      : { status: 'invalid', message: error.message };
  }
}

/** Builds the example for the current mode: what to type and what it becomes. */
function createExample() {
  const decoded = decode(SUGGESTED_WORD);
  const assembly = formatAssembly(decoded, { abiNames: state.abiNames });
  const hex = formatHex(decoded.word);
  return state.mode === 'encode'
    ? { decoded, from: assembly, to: hex }
    : { decoded, from: hex, to: assembly };
}

function update() {
  const { status, decoded = null, message = '' } = evaluateInput();
  const options = { abiNames: state.abiNames, narrow: narrowScreen.matches };
  errorMessage.textContent = message;
  input.setAttribute('aria-invalid', `${status === 'invalid'}`);
  if (status === 'empty') {
    const example = createExample();
    input.placeholder = example.from;
    renderResult(result, example.decoded, { ...options, example });
  } else {
    renderResult(result, decoded, options);
  }
}

/** Switches mode and replaces the input, so old text is never misread. */
function setInput(mode, value) {
  state.mode = mode;
  for (const radio of modeRadios) {
    radio.checked = radio.value === mode;
  }
  inputLabel.textContent = INPUT_LABELS[mode];
  input.value = value;
  update();
}

for (const [name, format, value] of EXAMPLES) {
  const content = format === null ? [name] : [createElement('code', {}, name), ` (${format})`];
  const button = createElement('button', { type: 'button' }, ...content);
  button.addEventListener('click', () => setInput('decode', value));
  examples.append(button);
}

for (const radio of modeRadios) {
  radio.addEventListener('change', () => setInput(radio.value, ''));
}

for (const radio of registerRadios) {
  radio.addEventListener('change', () => {
    state.abiNames = radio.value === 'abi';
    update();
  });
}

input.addEventListener('input', update);
narrowScreen.addEventListener('change', update);

setInput('encode', '');

import { decode } from '../core/decoder.js';
import { encode } from '../core/encoder.js';
import { DecodeError, EncodeError } from '../core/errors.js';
import { parseMachineCode } from '../core/input.js';
import { createElement } from './dom.js';
import { renderResult } from './render.js';

const INITIAL_INPUT = 'addi x1, x0, 5';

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

/** Decodes the current input. Returns an error message for invalid input. */
function evaluateInput() {
  try {
    const word = state.mode === 'decode' ? parseMachineCode(input.value) : encode(input.value);
    return { decoded: decode(word), error: '' };
  } catch (error) {
    if (!(error instanceof DecodeError || error instanceof EncodeError)) {
      throw error;
    }
    // Empty input is a starting point, not a mistake, so it shows no error.
    return { decoded: null, error: error.code === 'EMPTY' ? '' : error.message };
  }
}

function update() {
  const { decoded, error } = evaluateInput();
  errorMessage.textContent = error;
  input.setAttribute('aria-invalid', error === '' ? 'false' : 'true');
  renderResult(result, decoded, { abiNames: state.abiNames, narrow: narrowScreen.matches });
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

setInput('encode', INITIAL_INPUT);

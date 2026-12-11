import { toBinary } from '../core/bits.js';
import { SIGNAL_MEANINGS } from '../core/control.js';
import { describeField, describeInstruction } from '../core/describe.js';
import { formatAssembly, formatBinary, formatHex } from '../core/format.js';
import { explainImmediate } from '../core/immediates.js';
import { formatRange, renderBitGrid } from './bit-grid.js';
import { createElement } from './dom.js';

const EMPTY_MESSAGE = 'Enter a valid instruction to see its breakdown.';

function renderPanel(title, ...children) {
  return createElement('section', { class: 'panel' }, createElement('h3', {}, title), ...children);
}

function renderTable(className, headings, rows) {
  const headerCells = headings.map((heading) => createElement('th', { scope: 'col' }, heading));
  return createElement(
    'table',
    { class: className },
    createElement('thead', {}, createElement('tr', {}, ...headerCells)),
    createElement('tbody', {}, ...rows),
  );
}

function renderHeader(decoded, options) {
  return createElement(
    'div',
    { class: 'result-header' },
    createElement(
      'div',
      { class: 'title-line' },
      createElement('h2', { class: 'assembly' }, formatAssembly(decoded, options)),
      createElement('span', { class: 'badge' }, `${decoded.format}-type`),
    ),
    createElement('p', { class: 'description' }, describeInstruction(decoded, options)),
    createElement(
      'dl',
      { class: 'encodings' },
      createElement('div', {}, createElement('dt', {}, 'Hex'), createElement('dd', {}, formatHex(decoded.word))),
      createElement('div', {}, createElement('dt', {}, 'Binary'), createElement('dd', {}, formatBinary(decoded))),
    ),
  );
}

/** Lets long text such as 'imm[20|10:1|11|19:12]' wrap, but only after a '|'. */
function withBreaks(text) {
  return text
    .split(/(?<=\|)/)
    .flatMap((part, index) => (index === 0 ? [part] : [createElement('wbr'), part]));
}

function renderFieldTable(decoded, options) {
  const rows = decoded.fields.map((field) =>
    createElement(
      'tr',
      {},
      createElement(
        'th',
        { scope: 'row' },
        createElement(
          'span',
          { class: 'field-name', 'data-category': field.category },
          ...withBreaks(field.name),
        ),
      ),
      createElement('td', { class: 'range' }, formatRange(field.hi, field.lo)),
      createElement('td', { class: 'mono binary' }, toBinary(field.value, field.hi - field.lo + 1)),
      createElement('td', { class: 'mono' }, `${field.value}`),
      createElement('td', {}, ...withBreaks(describeField(decoded, field, options))),
    ),
  );
  return renderPanel(
    'Fields',
    renderTable('field-table', ['Field', 'Bits', 'Binary', 'Decimal', 'Meaning'], rows),
  );
}

/** Formats a bit range in brackets, e.g. 'imm[10:5]' or 'inst[7]'. */
function formatSlice(name, hi, lo) {
  return hi === lo ? `${name}[${hi}]` : `${name}[${hi}:${lo}]`;
}

function renderStep(label, ...content) {
  return createElement(
    'li',
    {},
    createElement('span', { class: 'step-label' }, label),
    createElement('span', { class: 'mono step-value' }, ...content),
  );
}

function renderImmediate(decoded) {
  const title = 'Immediate reassembly';
  const explanation = explainImmediate(decoded);
  if (explanation === null) {
    return renderPanel(title, createElement('p', {}, 'R-type instructions have no immediate.'));
  }
  if (explanation.kind === 'shamt') {
    const { bits, value } = explanation;
    return renderPanel(
      title,
      createElement('p', { class: 'mono' }, `shamt = inst[24:20] = ${bits} = ${value}`),
    );
  }

  const { assembled, implicitLowBits, extended, value } = explanation;
  const segments = decoded.immSegments.map(({ immHi, immLo, instHi, instLo, bits }) =>
    createElement(
      'li',
      {},
      `${formatSlice('imm', immHi, immLo)} ← ${formatSlice('inst', instHi, instLo)} = ${bits}`,
    ),
  );
  if (implicitLowBits > 0) {
    const bits = '0'.repeat(implicitLowBits);
    segments.push(
      createElement(
        'li',
        { class: 'implicit' },
        `${formatSlice('imm', implicitLowBits - 1, 0)} = ${bits} (implicit, not stored)`,
      ),
    );
  }

  const storedLength = assembled.length - implicitLowBits;
  const steps = [
    renderStep(
      `Assembled, ${formatSlice('imm', assembled.length - 1, 0)}`,
      assembled.slice(0, storedLength),
      createElement('span', { class: 'implicit' }, assembled.slice(storedLength)),
    ),
  ];
  if (extended !== null) {
    const added = extended.length - assembled.length;
    steps.push(
      renderStep(
        `Sign-extended to 32 bits by copying imm[${assembled.length - 1}] = ${assembled[0]}`,
        createElement('span', { class: 'implicit' }, extended.slice(0, added)),
        extended.slice(added),
      ),
    );
  }
  steps.push(renderStep('Final value', `${value} (${formatHex(value)})`));

  return renderPanel(
    title,
    createElement('ul', { class: 'segments mono' }, ...segments),
    createElement('ol', { class: 'steps' }, ...steps),
  );
}

function renderControl({ control }) {
  const rows = Object.entries(SIGNAL_MEANINGS).map(([name, meaning]) => {
    const value = control[name];
    const state = value === 1 ? 'asserted' : 'plain';
    return createElement(
      'tr',
      {},
      createElement('th', { scope: 'row' }, name),
      createElement('td', {}, createElement('span', { class: `signal ${state}` }, `${value}`)),
      createElement('td', {}, meaning),
    );
  });
  return renderPanel(
    'Control signals',
    createElement(
      'dl',
      { class: 'datapath' },
      createElement('div', {}, createElement('dt', {}, 'ALU operation'), createElement('dd', {}, control.aluOperation)),
      createElement('div', {}, createElement('dt', {}, 'Next PC'), createElement('dd', {}, control.nextPc)),
    ),
    renderTable('control-table', ['Signal', 'Value', 'Meaning'], rows),
    createElement('p', { class: 'note' }, 'X means “don’t care”: the value does not affect the result.'),
  );
}

/**
 * Replaces the result panel's contents.
 * @param {HTMLElement} container
 * @param {object|null} decoded DecodedInstruction, or null for the empty state.
 * @param {{ abiNames: boolean, narrow: boolean }} options
 */
export function renderResult(container, decoded, options) {
  if (decoded === null) {
    container.replaceChildren(createElement('p', { class: 'empty' }, EMPTY_MESSAGE));
    return;
  }
  container.replaceChildren(
    renderHeader(decoded, options),
    renderBitGrid(decoded, options.narrow),
    createElement(
      'div',
      { class: 'panels' },
      renderFieldTable(decoded, options),
      renderImmediate(decoded),
    ),
    renderControl(decoded),
  );
}

/**
 * Replaces the guide's worked example.
 * @param {HTMLElement} container
 * @param {{ decoded: object, from: string, to: string }} example The decoded
 *   instruction, and its text before and after conversion in the current mode.
 * @param {{ abiNames: boolean, narrow: boolean }} options
 */
export function renderExample(container, { decoded, from, to }, options) {
  container.replaceChildren(
    createElement(
      'p',
      {},
      createElement('strong', {}, 'Example:'),
      ' ',
      createElement('code', {}, from),
      ' → ',
      createElement('code', {}, to),
    ),
    createElement('p', {}, describeInstruction(decoded, options)),
    renderBitGrid(decoded, options.narrow),
  );
}

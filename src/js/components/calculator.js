import { icon } from './icons.js';

/**
 * Zero-eval recursive-descent arithmetic parser supporting +, -, *, /,
 * unary +/-, decimals, and nested parentheses. CSP-safe (no eval / Function).
 */
function safeEvaluateExpression(input) {
  const tokens = [];
  let i = 0;
  const s = String(input || '');

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dotCount += 1;
        if (dotCount > 1) return NaN;
        numStr += s[i];
        i += 1;
      }
      if (numStr === '.') return NaN;
      tokens.push({ type: 'num', value: Number(numStr) });
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    return NaN;
  }

  if (tokens.length === 0) return 0;

  let pos = 0;
  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseExpression() {
    let left = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      if (op === '/' && right === 0) return NaN;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return NaN;
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const val = parseExpression();
      if (!peek() || peek().type !== 'op' || peek().value !== ')') return NaN;
      consume();
      return val;
    }
    return NaN;
  }

  const out = parseExpression();
  if (pos !== tokens.length || !Number.isFinite(out)) return NaN;
  return out;
}

export function openCalculatorModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let expr = '';
  let result = '0';

  modalRoot.setAttribute('aria-hidden', 'false');
  modalRoot.classList.add('open');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-modal></div>
    <div class="modal-dialog modal-calc" role="dialog" aria-modal="true" aria-label="AMT Aviation Calculator">
      <div class="modal-header">
        <div>
          <h2 class="modal-title">AMT Calculator &amp; Quick Formulas</h2>
          <p class="modal-subtitle">Offline desktop utility for Weight &amp; Balance, Torque, and Ohm's Law</p>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Close calculator">${icon('x')}</button>
      </div>
      <div class="modal-body calc-layout">
        <div class="calc-pad-col">
          <div class="calc-display">
            <div class="calc-expr" id="calc-expr">&nbsp;</div>
            <div class="calc-result" id="calc-result">0</div>
          </div>
          <div class="calc-grid" id="calc-grid">
            <button class="calc-key key-fn" data-key="C">C</button>
            <button class="calc-key key-fn" data-key="BS">⌫</button>
            <button class="calc-key key-fn" data-key="(">(</button>
            <button class="calc-key key-fn" data-key=")">)</button>

            <button class="calc-key" data-key="7">7</button>
            <button class="calc-key" data-key="8">8</button>
            <button class="calc-key" data-key="9">9</button>
            <button class="calc-key key-op" data-key="/">÷</button>

            <button class="calc-key" data-key="4">4</button>
            <button class="calc-key" data-key="5">5</button>
            <button class="calc-key" data-key="6">6</button>
            <button class="calc-key key-op" data-key="*">×</button>

            <button class="calc-key" data-key="1">1</button>
            <button class="calc-key" data-key="2">2</button>
            <button class="calc-key" data-key="3">3</button>
            <button class="calc-key key-op" data-key="-">−</button>

            <button class="calc-key" data-key="0">0</button>
            <button class="calc-key" data-key=".">.</button>
            <button class="calc-key key-eq" data-key="=">=</button>
            <button class="calc-key key-op" data-key="+">+</button>
          </div>
        </div>

        <div class="calc-ref-col">
          <h3 class="ref-heading">AMT Quick Reference Formulas</h3>
          <div class="formula-card">
            <div class="formula-name">Torque Wrench Extension</div>
            <code>Tw = Td × L / (L + E)</code>
            <p>L = wrench length, E = inline extension length</p>
          </div>
          <div class="formula-card">
            <div class="formula-name">Weight &amp; Balance CG</div>
            <code>CG = Total Moment / Total Weight</code>
            <p>Moment = Weight × Arm (Datum station)</p>
          </div>
          <div class="formula-card">
            <div class="formula-name">Ohm's Law &amp; DC Power</div>
            <code>E = I × R &nbsp;|&nbsp; P = E × I</code>
            <p>Voltage (V), Current (A), Resistance (Ω), Power (W)</p>
          </div>
          <div class="formula-card">
            <div class="formula-name">Solid Rivet Shop Head</div>
            <code>Width = 1.5D &nbsp;|&nbsp; Height = 0.5D</code>
            <p>Minimum edge distance = 2D; pitch = 3D to 4D</p>
          </div>
          <div class="formula-card">
            <div class="formula-name">ISA Sea-Level Standard</div>
            <code>15°C (59°F) &nbsp;|&nbsp; 29.92 inHg (1013.25 hPa)</code>
            <p>Lapse rate ≈ 2°C per 1,000 ft</p>
          </div>
        </div>
      </div>
    </div>
  `;

  const exprEl = modalRoot.querySelector('#calc-expr');
  const resEl = modalRoot.querySelector('#calc-result');

  const updateDisplay = () => {
    exprEl.textContent = expr || '\u00A0';
    resEl.textContent = result;
  };

  const evaluateSafe = (raw) => {
    const val = safeEvaluateExpression(raw);
    if (!Number.isFinite(val)) return 'Error';
    return String(Math.round(val * 1000000) / 1000000);
  };

  const handleKey = (key) => {
    if (key === 'C') {
      expr = '';
      result = '0';
    } else if (key === 'BS') {
      expr = expr.slice(0, -1);
      if (!expr) result = '0';
    } else if (key === '=') {
      result = evaluateSafe(expr);
      if (result !== 'Error') expr = result;
    } else if (expr.length < 64) {
      expr += key;
    }
    updateDisplay();
  };

  modalRoot.querySelector('#calc-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]');
    if (btn) handleKey(btn.dataset.key);
  });

  const closeModal = () => {
    modalRoot.classList.remove('open');
    modalRoot.setAttribute('aria-hidden', 'true');
    modalRoot.innerHTML = '';
    window.removeEventListener('keydown', onKeyDown);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      closeModal();
      return;
    }
    if (/^[0-9+\-*/().]$/.test(e.key)) {
      e.preventDefault();
      handleKey(e.key);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleKey('=');
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      handleKey('BS');
    }
  };

  window.addEventListener('keydown', onKeyDown);
  modalRoot.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', closeModal);
  });
}

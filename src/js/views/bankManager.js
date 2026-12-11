import { SUBJECTS, getSubjectById } from '../../data/subjects.js';
import { store } from '../state.js';
import { icon } from '../components/icons.js';
import { isElectronDesktop } from '../storage.js';
import { showToast } from '../components/toast.js';

let selectedBankSubject = 'air-law';

export function renderBankManagerView(container) {
  const all = store.getAllQuestions();
  const filtered = all.filter((q) => q.subjectId === selectedBankSubject);
  const sub = getSubjectById(selectedBankSubject);
  const letters = ['A', 'B', 'C', 'D'];

  container.innerHTML = `
    <div class="view-page bank-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Question Bank Manager</h1>
          <p class="page-subtitle">5 sample questions per subject are loaded for testing. Easily add, import, or export full 30/50-item banks.</p>
        </div>
        <div class="header-btn-group">
          <button class="btn btn-navy btn-sm" id="btn-import-json">${icon('upload')} Import JSON</button>
          <button class="btn btn-ghost btn-sm" id="btn-export-json">${icon('download')} Export Bank</button>
          <input type="file" id="hidden-file-input" accept=".json,application/json" style="display:none;" />
        </div>
      </div>

      <!-- Subject Bank Coverage Strip -->
      <section class="bank-subject-tabs">
        ${SUBJECTS.map((s) => {
          const count = store.getQuestionsBySubject(s.id).length;
          return `
            <button
              type="button"
              class="bank-sub-tab ${s.id === selectedBankSubject ? 'active' : ''}"
              data-bank-sub="${s.id}"
            >
              <span class="bank-sub-code">${s.code}</span>
              <strong>${s.shortName}</strong>
              <span class="bank-sub-count">${count} / ${s.officialItemCount}</span>
            </button>
          `;
        }).join('')}
      </section>

      <div class="bank-two-col">
        <!-- Add New Question Form -->
        <section class="panel-card">
          <div class="panel-head">
            <h2>Add Question to ${sub ? sub.shortName : ''}</h2>
            <span class="muted">Official target: ${sub?.officialItemCount} items</span>
          </div>

          <form id="add-question-form" class="bank-form">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label" for="bq-topic">Topic</label>
                <input type="text" id="bq-topic" class="form-input" placeholder="e.g., Hydraulic Systems" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="bq-ref">Reference</label>
                <input type="text" id="bq-ref" class="form-input" placeholder="e.g., PCAR Part 5 / AC 43.13-1B" />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="bq-question">Question Stem</label>
              <textarea id="bq-question" class="form-textarea" rows="3" placeholder="Enter the multiple-choice question..." required></textarea>
            </div>

            <div class="form-group">
              <label class="form-label">Answer Choices (Select the correct radio button)</label>
              <div class="choice-inputs">
                ${[0, 1, 2, 3].map((i) => `
                  <div class="choice-input-row">
                    <label class="radio-correct" title="Mark ${letters[i]} as correct answer">
                      <input type="radio" name="bq-correct" value="${i}" ${i === 0 ? 'checked' : ''} />
                      <span>${letters[i]}</span>
                    </label>
                    <input type="text" id="bq-choice-${i}" class="form-input" placeholder="Choice ${letters[i]}" required />
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="bq-explanation">Explanation</label>
              <textarea id="bq-explanation" class="form-textarea" rows="2" placeholder="Explain why the correct answer is right..."></textarea>
            </div>

            <button type="submit" class="btn btn-gold">
              ${icon('plus')} Add to ${sub?.shortName} Bank
            </button>
          </form>
        </section>

        <!-- Loaded Questions List -->
        <section class="panel-card">
          <div class="panel-head">
            <h2>Loaded Questions (${filtered.length})</h2>
            ${store.data.deletedDefaultIds.length > 0 ? `
              <button class="btn btn-ghost btn-xs" id="btn-restore-defaults">Restore Defaults</button>
            ` : ''}
          </div>

          <div class="bank-list">
            ${filtered.map((q, idx) => `
              <div class="bank-q-row">
                <div class="bank-q-main">
                  <div class="q-tags">
                    <span class="q-id-badge">${q.id}</span>
                    <span class="q-topic-badge">${q.topic}</span>
                    ${q.isCustom ? '<span class="q-hint-badge">Custom</span>' : ''}
                  </div>
                  <p class="bank-q-text">${idx + 1}. ${q.question}</p>
                  <div class="bank-q-ans">Correct: <strong>${letters[q.correctIndex] || 'A'}.</strong> ${q.choices[q.correctIndex]}</div>
                </div>
                <button class="icon-btn danger" data-del-q="${q.id}" title="Delete question" aria-label="Delete ${q.id}">
                  ${icon('trash')}
                </button>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-bank-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedBankSubject = btn.dataset.bankSub;
      renderBankManagerView(container);
    });
  });

  container.querySelector('#add-question-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const topic = container.querySelector('#bq-topic').value;
    const reference = container.querySelector('#bq-ref').value;
    const question = container.querySelector('#bq-question').value;
    const explanation = container.querySelector('#bq-explanation').value;
    const choices = [0, 1, 2, 3].map((i) => container.querySelector(`#bq-choice-${i}`).value);
    const correctIndex = Number(container.querySelector('input[name="bq-correct"]:checked')?.value || 0);

    store.addCustomQuestion({
      subjectId: selectedBankSubject,
      topic,
      reference,
      question,
      choices,
      correctIndex,
      explanation,
    });
    showToast(`Question added to ${sub?.name}.`, 'success');
  });

  container.querySelectorAll('[data-del-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delQ;
      if (window.confirm(`Remove question ${id} from the question bank?`)) {
        store.deleteQuestion(id);
        showToast(`Question ${id} removed.`, 'info');
      }
    });
  });

  container.querySelector('#btn-restore-defaults')?.addEventListener('click', () => {
    store.restoreDefaultQuestions();
    showToast('Default sample questions restored.', 'success');
  });

  // Export JSON
  container.querySelector('#btn-export-json')?.addEventListener('click', async () => {
    const content = JSON.stringify(store.getAllQuestions(), null, 2);
    if (isElectronDesktop()) {
      const res = await window.electronAPI.exportJson('amt-question-bank.json', content);
      if (!res.canceled) showToast('Question bank exported successfully.', 'success');
    } else {
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'amt-question-bank.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Question bank JSON downloaded.', 'success');
    }
  });

  // Import JSON
  const processImportContent = (rawText) => {
    try {
      const parsed = JSON.parse(rawText);
      const arr = Array.isArray(parsed) ? parsed : parsed.questions;
      if (!Array.isArray(arr)) {
        showToast('Invalid JSON format: expected an array of question objects.', 'warning');
        return;
      }
      const added = store.importQuestions(arr);
      if (added > 0) {
        showToast(`Imported ${added} question${added === 1 ? '' : 's'} into bank.`, 'success');
      } else {
        showToast('No valid questions found in JSON file.', 'warning');
      }
    } catch {
      showToast('Could not parse JSON file.', 'warning');
    }
  };

  container.querySelector('#btn-import-json')?.addEventListener('click', async () => {
    if (isElectronDesktop()) {
      const res = await window.electronAPI.importJson();
      if (!res.canceled && res.content) {
        processImportContent(res.content);
      }
    } else {
      container.querySelector('#hidden-file-input')?.click();
    }
  });

  container.querySelector('#hidden-file-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => processImportContent(String(reader.result || ''));
    reader.readAsText(file);
  });
}

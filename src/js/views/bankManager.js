import { CapacitorHttp } from '@capacitor/core';
import { SUBJECTS, getSubjectById } from '../../data/subjects.js';
import { store } from '../state.js';
import { icon } from '../components/icons.js';
import { isElectronDesktop, isNativeMobile } from '../storage.js';
import { showToast } from '../components/toast.js';
import { openAdminLoginModal, openEditQuestionModal } from '../components/adminModal.js';
import { escapeHtml } from '../utils/escape.js';
import {
  base64ToUint8Array,
  downloadExcelTemplate,
  exportQuestionsToExcel,
  exportQuestionsToJson,
  parseDatasetBuffer,
} from '../io/spreadsheet.js';

let bankSearch = '';
let bankPage = 1;
let importReplaceMode = false;
const PAGE_SIZE = 40;

export function renderBankManagerView(container) {
  const selectedSubject = store.selectedBankSubject || 'powerplant';
  const all = store.getAllQuestions();
  const subjectQuestions = all.filter((q) => q.subjectId === selectedSubject);
  const sub = getSubjectById(selectedSubject);
  const letters = ['A', 'B', 'C', 'D'];

  const qLower = bankSearch.trim().toLowerCase();
  const filtered = qLower
    ? subjectQuestions.filter((q) =>
        `${q.id} ${q.topic} ${q.question} ${q.choices.join(' ')}`.toLowerCase().includes(qLower)
      )
    : subjectQuestions;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (bankPage > totalPages) bankPage = totalPages;
  const pageStart = (bankPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);
  const syncStatus = store.getSyncStatus();
  const syncHubUrl = store.data.preferences.syncHubUrl || syncStatus.sourceUrl;
  const streamlitHubUrl = store.data.preferences.streamlitHubUrl || 'http://localhost:8501';

  container.innerHTML = `
    <div class="view-page bank-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Question Bank &amp; Master Sync</h1>
          <p class="page-subtitle">
            Sync with the Master Database, export offline banks to upload via Streamlit Hub, or edit &amp; manage questionnaires.
          </p>
        </div>
        <div class="header-btn-group">
          ${store.isAdminUnlocked ? `
            <span class="pill-navy admin-status-pill">${icon('unlock')} Admin</span>
            <button class="btn btn-ghost btn-sm" id="btn-admin-lock" title="Lock admin database editing">
              ${icon('lock')} Lock
            </button>
          ` : `
            <button class="btn btn-ghost btn-sm" id="btn-admin-login" title="Unlock admin account to edit database entries">
              ${icon('lock')} Admin Login
            </button>
          `}
          <button class="btn btn-gold btn-sm" id="btn-download-template">
            ${icon('download')} Download Excel Template (.xlsx)
          </button>
        </div>
      </div>

      <!-- Master Database Sync & Streamlit Upload Hub -->
      <section class="panel-card sync-hub-panel">
        <div class="sync-hub-head">
          <div class="sync-hub-title">
            <strong>Master Database Sync &amp; Streamlit Hub</strong>
            <span class="sync-ver-badge mono">
              ${syncStatus.isSynced ? `v${escapeHtml(syncStatus.bankVersion)}` : 'Bundled'}
            </span>
          </div>
          <span class="muted">
            ${syncStatus.isSynced && syncStatus.syncedAt
              ? `Last synced ${escapeHtml(new Date(syncStatus.syncedAt).toLocaleString())} · ${syncStatus.count} items`
              : 'Keeps progress, notes, flags, and custom questions intact'}
          </span>
        </div>

        <div class="sync-hub-row">
          <label class="sync-row-label" for="sync-hub-url-input">Pull from Master (Sync URL)</label>
          <div class="sync-hub-controls">
            <input
              type="url"
              id="sync-hub-url-input"
              class="form-input"
              value="${escapeHtml(syncHubUrl)}"
              placeholder="https://raw.githubusercontent.com/Denberg28/AMT-Reviewer/main/database/bank-sync.json"
            />
            <button type="button" class="btn btn-navy btn-sm" id="btn-sync-hub-now">
              ${icon('retry')} Sync Now
            </button>
            ${syncStatus.isSynced ? `
              <button type="button" class="btn btn-ghost btn-sm" id="btn-reset-bundled">
                Use Bundled
              </button>
            ` : ''}
          </div>
        </div>

        <div class="sync-hub-divider"></div>

        <div class="sync-hub-row">
          <label class="sync-row-label" for="streamlit-hub-url-input">Upload Offline DB to Master (via Streamlit Hub)</label>
          <div class="sync-hub-controls">
            <input
              type="url"
              id="streamlit-hub-url-input"
              class="form-input"
              value="${escapeHtml(streamlitHubUrl)}"
              placeholder="http://localhost:8501 or https://your-amt-hub.streamlit.app"
            />
            <button type="button" class="btn btn-gold btn-sm" id="btn-export-offline-hub" ${all.length === 0 ? 'disabled' : ''}>
              ${icon('upload')} Export Offline DB for Hub (.json)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-open-streamlit-hub">
              Open Streamlit Hub
            </button>
          </div>
          <p class="sync-hub-hint muted">
            Workflow: Export your offline database above → open Streamlit Hub → go to <strong>Upload to Master DB</strong> to preview changes and publish to all offline PCs.
          </p>
        </div>
      </section>

      <!-- Import / Export Dataset Action Panel -->
      <section class="panel-card io-panel">
        <div class="io-grid">
          <div class="io-block">
            <div class="io-block-head">
              <strong>Import Dataset (Excel / CSV / JSON)</strong>
              <span class="muted">.xlsx, .xls, .csv, .json, or Hub sync pack</span>
            </div>
            <p class="io-desc">
              Rows with a <code>Subject</code> column route automatically to their matching subject. Blank Subject cells import into <strong>${escapeHtml(sub ? sub.name : 'selected subject')}</strong>.
            </p>
            <div class="io-controls">
              <button class="btn btn-navy btn-sm" id="btn-import-dataset">
                ${icon('upload')} Import Excel / CSV / JSON
              </button>
              <label class="inline-check">
                <input type="checkbox" id="chk-replace-mode" ${importReplaceMode ? 'checked' : ''} />
                <span>Replace existing questions in affected subject(s)</span>
              </label>
              <input
                type="file"
                id="hidden-dataset-input"
                accept=".xlsx,.xls,.csv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/json"
                style="display:none;"
              />
            </div>
          </div>

          <div class="io-block">
            <div class="io-block-head">
              <strong>Export Question Bank</strong>
              <span class="muted">Compatible with the Excel upload template</span>
            </div>
            <p class="io-desc">
              Export <strong>${escapeHtml(sub ? sub.shortName : '')}</strong> (${subjectQuestions.length} items) or the entire database (${all.length} items) for editing in Microsoft Excel or backup.
            </p>
            <div class="io-controls">
              <button class="btn btn-ghost btn-sm" id="btn-export-sub-xlsx" ${subjectQuestions.length === 0 ? 'disabled' : ''}>
                ${icon('download')} Export ${escapeHtml(sub?.shortName)} (.xlsx)
              </button>
              <button class="btn btn-ghost btn-sm" id="btn-export-all-xlsx" ${all.length === 0 ? 'disabled' : ''}>
                ${icon('download')} Export All (.xlsx)
              </button>
              <button class="btn btn-ghost btn-sm" id="btn-export-all-json" ${all.length === 0 ? 'disabled' : ''}>
                ${icon('download')} Export JSON
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Subject Tabs -->
      <section class="bank-subject-tabs">
        ${SUBJECTS.map((s) => {
          const count = store.getQuestionsBySubject(s.id).length;
          return `
            <button
              type="button"
              class="bank-sub-tab ${s.id === selectedSubject ? 'active' : ''}"
              data-bank-sub="${s.id}"
            >
              <strong>${escapeHtml(s.shortName)}</strong>
              <span class="bank-sub-count">${count} ${count === 1 ? 'item' : 'items'}</span>
            </button>
          `;
        }).join('')}
      </section>

      <div class="bank-two-col">
        <!-- Add Single Question Form -->
        <section class="panel-card">
          <div class="panel-head">
            <h2>Add Question to ${escapeHtml(sub ? sub.name : '')}</h2>
            <span class="muted">Official exam: ${sub?.officialItemCount} items</span>
          </div>

          <form id="add-question-form" class="bank-form">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label" for="bq-topic">Topic</label>
                <input type="text" id="bq-topic" class="form-input" placeholder="e.g., Turbine Engines" />
              </div>
              <div class="form-group">
                <label class="form-label" for="bq-ref">Reference (Optional)</label>
                <input type="text" id="bq-ref" class="form-input" placeholder="e.g., PCAR Part 5 / FAA-H-8083" />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="bq-question">Question Stem</label>
              <textarea id="bq-question" class="form-textarea" rows="3" placeholder="Enter the multiple-choice question..." required></textarea>
            </div>

            <div class="form-group">
              <label class="form-label">Answer Choices (Choice D optional for 3-choice FAA/CAAP format)</label>
              <div class="choice-inputs">
                ${[0, 1, 2, 3].map((i) => `
                  <div class="choice-input-row">
                    <label class="radio-correct" title="Mark ${letters[i]} as correct answer">
                      <input type="radio" name="bq-correct" value="${i}" ${i === 0 ? 'checked' : ''} />
                      <span>${letters[i]}</span>
                    </label>
                    <input
                      type="text"
                      id="bq-choice-${i}"
                      class="form-input"
                      placeholder="Choice ${letters[i]}${i === 3 ? ' (Optional)' : ''}"
                      ${i < 2 ? 'required' : ''}
                    />
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="bq-explanation">Explanation (Optional)</label>
              <textarea id="bq-explanation" class="form-textarea" rows="2" placeholder="Explain why the correct answer is right..."></textarea>
            </div>

            <button type="submit" class="btn btn-gold">
              ${icon('plus')} Add to ${escapeHtml(sub?.shortName)} Bank
            </button>
          </form>
        </section>

        <!-- Loaded Questions List -->
        <section class="panel-card">
          <div class="panel-head">
            <div>
              <h2>${escapeHtml(sub?.name)} (${subjectQuestions.length} loaded)</h2>
            </div>
            <div class="header-btn-group">
              ${subjectQuestions.length > 0 ? `
                <button class="btn btn-danger btn-xs" id="btn-clear-subject">Clear Subject</button>
              ` : ''}
              ${store.data.deletedDefaultIds.length > 0 ? `
                <button class="btn btn-ghost btn-xs" id="btn-restore-defaults">Restore Powerplant PDF</button>
              ` : ''}
            </div>
          </div>

          ${subjectQuestions.length > 0 ? `
            <div class="bank-filter-bar">
              <input
                type="text"
                id="bank-filter-input"
                class="form-input"
                placeholder="Filter ${subjectQuestions.length} questions by keyword, topic, or ID..."
                value="${escapeHtml(bankSearch)}"
              />
              ${totalPages > 1 ? `
                <div class="pager-controls">
                  <button type="button" class="btn btn-ghost btn-xs" id="btn-bank-prev" ${bankPage <= 1 ? 'disabled' : ''}>Prev</button>
                  <span class="mono muted">${bankPage}/${totalPages}</span>
                  <button type="button" class="btn btn-ghost btn-xs" id="btn-bank-next" ${bankPage >= totalPages ? 'disabled' : ''}>Next</button>
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="bank-list">
            ${pageItems.length === 0 ? `
              <div class="empty-state">
                ${subjectQuestions.length === 0
                  ? `This subject is currently blank (0 questions). Download the Excel Template above, add your questions, and click <strong>Import Excel / CSV / JSON</strong>.`
                  : 'No questions matched your filter.'}
              </div>
            ` : pageItems.map((q, idx) => `
              <div class="bank-q-row">
                <div class="bank-q-main">
                  <div class="q-tags">
                    <span class="q-id-badge">${escapeHtml(q.id)}</span>
                    <span class="q-topic-badge">${escapeHtml(q.topic)}</span>
                    ${q.isCustom ? '<span class="q-hint-badge">Imported / Custom</span>' : ''}
                    ${q.isEdited ? '<span class="pill-navy" style="font-size:10px;padding:1px 6px;">Edited</span>' : ''}
                  </div>
                  <p class="bank-q-text">${pageStart + idx + 1}. ${escapeHtml(q.question)}</p>
                  <div class="bank-q-ans">Correct: <strong>${letters[q.correctIndex] || 'A'}.</strong> ${escapeHtml(q.choices[q.correctIndex])}</div>
                </div>
                <div class="bank-q-actions">
                  ${store.isAdminUnlocked ? `
                    <button class="icon-btn" data-edit-q="${escapeHtml(q.id)}" title="Edit question (Admin)" aria-label="Edit ${escapeHtml(q.id)}">
                      ${icon('edit')}
                    </button>
                  ` : ''}
                  <button class="icon-btn danger" data-del-q="${escapeHtml(q.id)}" title="Delete question" aria-label="Delete ${escapeHtml(q.id)}">
                    ${icon('trash')}
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    </div>
  `;

  // Subject tab switch
  container.querySelectorAll('[data-bank-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.selectedBankSubject = btn.dataset.bankSub;
      bankSearch = '';
      bankPage = 1;
      renderBankManagerView(container);
    });
  });

  // Download Excel Template
  container.querySelector('#btn-download-template')?.addEventListener('click', async () => {
    const ok = await downloadExcelTemplate();
    if (ok) showToast('AMT-Reviewer-Template.xlsx downloaded.', 'success');
  });

  // Master Sync URL & Streamlit Hub URL persistence
  container.querySelector('#sync-hub-url-input')?.addEventListener('change', (e) => {
    const val = e.target.value.trim();
    if (val) store.updatePreferences({ syncHubUrl: val });
  });

  container.querySelector('#streamlit-hub-url-input')?.addEventListener('change', (e) => {
    const val = e.target.value.trim();
    if (val) store.updatePreferences({ streamlitHubUrl: val });
  });

  // 1-Click Sync from Master Database
  container.querySelector('#btn-sync-hub-now')?.addEventListener('click', async () => {
    const urlInput = container.querySelector('#sync-hub-url-input');
    const url = (urlInput?.value || store.data.preferences.syncHubUrl || '').trim();
    if (!url) {
      showToast('Enter a Master Sync URL first.', 'warning');
      return;
    }
    store.updatePreferences({ syncHubUrl: url });

    const btn = container.querySelector('#btn-sync-hub-now');
    if (btn) btn.disabled = true;
    showToast('Checking Master Database Sync Hub...', 'info', 1800);

    try {
      let payload = null;
      if (isElectronDesktop() && window.electronAPI.fetchSyncBank) {
        const res = await window.electronAPI.fetchSyncBank(url);
        if (!res.ok) throw new Error(res.error || 'Sync failed.');
        payload = res.payload;
      } else if (isNativeMobile()) {
        const res = await CapacitorHttp.get({
          url,
          headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
          connectTimeout: 15000,
          readTimeout: 15000,
        });
        if (res.status < 200 || res.status >= 300) {
          throw new Error(`HTTP ${res.status}`);
        }
        payload = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      } else {
        const resp = await fetch(url, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        payload = await resp.json();
      }

      const outcome = store.syncFromHubPayload(payload, { sourceUrl: url });
      if (!outcome.ok) {
        showToast(outcome.error, 'warning', 4000);
        return;
      }
      bankPage = 1;
      showToast(
        outcome.unchanged
          ? `Already up to date (v${outcome.bankVersion} · ${outcome.count} items).`
          : `Synced Master Database v${outcome.bankVersion} (${outcome.count} items).`,
        'success',
        3800
      );
    } catch (err) {
      showToast(`Sync failed: ${err.message}. Use Import File for offline USB sync.`, 'warning', 4500);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Revert to Bundled Question Bank
  container.querySelector('#btn-reset-bundled')?.addEventListener('click', () => {
    if (window.confirm('Switch back to the bundled question bank? Your progress, notes, and custom questions are kept.')) {
      store.resetToBundledBank();
      bankPage = 1;
      showToast('Restored bundled question bank.', 'info');
    }
  });

  // Export Offline Database Pack for Streamlit Hub Master Upload
  container.querySelector('#btn-export-offline-hub')?.addEventListener('click', async () => {
    const pack = store.buildOfflineSyncExport();
    const dateTag = new Date().toISOString().slice(0, 10);
    const ok = await exportQuestionsToJson(pack, `AMT-Offline-DB-${dateTag}.json`);
    if (ok) {
      showToast(
        `Exported ${pack.totalQuestions} items. Upload this file in Streamlit Hub -> Upload to Master DB.`,
        'success',
        4500
      );
    }
  });

  // Open Streamlit Master Database Hub in browser
  container.querySelector('#btn-open-streamlit-hub')?.addEventListener('click', async () => {
    const inputEl = container.querySelector('#streamlit-hub-url-input');
    const url = (inputEl?.value || store.data.preferences.streamlitHubUrl || '').trim();
    if (!url) {
      showToast('Enter your Streamlit Hub URL first (e.g. http://localhost:8501).', 'warning');
      return;
    }
    store.updatePreferences({ streamlitHubUrl: url });

    if (isElectronDesktop() && window.electronAPI.openExternal) {
      const res = await window.electronAPI.openExternal(url);
      if (!res.ok) {
        showToast(`Could not open URL: ${res.error}`, 'warning', 3800);
      }
    } else {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
          showToast('Only HTTPS or localhost URLs are allowed.', 'warning');
          return;
        }
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
      } catch {
        showToast('Enter a valid HTTPS or localhost URL.', 'warning');
      }
    }
  });

  // Import Mode toggle
  container.querySelector('#chk-replace-mode')?.addEventListener('change', (e) => {
    importReplaceMode = e.target.checked;
  });

  // Unified Dataset Import handler (Excel / CSV / JSON / Hub Sync Pack)
  const handleParsedBytes = (fileName, bytes) => {
    try {
      // Auto-detect official Master Hub bank-sync.json packs for non-destructive offline sync
      if (fileName.toLowerCase().endsWith('.json')) {
        try {
          const maybeSync = JSON.parse(new TextDecoder('utf-8').decode(bytes));
          if (
            maybeSync &&
            maybeSync.schemaVersion === 1 &&
            maybeSync.bankVersion &&
            Array.isArray(maybeSync.questions) &&
            maybeSync.source !== 'offline-desktop-export'
          ) {
            const syncRes = store.syncFromHubPayload(maybeSync, { sourceUrl: `Offline file: ${fileName}` });
            if (syncRes.ok) {
              bankPage = 1;
              showToast(`Offline Master Sync applied: v${syncRes.bankVersion} (${syncRes.count} items).`, 'success', 4000);
              return;
            }
          }
        } catch {
          // Fall through to standard dataset parser
        }
      }

      const { questions, skipped, format } = parseDatasetBuffer({
        fileName,
        bytes,
        defaultSubjectId: selectedSubject,
      });

      if (questions.length === 0) {
        showToast(
          `No valid questions found in ${fileName}. Check that Question, Choice A/B, and Correct Answer (A–D) columns are filled.`,
          'warning',
          4500
        );
        return;
      }

      const { added, affectedSubjects } = store.importQuestions(questions, {
        replaceSubjects: importReplaceMode,
      });

      if (affectedSubjects.length === 1) {
        store.selectedBankSubject = affectedSubjects[0];
      }
      bankPage = 1;
      showToast(
        `Imported ${added} question${added === 1 ? '' : 's'} from ${format}${skipped > 0 ? ` (${skipped} row${skipped === 1 ? '' : 's'} skipped)` : ''}.`,
        'success',
        4000
      );
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'warning', 4500);
    }
  };

  container.querySelector('#btn-import-dataset')?.addEventListener('click', async () => {
    if (isElectronDesktop() && window.electronAPI.importDataset) {
      const res = await window.electronAPI.importDataset();
      if (!res.canceled && res.base64) {
        handleParsedBytes(res.fileName, base64ToUint8Array(res.base64));
      }
    } else {
      container.querySelector('#hidden-dataset-input')?.click();
    }
  });

  container.querySelector('#hidden-dataset-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleParsedBytes(file.name, new Uint8Array(reader.result));
    };
    reader.readAsArrayBuffer(file);
  });

  // Exports
  container.querySelector('#btn-export-sub-xlsx')?.addEventListener('click', async () => {
    const safeName = (sub?.shortName || selectedSubject).replace(/[^a-zA-Z0-9_-]+/g, '-');
    const ok = await exportQuestionsToExcel(subjectQuestions, `AMT-${safeName}-Dataset.xlsx`);
    if (ok) showToast(`Exported ${subjectQuestions.length} ${sub?.shortName} questions to Excel.`, 'success');
  });

  container.querySelector('#btn-export-all-xlsx')?.addEventListener('click', async () => {
    const ok = await exportQuestionsToExcel(all, 'AMT-Full-Question-Bank.xlsx');
    if (ok) showToast(`Exported ${all.length} total questions to Excel.`, 'success');
  });

  container.querySelector('#btn-export-all-json')?.addEventListener('click', async () => {
    const ok = await exportQuestionsToJson(all, 'AMT-Full-Question-Bank.json');
    if (ok) showToast(`Exported ${all.length} total questions to JSON.`, 'success');
  });

  // Add single question
  container.querySelector('#add-question-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const topic = container.querySelector('#bq-topic').value || 'General';
    const reference = container.querySelector('#bq-ref').value;
    const question = container.querySelector('#bq-question').value;
    const explanation = container.querySelector('#bq-explanation').value;
    const rawChoices = [0, 1, 2, 3].map((i) => container.querySelector(`#bq-choice-${i}`).value.trim());
    const choices = rawChoices.filter(Boolean);
    let correctIndex = Number(container.querySelector('input[name="bq-correct"]:checked')?.value || 0);
    if (correctIndex >= choices.length) {
      showToast('Selected correct answer letter cannot be an empty choice.', 'warning');
      return;
    }

    store.addCustomQuestion({
      subjectId: selectedSubject,
      topic,
      reference,
      question,
      choices,
      correctIndex,
      explanation,
    });
    showToast(`Question added to ${sub?.name}.`, 'success');
  });

  // Search & pagination inside bank list
  const filterInput = container.querySelector('#bank-filter-input');
  filterInput?.addEventListener('input', (e) => {
    bankSearch = e.target.value;
    bankPage = 1;
    const pos = e.target.selectionStart;
    renderBankManagerView(container);
    const nextEl = container.querySelector('#bank-filter-input');
    if (nextEl) {
      nextEl.focus();
      nextEl.setSelectionRange(pos, pos);
    }
  });

  container.querySelector('#btn-bank-prev')?.addEventListener('click', () => {
    bankPage = Math.max(1, bankPage - 1);
    renderBankManagerView(container);
  });

  container.querySelector('#btn-bank-next')?.addEventListener('click', () => {
    bankPage = Math.min(totalPages, bankPage + 1);
    renderBankManagerView(container);
  });

  // Admin Login, Lock & Edit Question
  container.querySelector('#btn-admin-login')?.addEventListener('click', () => {
    openAdminLoginModal();
  });

  container.querySelector('#btn-admin-lock')?.addEventListener('click', () => {
    store.lockAdmin();
    showToast('Admin mode locked.', 'info', 1800);
  });

  container.querySelectorAll('[data-edit-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openEditQuestionModal(btn.dataset.editQ);
    });
  });

  // Delete single / Clear subject / Restore
  container.querySelectorAll('[data-del-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delQ;
      if (window.confirm(`Remove question ${id} from ${sub?.name}?`)) {
        store.deleteQuestion(id);
        showToast(`Question ${id} removed.`, 'info');
      }
    });
  });

  container.querySelector('#btn-clear-subject')?.addEventListener('click', () => {
    if (window.confirm(`Clear all ${subjectQuestions.length} questions from ${sub?.name} so it starts blank?`)) {
      store.clearSubjectQuestions(selectedSubject);
      bankPage = 1;
      showToast(`${sub?.name} cleared to blank questionnaire.`, 'info');
    }
  });

  container.querySelector('#btn-restore-defaults')?.addEventListener('click', () => {
    store.restoreDefaultQuestions();
    showToast('Default Powerplant PDF question bank restored.', 'success');
  });
}

import { store } from '../state.js';
import { isElectronDesktop } from '../storage.js';
import { showToast } from '../components/toast.js';
import { icon } from '../components/icons.js';
import { openAdminLoginModal } from '../components/adminModal.js';
import { exportQuestionsToJson } from '../io/spreadsheet.js';
import { escapeHtml } from '../utils/escape.js';

export async function renderPreferencesView(container) {
  const prefs = store.data.preferences;
  let storePath = 'Browser LocalStorage (Web Preview Mode)';
  if (isElectronDesktop()) {
    try {
      storePath = await window.electronAPI.getStorePath();
    } catch {
      storePath = '%APPDATA%\\AMT-Reviewer\\amt-reviewer-data.json';
    }
  }

  container.innerHTML = `
    <div class="view-page prefs-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings</h1>
          <p class="page-subtitle">Study rules, admin database editing access, and offline progress backup &amp; transfer.</p>
        </div>
      </div>

      <div class="prefs-grid">
        <section class="panel-card">
          <div class="panel-head">
            <h2>Study &amp; Exam Rules</h2>
          </div>

          <div class="pref-list">
            <div class="pref-row">
              <div>
                <strong>Passing Score Threshold</strong>
                <p>Minimum score required to mark an exam or subject as Passed (CAAP/FAA standard is 70%).</p>
              </div>
              <select id="pref-passing" class="form-select pref-select">
                <option value="70" ${prefs.passingScore === 70 ? 'selected' : ''}>70% (Standard)</option>
                <option value="75" ${prefs.passingScore === 75 ? 'selected' : ''}>75%</option>
                <option value="80" ${prefs.passingScore === 80 ? 'selected' : ''}>80% (Endorsement)</option>
              </select>
            </div>

            <div class="pref-row">
              <div>
                <strong>Default Timer Allocation</strong>
                <p>Choose official exam timing (60m Core / 90m Rating) or proportional timing based on the number of items in the session.</p>
              </div>
              <select id="pref-timer" class="form-select pref-select">
                <option value="official" ${prefs.defaultTimerPreset === 'official' ? 'selected' : ''}>Official Exam Time (60m / 90m)</option>
                <option value="proportional" ${prefs.defaultTimerPreset === 'proportional' ? 'selected' : ''}>Proportional to Item Count</option>
              </select>
            </div>

            <label class="pref-toggle-row">
              <div>
                <strong>Instant Feedback in Study Mode</strong>
                <p>Reveal correct answer, explanation, and live score immediately after selecting a choice.</p>
              </div>
              <input type="checkbox" id="pref-instant" ${prefs.instantFeedbackInStudy ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Allow Hint in Practice Exam Mode</strong>
                <p>Enable the "Hint (-1 Wrong)" button during timed practice exams.</p>
              </div>
              <input type="checkbox" id="pref-hint-exam" ${prefs.allowHintInExam ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Re-queue Missed Questions in Study Mode</strong>
                <p>Automatically repeats missed questions 3–4 items later in the same session to strengthen active recall.</p>
              </div>
              <input type="checkbox" id="pref-requeue" ${prefs.requeueMissedInStudy ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Allow Per-Question Retry in Study Mode</strong>
                <p>Show the "Retry" button to clear an attempt and recalculate live score.</p>
              </div>
              <input type="checkbox" id="pref-retry-study" ${prefs.allowRetryInStudy ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Show Aviation Reference Codes</strong>
                <p>Display source/handbook citations on questions when available.</p>
              </div>
              <input type="checkbox" id="pref-refs" ${prefs.showReferences ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Shuffle Question Order</strong>
                <p>Randomize question sequence each time a session launches.</p>
              </div>
              <input type="checkbox" id="pref-shuffle-q" ${prefs.shuffleQuestions ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Shuffle Answer Choices</strong>
                <p>Randomize option order so you master concepts rather than memorizing letters.</p>
              </div>
              <input type="checkbox" id="pref-shuffle-c" ${prefs.shuffleChoices ? 'checked' : ''} />
            </label>

            <label class="pref-toggle-row">
              <div>
                <strong>Audio Feedback Tones</strong>
                <p>Play subtle audio cues for correct answers, incorrect answers, and Hint activation.</p>
              </div>
              <input type="checkbox" id="pref-sound" ${prefs.soundEffects ? 'checked' : ''} />
            </label>
          </div>
        </section>

        <section class="panel-card">
          <div class="panel-head">
            <h2>Admin Access, Backup &amp; Shortcuts</h2>
          </div>

          <!-- Admin Account & Passcode Management (Adapted from AE Reviewer) -->
          <div class="storage-info-box">
            <div class="admin-pref-row">
              <div>
                <span class="meta-k">Admin Account (Database Editor)</span>
                <p class="muted" style="margin:2px 0 0;">
                  ${store.isAdminUnlocked
                    ? 'Unlocked — question editing enabled in Question Bank.'
                    : 'Locked — sign in to edit question entries and answer keys.'}
                </p>
              </div>
              <div class="header-btn-group">
                ${store.isAdminUnlocked ? `
                  <button type="button" class="btn btn-ghost btn-xs" id="btn-pref-admin-lock">${icon('lock')} Lock Admin</button>
                ` : `
                  <button type="button" class="btn btn-navy btn-xs" id="btn-pref-admin-login">${icon('lock')} Admin Login</button>
                `}
              </div>
            </div>
          </div>

          ${store.isAdminUnlocked ? `
            <form id="change-admin-pass-form" class="admin-pass-card">
              <strong>Change Admin Passcode</strong>
              <div class="admin-pass-inputs">
                <input type="password" id="adm-cur-pass" class="form-input" placeholder="Current passcode" required />
                <input type="password" id="adm-new-pass" class="form-input" placeholder="New passcode (min 6 chars)" minlength="6" required />
                <input type="password" id="adm-cfm-pass" class="form-input" placeholder="Confirm new passcode" minlength="6" required />
              </div>
              <div>
                <button type="submit" class="btn btn-gold btn-xs">Update Passcode</button>
              </div>
            </form>
          ` : ''}

          <!-- Progress Backup & Device Transfer (Compatible with Streamlit Hub) -->
          <div class="storage-info-box">
            <span class="meta-k">Progress Backup &amp; Device Transfer</span>
            <p class="muted" style="margin:0;">Export your scores, spaced-repetition boxes, study streak, notes, and flags to merge across offline PCs or inspect in the Streamlit Hub.</p>
            <div class="io-controls" style="margin-top:6px;">
              <button type="button" class="btn btn-navy btn-xs" id="btn-export-progress">${icon('download')} Export Progress Backup</button>
              <button type="button" class="btn btn-ghost btn-xs" id="btn-import-progress">${icon('upload')} Import / Merge Backup</button>
              <input type="file" id="hidden-backup-input" accept=".json,application/json" style="display:none;" />
            </div>
          </div>

          <div class="storage-info-box">
            <span class="meta-k">Local Data Storage Location</span>
            <code class="storage-path">${escapeHtml(storePath)}</code>
            <p class="muted" style="margin:0;">Stored offline with atomic saves. No external server required.</p>
          </div>

          <div class="shortcut-reference-card">
            <h3>Keyboard Flow</h3>
            <div class="shortcut-grid">
              <div><kbd>A</kbd> <kbd>B</kbd> <kbd>C</kbd> <kbd>D</kbd> <span>Select Answer Choice</span></div>
              <div><kbd>Enter</kbd> / <kbd>→</kbd> <span>Advance to Next Question</span></div>
              <div><kbd>H</kbd> <span>Hint (Remove 1 Wrong)</span></div>
              <div><kbd>R</kbd> <span>Retry Current Question</span></div>
              <div><kbd>F</kbd> <span>Flag / Unflag Question</span></div>
              <div><kbd>Alt</kbd> + <kbd>C</kbd> <span>Open AMT Calculator</span></div>
            </div>
          </div>

          <div class="danger-zone">
            <div>
              <strong>Reset Scores &amp; Spaced Repetition Data</strong>
              <p>Clears all mastery boxes, streaks, and exam history. Your question bank and notes are preserved.</p>
            </div>
            <button type="button" class="btn btn-danger btn-sm" id="btn-reset-progress">Reset Progress</button>
          </div>
        </section>
      </div>
    </div>
  `;

  const bindSelect = (id, key, transform = (v) => v) => {
    container.querySelector(`#${id}`)?.addEventListener('change', (e) => {
      store.updatePreferences({ [key]: transform(e.target.value) });
      showToast('Setting saved.', 'success', 1600);
    });
  };

  const bindCheck = (id, key) => {
    container.querySelector(`#${id}`)?.addEventListener('change', (e) => {
      store.updatePreferences({ [key]: e.target.checked });
      showToast('Setting saved.', 'success', 1600);
    });
  };

  bindSelect('pref-passing', 'passingScore', Number);
  bindSelect('pref-timer', 'defaultTimerPreset');
  bindCheck('pref-instant', 'instantFeedbackInStudy');
  bindCheck('pref-hint-exam', 'allowHintInExam');
  bindCheck('pref-requeue', 'requeueMissedInStudy');
  bindCheck('pref-retry-study', 'allowRetryInStudy');
  bindCheck('pref-refs', 'showReferences');
  bindCheck('pref-shuffle-q', 'shuffleQuestions');
  bindCheck('pref-shuffle-c', 'shuffleChoices');
  bindCheck('pref-sound', 'soundEffects');

  // Admin Account Login, Lock & Passcode Rotation
  container.querySelector('#btn-pref-admin-login')?.addEventListener('click', () => {
    openAdminLoginModal();
  });

  container.querySelector('#btn-pref-admin-lock')?.addEventListener('click', () => {
    store.lockAdmin();
    showToast('Admin mode locked.', 'info', 1800);
  });

  container.querySelector('#change-admin-pass-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur = container.querySelector('#adm-cur-pass')?.value || '';
    const next = container.querySelector('#adm-new-pass')?.value || '';
    const cfm = container.querySelector('#adm-cfm-pass')?.value || '';
    if (next !== cfm) {
      showToast('New passcodes do not match.', 'warning');
      return;
    }
    const res = await store.changeAdminPasscode(cur, next);
    if (!res.ok) {
      showToast(res.error || 'Could not update passcode.', 'warning');
      return;
    }
    showToast('Admin passcode updated.', 'success');
  });

  // Export Progress Backup
  container.querySelector('#btn-export-progress')?.addEventListener('click', async () => {
    const backup = store.buildProgressBackup();
    const dateTag = new Date().toISOString().slice(0, 10);
    const ok = await exportQuestionsToJson(backup, `AMT-Progress-Backup-${dateTag}.json`);
    if (ok) showToast('Progress backup exported.', 'success');
  });

  // Restore / Merge Progress Backup
  const applyBackupText = (rawText) => {
    try {
      const parsed = JSON.parse(rawText);
      const res = store.restoreProgressBackup(parsed, { mode: 'merge' });
      if (res.ok) {
        showToast(`Progress merged (${res.sessions} sessions, ${res.trackedItems} tracked items).`, 'success', 3500);
      } else {
        showToast(res.error || 'Invalid backup file.', 'warning');
      }
    } catch {
      showToast('Could not parse backup JSON file.', 'warning');
    }
  };

  container.querySelector('#btn-import-progress')?.addEventListener('click', async () => {
    if (isElectronDesktop() && window.electronAPI.importJson) {
      const res = await window.electronAPI.importJson();
      if (!res.canceled && res.content) applyBackupText(res.content);
    } else {
      container.querySelector('#hidden-backup-input')?.click();
    }
  });

  container.querySelector('#hidden-backup-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => applyBackupText(String(reader.result || ''));
    reader.readAsText(file);
  });

  container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
    if (window.confirm('Are you sure you want to reset all scores, mastery stats, and exam history?')) {
      store.resetAllProgress();
      showToast('All score progress and history cleared.', 'info');
    }
  });
}

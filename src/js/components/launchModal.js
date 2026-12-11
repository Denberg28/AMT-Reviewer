import { SUBJECTS, SUBJECT_CATEGORIES, getSubjectById } from '../../data/subjects.js';
import { store } from '../state.js';
import { icon } from './icons.js';
import { showToast } from './toast.js';

export function openLaunchModal({ defaultMode = 'study', preselectedSubjectIds = [] } = {}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let selectedMode = defaultMode;
  let selectedSubjects = new Set(
    preselectedSubjectIds.length ? preselectedSubjectIds : [SUBJECTS[0].id]
  );
  let selectedFilter = 'all';
  let timerPreset = store.data.preferences.defaultTimerPreset || 'official'; // 'official' | 'proportional' | 'custom' | 'untimed'
  let customMinutes = 30;

  const computePoolCount = () => {
    let pool = store.getAllQuestions().filter((q) => selectedSubjects.has(q.subjectId));
    if (selectedFilter === 'missed') {
      pool = pool.filter((q) => store.data.questionStats[q.id]?.missed);
    } else if (selectedFilter === 'flagged') {
      pool = pool.filter((q) => store.isFlagged(q.id));
    } else if (selectedFilter === 'unseen') {
      pool = pool.filter((q) => !store.data.questionStats[q.id]?.attempts);
    }
    return pool.length;
  };

  const computeRecommendedTime = () => {
    let officialMin = 0;
    let officialItems = 0;
    selectedSubjects.forEach((sid) => {
      const s = getSubjectById(sid);
      if (s) {
        officialMin += s.officialTimeMinutes;
        officialItems += s.officialItemCount;
      }
    });
    const poolCount = computePoolCount();
    const proportionalMin = officialItems > 0 && poolCount > 0
      ? Math.max(2, Math.round((officialMin / officialItems) * poolCount))
      : Math.max(5, poolCount * 2);

    return { officialMin, officialItems, proportionalMin, poolCount };
  };

  const closeModal = () => {
    modalRoot.classList.remove('open');
    modalRoot.setAttribute('aria-hidden', 'true');
    modalRoot.innerHTML = '';
  };

  const render = () => {
    const { officialMin, officialItems, proportionalMin, poolCount } = computeRecommendedTime();

    let resolvedMinutes = officialMin;
    if (timerPreset === 'proportional') resolvedMinutes = proportionalMin;
    else if (timerPreset === 'custom') resolvedMinutes = Math.max(1, Number(customMinutes) || 10);
    else if (timerPreset === 'untimed') resolvedMinutes = 0;

    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.classList.add('open');
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-dialog modal-launch" role="dialog" aria-modal="true" aria-label="Configure AMT Session">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">Configure ${selectedMode === 'exam' ? 'Practice Exam' : 'Study Session'}</h2>
            <p class="modal-subtitle">Select subjects, question filter, and timer allocation</p>
          </div>
          <button class="icon-btn" data-close-modal aria-label="Close">${icon('x')}</button>
        </div>

        <div class="modal-body launch-body">
          <!-- Mode Selector -->
          <div class="form-group">
            <label class="form-label">Session Mode</label>
            <div class="mode-toggle-grid">
              <button type="button" class="mode-card ${selectedMode === 'study' ? 'active' : ''}" data-mode="study">
                <div class="mode-card-head">${icon('book')} <strong>Study Mode</strong></div>
                <span>Instant answers &amp; explanations, Hint (remove 1 wrong), Per-Question Retry, Live Score.</span>
              </button>
              <button type="button" class="mode-card ${selectedMode === 'exam' ? 'active' : ''}" data-mode="exam">
                <div class="mode-card-head">${icon('exam')} <strong>Practice Exam</strong></div>
                <span>Timed test-center simulation. Score &amp; explanations revealed after grading.</span>
              </button>
            </div>
          </div>

          <!-- Subject Selection -->
          <div class="form-group">
            <div class="label-row">
              <label class="form-label">Subjects (${selectedSubjects.size} selected)</label>
              <div class="quick-select-links">
                <button type="button" class="link-btn" data-select-group="core">Core Only</button>
                <button type="button" class="link-btn" data-select-group="rating">Rating Only</button>
                <button type="button" class="link-btn" data-select-group="all">Select All (7)</button>
              </div>
            </div>
            <div class="subject-check-groups">
              ${SUBJECT_CATEGORIES.map((cat) => {
                const subs = SUBJECTS.filter((s) => s.category === cat.id);
                return `
                  <div class="sub-check-group">
                    <div class="sub-check-group-title">
                      <span>${cat.name}</span>
                      <span class="muted">${cat.typicalItemsLabel} &bull; ${cat.typicalTimeLabel}</span>
                    </div>
                    <div class="sub-check-list">
                      ${subs.map((s) => {
                        const checked = selectedSubjects.has(s.id);
                        const qCount = store.getQuestionsBySubject(s.id).length;
                        return `
                          <label class="sub-check-item ${checked ? 'checked' : ''}">
                            <input type="checkbox" value="${s.id}" ${checked ? 'checked' : ''} data-subject-checkbox />
                            <span class="sub-check-name">${s.name}</span>
                            <span class="sub-check-meta">${qCount} loaded &bull; ${s.officialTimeMinutes}m exam</span>
                          </label>
                        `;
                      }).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Filter & Timer Row -->
          <div class="launch-two-col">
            <div class="form-group">
              <label class="form-label" for="launch-filter">Question Filter</label>
              <select id="launch-filter" class="form-select">
                <option value="all" ${selectedFilter === 'all' ? 'selected' : ''}>All Questions in Selected Subjects</option>
                <option value="missed" ${selectedFilter === 'missed' ? 'selected' : ''}>Missed Questions Only</option>
                <option value="flagged" ${selectedFilter === 'flagged' ? 'selected' : ''}>Flagged / Bookmarked Only</option>
                <option value="unseen" ${selectedFilter === 'unseen' ? 'selected' : ''}>Unseen Questions Only</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="launch-timer-preset">Time Allocation</label>
              <select id="launch-timer-preset" class="form-select">
                <option value="official" ${timerPreset === 'official' ? 'selected' : ''}>Official Exam Allocation (${officialMin} min)</option>
                <option value="proportional" ${timerPreset === 'proportional' ? 'selected' : ''}>Proportional to Loaded Sample (${proportionalMin} min)</option>
                <option value="custom" ${timerPreset === 'custom' ? 'selected' : ''}>Custom Duration</option>
                ${selectedMode === 'study' ? `<option value="untimed" ${timerPreset === 'untimed' ? 'selected' : ''}>Untimed (Elapsed Clock Only)</option>` : ''}
              </select>
              ${timerPreset === 'custom' ? `
                <div class="custom-time-row">
                  <input type="number" id="launch-custom-min" class="form-input" min="1" max="480" value="${customMinutes}" />
                  <span>minutes</span>
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Summary Strip -->
          <div class="launch-summary">
            <div>
              <span class="summary-k">Questions Ready</span>
              <strong class="summary-v">${poolCount} ${poolCount === 1 ? 'item' : 'items'}</strong>
              <span class="summary-sub">Official spec: ${officialItems} items</span>
            </div>
            <div>
              <span class="summary-k">Timer</span>
              <strong class="summary-v">${resolvedMinutes > 0 ? `${resolvedMinutes} min` : 'Untimed'}</strong>
              <span class="summary-sub">${selectedMode === 'exam' ? 'Auto-submits at 00:00' : 'Pauseable countdown'}</span>
            </div>
            <div>
              <span class="summary-k">Passing Target</span>
              <strong class="summary-v">${store.data.preferences.passingScore}%</strong>
              <span class="summary-sub">Hint &amp; Retry Ready</span>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="button" class="btn btn-gold" id="btn-launch-start" ${poolCount === 0 ? 'disabled' : ''}>
            ${icon('play')} Start ${selectedMode === 'exam' ? 'Practice Exam' : 'Study Session'}
          </button>
        </div>
      </div>
    `;

    modalRoot.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', closeModal);
    });

    modalRoot.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMode = btn.dataset.mode;
        if (selectedMode === 'exam' && timerPreset === 'untimed') {
          timerPreset = 'official';
        }
        render();
      });
    });

    modalRoot.querySelectorAll('[data-select-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const grp = btn.dataset.selectGroup;
        if (grp === 'all') {
          selectedSubjects = new Set(SUBJECTS.map((s) => s.id));
        } else {
          selectedSubjects = new Set(SUBJECTS.filter((s) => s.category === grp).map((s) => s.id));
        }
        render();
      });
    });

    modalRoot.querySelectorAll('[data-subject-checkbox]').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) selectedSubjects.add(cb.value);
        else selectedSubjects.delete(cb.value);
        render();
      });
    });

    const filterSel = modalRoot.querySelector('#launch-filter');
    filterSel?.addEventListener('change', () => {
      selectedFilter = filterSel.value;
      render();
    });

    const timerSel = modalRoot.querySelector('#launch-timer-preset');
    timerSel?.addEventListener('change', () => {
      timerPreset = timerSel.value;
      render();
    });

    const customInput = modalRoot.querySelector('#launch-custom-min');
    customInput?.addEventListener('input', () => {
      customMinutes = Math.max(1, Number(customInput.value) || 1);
    });

    const startBtn = modalRoot.querySelector('#btn-launch-start');
    startBtn?.addEventListener('click', () => {
      if (selectedSubjects.size === 0) {
        showToast('Select at least one subject.', 'warning');
        return;
      }
      const timeToUse = timerPreset === 'custom'
        ? Math.max(1, Number(customMinutes) || 10)
        : resolvedMinutes;

      const res = store.startSession({
        mode: selectedMode,
        subjectIds: Array.from(selectedSubjects),
        filter: selectedFilter,
        timeMinutes: timeToUse,
      });

      if (!res.ok) {
        showToast(res.error || 'Could not start session.', 'warning');
        return;
      }
      closeModal();
    });
  };

  render();
}

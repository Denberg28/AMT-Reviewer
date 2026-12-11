import { SUBJECTS, SUBJECT_CATEGORIES } from '../../data/subjects.js';
import { store, calcPercentNumber, formatPercent } from '../state.js';
import { icon } from '../components/icons.js';
import { openLaunchModal } from '../components/launchModal.js';
import { showToast } from '../components/toast.js';
import { formatSeconds } from '../timer.js';
import { escapeHtml } from '../utils/escape.js';

export function renderHomeView(container) {
  const overall = store.getOverallStats();
  const { memory, streak, todayCount } = overall;
  const passingScore = store.data.preferences.passingScore || 70;
  const populatedSubjectIds = SUBJECTS
    .filter((s) => store.getQuestionsBySubject(s.id).length > 0)
    .map((s) => s.id);
  const saved = !store.activeSession ? store.data.savedSession : null;
  let savedScorePct = 0;
  if (saved) {
    const baseTotal = saved.baseTotal || saved.items?.length || 0;
    const outcomes = Object.values(saved.questionOutcomes || {});
    const correctCnt = outcomes.length > 0
      ? outcomes.filter((o) => o && o.latestCorrect).length
      : Object.values(saved.answers || {}).filter((a) => a && a.isCorrect).length;
    savedScorePct = calcPercentNumber(correctCnt, baseTotal);
  }

  container.innerHTML = `
    <div class="view-page home-page">
      <!-- Minimalist Study Hub Header -->
      <section class="hub-header">
        <div class="hub-header-main">
          <div>
            <h1 class="page-title">Study Hub</h1>
            <p class="page-subtitle">
              ${overall.totalBank} questions loaded across ${overall.populatedSubjects} of ${SUBJECTS.length} subjects
            </p>
          </div>
          <div class="hub-actions">
            <button class="btn btn-gold" id="hero-smart-recall" ${overall.totalBank === 0 ? 'disabled' : ''}>
              ${icon('play')} Smart Recall${memory.due > 0 ? ` (${memory.due} due)` : ' (20)'}
            </button>
            <button class="btn btn-navy" id="hero-start-exam" ${populatedSubjectIds.length === 0 ? 'disabled' : ''}>
              ${icon('exam')} Practice Exam
            </button>
            <button class="btn btn-ghost" id="hero-open-bank">
              ${icon('upload')} Upload Excel
            </button>
          </div>
        </div>

        <!-- Quiet Memory Retention Telemetry Strip -->
        <div class="retention-strip">
          <div class="ret-stat">
            <span class="ret-label">Due for Review</span>
            <strong class="ret-val ${memory.due > 0 ? 'val-gold' : ''}">${memory.due}</strong>
          </div>
          <div class="ret-divider"></div>
          <div class="ret-stat">
            <span class="ret-label">Weak / Missed</span>
            <strong class="ret-val ${memory.weak > 0 ? 'val-fail' : ''}">${memory.weak}</strong>
          </div>
          <div class="ret-divider"></div>
          <div class="ret-stat">
            <span class="ret-label">Mastered</span>
            <strong class="ret-val val-pass">${memory.mastered} <span class="ret-of">/ ${overall.totalBank}</span></strong>
          </div>
          <div class="ret-divider"></div>
          <div class="ret-stat">
            <span class="ret-label">Reviewed Today</span>
            <strong class="ret-val">${todayCount}</strong>
          </div>
          <div class="ret-divider"></div>
          <div class="ret-stat">
            <span class="ret-label">Study Streak</span>
            <strong class="ret-val">${streak} ${streak === 1 ? 'day' : 'days'}</strong>
          </div>
        </div>
      </section>

      <!-- Save & Resume Unfinished Session Banner -->
      ${saved ? `
        <section class="resume-banner" aria-label="Unfinished Session">
          <div class="resume-info">
            <span class="mode-badge ${saved.isSmartReview ? 'badge-recall' : saved.mode === 'exam' ? 'badge-exam' : 'badge-study'}">
              ${saved.isSmartReview ? 'SAVED RECALL' : saved.mode === 'exam' ? 'SAVED EXAM' : 'SAVED STUDY'}
            </span>
            <div>
              <strong>${escapeHtml(saved.title)}</strong>
              <span class="muted">
                &middot; Current score: <strong>${formatPercent(savedScorePct)}</strong>
                ${saved.timeLimitSeconds > 0 ? `&middot; ${formatSeconds(saved.timerSnapshot?.remainingSeconds || 0)} left` : ''}
              </span>
            </div>
          </div>
          <div class="resume-actions">
            <button class="btn btn-gold btn-sm" id="btn-resume-saved">${icon('play')} Resume Session</button>
            <button class="btn btn-ghost btn-sm" id="btn-discard-saved">Discard</button>
          </div>
        </section>
      ` : ''}

      <!-- Subject Categories (Core & Rating) -->
      ${SUBJECT_CATEGORIES.map((category) => {
        const subjects = SUBJECTS.filter((s) => s.category === category.id);
        return `
          <section class="category-section" aria-labelledby="cat-${category.id}">
            <div class="section-header">
              <h2 class="section-title" id="cat-${category.id}">${escapeHtml(category.name)}</h2>
              <span class="section-spec">${escapeHtml(category.typicalItemsLabel)} &middot; ${escapeHtml(category.typicalTimeLabel)}</span>
            </div>

            <div class="subject-grid ${category.id === 'rating' ? 'subject-grid-rating' : ''}">
              ${subjects.map((sub) => {
                const perf = store.getSubjectPerformance(sub.id);
                const mem = perf.memory;
                const isBlank = perf.totalAvailable === 0;

                const masteredPct = mem.total > 0 ? (mem.mastered / mem.total) * 100 : 0;
                const learningPct = mem.total > 0 ? (mem.learning / mem.total) * 100 : 0;
                const weakPct = mem.total > 0 ? (mem.weak / mem.total) * 100 : 0;

                let pillHtml = '<span class="pill-quiet">Blank</span>';
                if (!isBlank) {
                  if (mem.due > 0) {
                    pillHtml = `<span class="pill-gold">${mem.due} due</span>`;
                  } else if (perf.latestScore !== null) {
                    pillHtml = `<span class="${perf.latestScore >= passingScore ? 'pill-pass' : 'pill-fail'}">${formatPercent(perf.latestScore)}</span>`;
                  } else {
                    pillHtml = `<span class="pill-navy">${perf.totalAvailable} items</span>`;
                  }
                }

                return `
                  <article class="subject-card ${isBlank ? 'subject-card-blank' : ''}" data-subject-id="${sub.id}">
                    <div class="subject-card-top">
                      <h3 class="subject-name">${escapeHtml(sub.name)}</h3>
                      ${pillHtml}
                    </div>

                    <div class="subject-inline-spec">
                      ${isBlank
                        ? `<span>0 loaded &middot; ${sub.officialItemCount}-item exam &middot; ${escapeHtml(sub.timeAllocationLabel)}</span>`
                        : `<span>${perf.totalAvailable} loaded &middot; ${sub.officialItemCount}-item exam &middot; ${escapeHtml(sub.timeAllocationLabel)}</span>`}
                    </div>

                    ${!isBlank ? `
                      <div class="memory-bar-wrap" title="Mastered: ${mem.mastered} | Learning: ${mem.learning} | Weak: ${mem.weak} | New: ${mem.unseen}">
                        <div class="memory-bar-track">
                          <div class="mem-seg seg-mastered" style="width:${masteredPct}%"></div>
                          <div class="mem-seg seg-learning" style="width:${learningPct}%"></div>
                          <div class="mem-seg seg-weak" style="width:${weakPct}%"></div>
                        </div>
                        <div class="memory-bar-meta">
                          <span>${mem.mastered} mastered &middot; ${mem.learning} learning</span>
                          <span>${perf.accuracy !== null ? `${perf.accuracy}% acc` : 'Unstarted'}</span>
                        </div>
                      </div>
                    ` : ''}

                    <div class="subject-card-actions">
                      ${isBlank ? `
                        <button class="btn btn-ghost btn-sm" data-action="upload" data-subject="${sub.id}" style="flex:1;">
                          ${icon('upload')} Upload Excel / Add Questions
                        </button>
                      ` : `
                        <button class="btn btn-navy btn-sm" data-action="smart" data-subject="${sub.id}">
                          ${icon('book')} Smart Study
                        </button>
                        <button class="btn btn-gold-soft btn-sm" data-action="exam" data-subject="${sub.id}">
                          ${icon('clock')} Exam (${Math.min(sub.officialItemCount, perf.totalAvailable)})
                        </button>
                        <button class="btn btn-ghost btn-sm" data-action="configure" data-subject="${sub.id}" title="Filter by topic, count, or timer">
                          Topics
                        </button>
                      `}
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          </section>
        `;
      }).join('')}
    </div>
  `;

  container.querySelector('#btn-resume-saved')?.addEventListener('click', () => {
    const res = store.resumeSavedSession();
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelector('#btn-discard-saved')?.addEventListener('click', () => {
    if (window.confirm('Discard the saved unfinished session?')) {
      store.discardSavedSession();
      showToast('Saved session discarded.', 'info');
    }
  });

  container.querySelector('#hero-smart-recall')?.addEventListener('click', () => {
    const res = store.startSmartReviewSession({ targetCount: 20 });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelector('#hero-start-exam')?.addEventListener('click', () => {
    openLaunchModal({ defaultMode: 'exam', preselectedSubjectIds: populatedSubjectIds });
  });

  container.querySelector('#hero-open-bank')?.addEventListener('click', () => {
    store.setView('bank');
  });

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      const subjectId = btn.dataset.subject;
      const sub = SUBJECTS.find((s) => s.id === subjectId);
      if (!sub) return;

      if (action === 'upload') {
        store.openBankForSubject(subjectId);
        return;
      }

      if (action === 'configure') {
        openLaunchModal({ defaultMode: 'study', preselectedSubjectIds: [subjectId] });
        return;
      }

      if (action === 'smart') {
        const res = store.startSmartReviewSession({ subjectId, targetCount: 25 });
        if (!res.ok) showToast(res.error, 'warning');
        return;
      }

      const loadedCount = store.getQuestionsBySubject(subjectId).length;
      if (loadedCount === 0) {
        showToast(`${sub.name} has no questions yet.`, 'warning');
        return;
      }

      const preset = store.data.preferences.defaultTimerPreset || 'official';
      const minutes =
        preset === 'proportional' && loadedCount < sub.officialItemCount
          ? Math.max(5, Math.round((sub.officialTimeMinutes / sub.officialItemCount) * loadedCount))
          : sub.officialTimeMinutes;

      const res = store.startSession({
        mode: 'exam',
        subjectIds: [subjectId],
        filter: 'all',
        selectionMode: 'adaptive',
        questionLimit: sub.officialItemCount,
        timeMinutes: minutes,
        title: sub.name,
      });
      if (!res.ok) showToast(res.error, 'warning');
    });
  });
}

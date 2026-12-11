import { SUBJECTS, SUBJECT_CATEGORIES } from '../../data/subjects.js';
import { store } from '../state.js';
import { icon } from '../components/icons.js';
import { openLaunchModal } from '../components/launchModal.js';
import { showToast } from '../components/toast.js';

export function renderHomeView(container) {
  const overall = store.getOverallStats();
  const passingScore = store.data.preferences.passingScore || 70;

  container.innerHTML = `
    <div class="view-page home-page">
      <!-- Top Hero Header -->
      <section class="hero-banner">
        <div class="hero-left">
          <div class="hero-eyebrow">${icon('shield')} CAAP / AMT LICENSURE EXAM PREPARATION</div>
          <h1 class="hero-title">Aircraft Maintenance Technician Reviewer</h1>
          <p class="hero-desc">
            Patterned after AE Prepware for Windows desktop study. Train across all 5 Core Subjects and 2 Rating Subjects
            with live scoring, countdown exams, Hint elimination, and instant Retry.
          </p>
          <div class="hero-actions">
            <button class="btn btn-gold" id="hero-start-exam">
              ${icon('exam')} Launch Practice Exam
            </button>
            <button class="btn btn-outline-light" id="hero-start-study">
              ${icon('book')} Custom Study Session
            </button>
            ${overall.totalMissed > 0 ? `
              <button class="btn btn-outline-light" id="hero-retry-missed">
                ${icon('retry')} Retry Missed (${overall.totalMissed})
              </button>
            ` : ''}
          </div>
        </div>
        <div class="hero-stats">
          <div class="hero-stat-card">
            <span class="hero-stat-label">Sample Bank Loaded</span>
            <strong class="hero-stat-val">${overall.totalBank}</strong>
            <span class="hero-stat-sub">7 subjects &times; 5 test items</span>
          </div>
          <div class="hero-stat-card">
            <span class="hero-stat-label">Overall Accuracy</span>
            <strong class="hero-stat-val">${overall.overallAccuracy !== null ? `${overall.overallAccuracy}%` : '--'}</strong>
            <span class="hero-stat-sub">Pass target: ${passingScore}%</span>
          </div>
          <div class="hero-stat-card">
            <span class="hero-stat-label">Completed Sessions</span>
            <strong class="hero-stat-val">${overall.totalSessions}</strong>
            <span class="hero-stat-sub">${overall.passedExams} passed &bull; ${overall.totalFlagged} flagged</span>
          </div>
        </div>
      </section>

      <!-- Subject Categories (Core & Rating) -->
      ${SUBJECT_CATEGORIES.map((category) => {
        const subjects = SUBJECTS.filter((s) => s.category === category.id);
        return `
          <section class="category-section" aria-labelledby="cat-${category.id}">
            <div class="section-header">
              <div>
                <h2 class="section-title" id="cat-${category.id}">${category.name}</h2>
                <p class="section-subtitle">${category.subtitle}</p>
              </div>
              <div class="spec-pills">
                <span class="spec-pill spec-navy">${icon('exam')} Typical: ${category.typicalItemsLabel}</span>
                <span class="spec-pill spec-gold">${icon('clock')} Allocation: ${category.typicalTimeLabel}</span>
              </div>
            </div>

            <div class="subject-grid ${category.id === 'rating' ? 'subject-grid-rating' : ''}">
              ${subjects.map((sub) => {
                const perf = store.getSubjectPerformance(sub.id);
                const statusClass = perf.latestScore === null
                  ? 'status-idle'
                  : perf.latestScore >= passingScore
                    ? 'status-pass'
                    : 'status-fail';
                const statusLabel = perf.latestScore === null
                  ? 'Not Started'
                  : perf.latestScore >= passingScore
                    ? `Latest: ${perf.latestScore}% (Pass)`
                    : `Latest: ${perf.latestScore}% (Review)`;

                return `
                  <article class="subject-card" data-subject-id="${sub.id}">
                    <div class="subject-card-top">
                      <span class="subject-code">${sub.code}</span>
                      <span class="subject-status ${statusClass}">${statusLabel}</span>
                    </div>

                    <h3 class="subject-name">${sub.name}</h3>
                    <p class="subject-desc">${sub.description}</p>

                    <div class="subject-meta-row">
                      <div class="meta-chip" title="Official exam item count">
                        <span class="meta-k">Official Exam</span>
                        <strong>${sub.officialItemCount} items</strong>
                      </div>
                      <div class="meta-chip" title="Official time allocation">
                        <span class="meta-k">Time Allocation</span>
                        <strong>${sub.timeAllocationLabel}</strong>
                      </div>
                      <div class="meta-chip" title="Currently loaded sample questions">
                        <span class="meta-k">Test Bank</span>
                        <strong>${perf.totalAvailable} sample</strong>
                      </div>
                    </div>

                    <div class="subject-progress-wrap">
                      <div class="progress-label-row">
                        <span>Accuracy: <strong>${perf.accuracy !== null ? `${perf.accuracy}%` : '--'}</strong></span>
                        <span>Best: <strong>${perf.bestScore !== null ? `${perf.bestScore}%` : '--'}</strong> &bull; ${perf.attempted}/${perf.totalAvailable} seen</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-bar ${perf.accuracy >= passingScore ? 'bar-pass' : perf.accuracy !== null ? 'bar-gold' : ''}" style="width: ${perf.accuracy ?? 0}%"></div>
                      </div>
                    </div>

                    <div class="subject-card-actions">
                      <button class="btn btn-navy btn-sm" data-action="study" data-subject="${sub.id}">
                        ${icon('book')} Study Mode
                      </button>
                      <button class="btn btn-gold-soft btn-sm" data-action="exam" data-subject="${sub.id}">
                        ${icon('clock')} Practice Exam
                      </button>
                      <button class="btn btn-ghost btn-sm" data-action="configure" data-subject="${sub.id}" title="Configure timer and filters">
                        Options
                      </button>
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

  container.querySelector('#hero-start-exam')?.addEventListener('click', () => {
    openLaunchModal({ defaultMode: 'exam', preselectedSubjectIds: SUBJECTS.map((s) => s.id) });
  });

  container.querySelector('#hero-start-study')?.addEventListener('click', () => {
    openLaunchModal({ defaultMode: 'study', preselectedSubjectIds: [SUBJECTS[0].id] });
  });

  container.querySelector('#hero-retry-missed')?.addEventListener('click', () => {
    const res = store.startSession({
      mode: 'study',
      subjectIds: SUBJECTS.map((s) => s.id),
      filter: 'missed',
      title: 'Missed Questions Retry Drill',
    });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      const subjectId = btn.dataset.subject;
      const sub = SUBJECTS.find((s) => s.id === subjectId);
      if (!sub) return;

      if (action === 'configure') {
        openLaunchModal({ defaultMode: 'study', preselectedSubjectIds: [subjectId] });
        return;
      }

      const preset = store.data.preferences.defaultTimerPreset || 'official';
      const loadedCount = store.getQuestionsBySubject(subjectId).length;
      const minutes = preset === 'proportional'
        ? Math.max(5, Math.round((sub.officialTimeMinutes / sub.officialItemCount) * loadedCount))
        : sub.officialTimeMinutes;

      const res = store.startSession({
        mode: action === 'exam' ? 'exam' : 'study',
        subjectIds: [subjectId],
        filter: 'all',
        timeMinutes: minutes,
        title: sub.name,
      });
      if (!res.ok) showToast(res.error, 'warning');
    });
  });
}

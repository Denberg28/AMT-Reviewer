import { SUBJECTS } from '../../data/subjects.js';
import { store } from '../state.js';
import { formatDurationHuman } from '../timer.js';
import { icon } from '../components/icons.js';
import { showToast } from '../components/toast.js';

export function renderHistoryView(container) {
  const overall = store.getOverallStats();
  const history = store.data.history || [];
  const passingScore = store.data.preferences.passingScore || 70;
  const passRate = history.length > 0
    ? Math.round((overall.passedExams / history.length) * 100)
    : null;

  container.innerHTML = `
    <div class="view-page history-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Scores &amp; Performance History</h1>
          <p class="page-subtitle">Track mastery across Core &amp; Rating subjects and retry missed areas.</p>
        </div>
        ${overall.totalMissed > 0 ? `
          <button class="btn btn-gold" id="btn-hist-retry-missed">
            ${icon('retry')} Drill All Missed (${overall.totalMissed})
          </button>
        ` : ''}
      </div>

      <section class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Overall Accuracy</span>
          <strong class="kpi-value">${overall.overallAccuracy !== null ? `${overall.overallAccuracy}%` : '--'}</strong>
          <span class="kpi-sub">${overall.totalAttempted} of ${overall.totalBank} items attempted</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Sessions Completed</span>
          <strong class="kpi-value">${history.length}</strong>
          <span class="kpi-sub">${overall.passedExams} passed (${passRate !== null ? `${passRate}%` : '--'})</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Missed Questions</span>
          <strong class="kpi-value">${overall.totalMissed}</strong>
          <span class="kpi-sub">Queued for focused retry</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Flagged for Review</span>
          <strong class="kpi-value">${overall.totalFlagged}</strong>
          <span class="kpi-sub">Bookmarked across all subjects</span>
        </div>
      </section>

      <!-- Per-Subject Mastery Table -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Subject Readiness &amp; Mastery</h2>
          <span class="muted">Target: &ge;${passingScore}% Pass &bull; &ge;85% Exam Ready</span>
        </div>

        <div class="mastery-grid">
          ${SUBJECTS.map((sub) => {
            const p = store.getSubjectPerformance(sub.id);
            const acc = p.accuracy ?? 0;
            const badge = p.accuracy === null
              ? '<span class="badge-neutral">Not Started</span>'
              : p.accuracy >= 85
                ? '<span class="badge-pass">Exam Ready</span>'
                : p.accuracy >= passingScore
                  ? '<span class="badge-gold">Passing</span>'
                  : '<span class="badge-fail">Needs Work</span>';

            return `
              <div class="mastery-row">
                <div class="mastery-info">
                  <div class="mastery-title-line">
                    <span class="subject-code">${sub.code}</span>
                    <strong>${sub.name}</strong>
                    ${badge}
                  </div>
                  <div class="mastery-sub-line">
                    Official: ${sub.officialItemCount} items (${sub.timeAllocationLabel}) &bull;
                    Latest: <strong>${p.latestScore !== null ? `${p.latestScore}%` : '--'}</strong> &bull;
                    Best: <strong>${p.bestScore !== null ? `${p.bestScore}%` : '--'}</strong> &bull;
                    Missed: <strong>${p.missedCount}</strong>
                  </div>
                </div>

                <div class="mastery-bar-col">
                  <div class="progress-track">
                    <div class="progress-bar ${acc >= passingScore ? 'bar-pass' : p.accuracy !== null ? 'bar-fail' : ''}" style="width: ${acc}%"></div>
                  </div>
                  <span class="mastery-pct">${p.accuracy !== null ? `${acc}%` : '--'}</span>
                </div>

                <div class="mastery-actions">
                  <button class="btn btn-navy btn-xs" data-retest-sub="${sub.id}">
                    ${icon('retry')} Practice
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Past Attempts Log -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Session History Log</h2>
          <span class="muted">Most recent first</span>
        </div>

        ${history.length === 0 ? `
          <div class="empty-state">
            No completed sessions yet. Launch a Study Session or Practice Exam to record your score history.
          </div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Session / Subject</th>
                  <th>Mode</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Time Used</th>
                  <th>Hints / Retries</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${history.map((h) => `
                  <tr>
                    <td>${new Date(h.completedAt).toLocaleString()}</td>
                    <td><strong>${h.title}</strong></td>
                    <td><span class="mode-tag-sm ${h.mode === 'exam' ? 'tag-exam' : 'tag-study'}">${h.mode === 'exam' ? 'Exam' : 'Study'}</span></td>
                    <td><strong>${h.percentage}%</strong> <span class="muted">(${h.correct}/${h.total})</span></td>
                    <td><span class="${h.passed ? 'badge-pass' : 'badge-fail'}">${h.passed ? 'PASS' : 'REVIEW'}</span></td>
                    <td class="mono">${formatDurationHuman(h.timeUsedSeconds)}</td>
                    <td class="mono">${h.hintsUsed} / ${h.retriesUsed}</td>
                    <td>
                      <button class="btn btn-ghost btn-xs" data-view-report="${h.id}">View Report</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    </div>
  `;

  container.querySelector('#btn-hist-retry-missed')?.addEventListener('click', () => {
    const res = store.startSession({
      mode: 'study',
      subjectIds: SUBJECTS.map((s) => s.id),
      filter: 'missed',
      title: 'All Missed Questions Retry Drill',
    });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelectorAll('[data-retest-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.retestSub;
      const sub = SUBJECTS.find((s) => s.id === sid);
      if (!sub) return;
      store.startSession({
        mode: 'study',
        subjectIds: [sid],
        timeMinutes: sub.officialTimeMinutes,
        title: sub.name,
      });
    });
  });

  container.querySelectorAll('[data-view-report]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.viewHistoryResult(btn.dataset.viewReport);
    });
  });
}

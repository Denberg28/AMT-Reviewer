import { SUBJECTS } from '../../data/subjects.js';
import { store, formatPercent } from '../state.js';
import { formatDurationHuman } from '../timer.js';
import { icon } from '../components/icons.js';
import { showToast } from '../components/toast.js';
import { escapeHtml } from '../utils/escape.js';

let selectedTopicSubject = 'powerplant';

export function renderHistoryView(container) {
  const overall = store.getOverallStats();
  const { memory, streak, todayCount, activeDays } = overall;
  const history = store.data.history || [];
  const passingScore = store.data.preferences.passingScore || 70;
  const populatedSubs = SUBJECTS.filter((s) => store.getQuestionsBySubject(s.id).length > 0);
  if (populatedSubs.length > 0 && !populatedSubs.some((s) => s.id === selectedTopicSubject)) {
    selectedTopicSubject = populatedSubs[0].id;
  }
  const topicStats = store.getTopicRetentionStats(selectedTopicSubject);

  const readinessState =
    overall.overallAccuracy === null
      ? 'Unestablished'
      : overall.overallAccuracy >= 85 && overall.totalAttempted >= 30
        ? 'On Track'
        : overall.overallAccuracy >= passingScore
          ? 'Building'
          : 'Needs Focus';

  container.innerHTML = `
    <div class="view-page history-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Progress &amp; Readiness</h1>
          <p class="page-subtitle">Commitment, competence, and readiness across your AMT subjects.</p>
        </div>
        <div class="header-btn-group">
          ${memory.due > 0 ? `
            <button class="btn btn-gold btn-sm" id="btn-hist-smart-due">
              ${icon('play')} Review Due (${memory.due})
            </button>
          ` : ''}
          ${overall.totalMissed > 0 ? `
            <button class="btn btn-navy btn-sm" id="btn-hist-retry-missed">
              ${icon('retry')} Drill Missed (${overall.totalMissed})
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Commitment · Competence · Readiness Pillars (Adapted from AE Reviewer) -->
      <section class="pillars-grid">
        <div class="kpi-card pillar-kpi">
          <span class="kpi-label">Commitment</span>
          <strong class="kpi-value">${streak} ${streak === 1 ? 'day' : 'days'} streak</strong>
          <span class="kpi-sub">${activeDays} active ${activeDays === 1 ? 'day' : 'days'} &middot; ${todayCount} reviewed today &middot; ${history.length} sessions</span>
        </div>
        <div class="kpi-card pillar-kpi">
          <span class="kpi-label">Competence</span>
          <strong class="kpi-value">${overall.overallAccuracy !== null ? `${overall.overallAccuracy}%` : '--'}</strong>
          <span class="kpi-sub">${memory.mastered} mastered &middot; ${memory.learning} learning &middot; ${memory.weak} weak</span>
        </div>
        <div class="kpi-card pillar-kpi">
          <span class="kpi-label">Readiness</span>
          <strong class="kpi-value ${readinessState === 'On Track' ? 'text-pass' : ''}">${readinessState}</strong>
          <span class="kpi-sub">${overall.populatedSubjects}/${SUBJECTS.length} subjects loaded &middot; Pass target ${passingScore}%</span>
        </div>
      </section>

      <!-- Topic-Level Retention Breakdown -->
      ${populatedSubs.length > 0 ? `
        <section class="panel-card">
          <div class="panel-head">
            <div>
              <h2>Topic Retention Breakdown</h2>
              <span class="muted">Sorted by weakest &amp; due items first for targeted recall</span>
            </div>
            ${populatedSubs.length > 1 ? `
              <select id="topic-sub-select" class="form-select pref-select">
                ${populatedSubs.map((s) => `
                  <option value="${s.id}" ${s.id === selectedTopicSubject ? 'selected' : ''}>${escapeHtml(s.name)}</option>
                `).join('')}
              </select>
            ` : `<span class="pill-navy">${escapeHtml(populatedSubs[0].name)}</span>`}
          </div>

          <div class="topic-retention-grid">
            ${topicStats.map((tp) => {
              const mPct = tp.total > 0 ? (tp.mastered / tp.total) * 100 : 0;
              const lPct = tp.total > 0 ? (tp.learning / tp.total) * 100 : 0;
              const wPct = tp.total > 0 ? (tp.weak / tp.total) * 100 : 0;
              return `
                <div class="topic-ret-card">
                  <div class="topic-ret-top">
                    <strong class="topic-ret-name">${escapeHtml(tp.topic)}</strong>
                    <span class="mono muted">${tp.total}</span>
                  </div>
                  <div class="memory-bar-track">
                    <div class="mem-seg seg-mastered" style="width:${mPct}%"></div>
                    <div class="mem-seg seg-learning" style="width:${lPct}%"></div>
                    <div class="mem-seg seg-weak" style="width:${wPct}%"></div>
                  </div>
                  <div class="topic-ret-foot">
                    <span class="muted">${tp.mastered} mastered &middot; ${tp.weak} weak</span>
                    <button class="link-btn" data-drill-topic="${escapeHtml(tp.topic)}">Drill &rarr;</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      <!-- Per-Subject Readiness -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Subject Readiness</h2>
          <span class="muted">Pass target: ${passingScore}%</span>
        </div>

        <div class="mastery-grid">
          ${SUBJECTS.map((sub) => {
            const p = store.getSubjectPerformance(sub.id);
            const acc = p.accuracy ?? 0;
            const isBlank = p.totalAvailable === 0;
            const minCoverage = Math.min(20, p.totalAvailable);
            const isExamReady =
              (p.bestScore !== null && p.bestScore >= 85) ||
              (p.attempted >= minCoverage && p.accuracy !== null && p.accuracy >= 85);
            const isPassing =
              (p.bestScore !== null && p.bestScore >= passingScore) ||
              (p.attempted >= minCoverage && p.accuracy !== null && p.accuracy >= passingScore);

            const badge = isBlank
              ? '<span class="badge-neutral">Blank</span>'
              : p.accuracy === null
                ? '<span class="badge-neutral">Not Started</span>'
                : isExamReady
                  ? '<span class="badge-pass">Exam Ready</span>'
                  : isPassing
                    ? '<span class="badge-gold">Passing</span>'
                    : p.attempted < minCoverage
                      ? '<span class="badge-neutral">Building</span>'
                      : '<span class="badge-fail">Review</span>';

            return `
              <div class="mastery-row">
                <div class="mastery-info">
                  <div class="mastery-title-line">
                    <strong>${escapeHtml(sub.name)}</strong>
                    ${badge}
                  </div>
                  <div class="mastery-sub-line">
                    ${p.totalAvailable} items &middot;
                    Mastered: <strong>${p.memory.mastered}</strong> &middot;
                    Latest: <strong>${p.latestScore !== null ? formatPercent(p.latestScore) : '--'}</strong> &middot;
                    Best: <strong>${p.bestScore !== null ? formatPercent(p.bestScore) : '--'}</strong>
                  </div>
                </div>

                <div class="mastery-bar-col">
                  <div class="progress-track">
                    <div class="progress-bar ${acc >= passingScore ? 'bar-pass' : p.accuracy !== null ? 'bar-fail' : ''}" style="width: ${acc}%"></div>
                  </div>
                  <span class="mastery-pct">${p.accuracy !== null ? `${acc}%` : '--'}</span>
                </div>

                <div class="mastery-actions">
                  ${isBlank ? `
                    <button class="btn btn-ghost btn-xs" data-upload-sub="${sub.id}">Upload</button>
                  ` : `
                    <button class="btn btn-navy btn-xs" data-retest-sub="${sub.id}">Recall</button>
                  `}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Session History Log -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Session History</h2>
          <span class="muted">${history.length} recorded</span>
        </div>

        ${history.length === 0 ? `
          <div class="empty-state">
            No completed sessions yet. Start a Smart Recall or Practice Exam to log your progress.
          </div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Session</th>
                  <th>Mode</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Time</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${history.map((h) => {
                  const tagCls = h.mode === 'exam' ? 'tag-exam' : h.mode === 'recall' ? 'tag-recall' : 'tag-study';
                  const tagLabel = h.mode === 'exam' ? 'Exam' : h.mode === 'recall' ? 'Recall' : 'Study';
                  const hasGain =
                    typeof h.firstAttemptPercentage === 'number' &&
                    h.firstAttemptPercentage !== h.percentage;
                  return `
                    <tr>
                      <td class="muted">${escapeHtml(new Date(h.completedAt).toLocaleDateString())}</td>
                      <td><strong>${escapeHtml(h.title)}</strong></td>
                      <td><span class="mode-tag-sm ${tagCls}">${tagLabel}</span></td>
                      <td class="mono">
                        <strong>${formatPercent(h.percentage)}</strong>
                        ${hasGain ? `<span class="muted">(1st: ${formatPercent(h.firstAttemptPercentage)})</span>` : ''}
                      </td>
                      <td><span class="${h.passed ? 'badge-pass' : 'badge-fail'}">${h.passed ? 'PASS' : 'REVIEW'}</span></td>
                      <td class="mono">${formatDurationHuman(h.timeUsedSeconds)}</td>
                      <td><button class="btn btn-ghost btn-xs" data-view-report="${escapeHtml(h.id)}">Report</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    </div>
  `;

  container.querySelector('#btn-hist-smart-due')?.addEventListener('click', () => {
    const res = store.startSmartReviewSession({ targetCount: 25 });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelector('#btn-hist-retry-missed')?.addEventListener('click', () => {
    const res = store.startSession({
      mode: 'study',
      subjectIds: SUBJECTS.map((s) => s.id),
      filter: 'missed',
      timeMinutes: 0,
      title: 'Missed Questions Recall',
    });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelector('#topic-sub-select')?.addEventListener('change', (e) => {
    selectedTopicSubject = e.target.value;
    renderHistoryView(container);
  });

  container.querySelectorAll('[data-drill-topic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const topic = btn.dataset.drillTopic;
      const res = store.startSession({
        mode: 'study',
        subjectIds: [selectedTopicSubject],
        topicFilter: topic,
        selectionMode: 'adaptive',
        questionLimit: 25,
        timeMinutes: 0,
        title: topic,
      });
      if (!res.ok) showToast(res.error, 'warning');
    });
  });

  container.querySelectorAll('[data-upload-sub]').forEach((btn) => {
    btn.addEventListener('click', () => store.openBankForSubject(btn.dataset.uploadSub));
  });

  container.querySelectorAll('[data-retest-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = store.startSmartReviewSession({ subjectId: btn.dataset.retestSub, targetCount: 25 });
      if (!res.ok) showToast(res.error, 'warning');
    });
  });

  container.querySelectorAll('[data-view-report]').forEach((btn) => {
    btn.addEventListener('click', () => store.viewHistoryResult(btn.dataset.viewReport));
  });
}

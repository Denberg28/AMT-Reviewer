import { store, formatPercent } from '../state.js';
import { formatDurationHuman, formatSeconds } from '../timer.js';
import { icon } from '../components/icons.js';
import { isElectronDesktop } from '../storage.js';
import { showToast } from '../components/toast.js';
import { escapeHtml } from '../utils/escape.js';

let activeReviewFilter = 'missed-first'; // 'missed-first' | 'incorrect' | 'correct' | 'flagged'

export function renderResultsView(container) {
  const result = store.lastResult;
  if (!result) {
    store.setView('home');
    return;
  }

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const missedDetails = result.details.filter((d) => !d.isCorrect);
  const correctDetails = result.details.filter((d) => d.isCorrect);
  const missedIds = missedDetails.map((d) => d.questionId);
  const allIds = result.details.map((d) => d.questionId);

  const avgSec = result.total > 0 ? Math.round(result.timeUsedSeconds / result.total) : 0;
  const dateFormatted = new Date(result.completedAt).toLocaleString();
  const modeLabel =
    result.mode === 'exam'
      ? 'PRACTICE EXAM'
      : result.mode === 'recall'
        ? 'SMART RECALL'
        : 'STUDY SESSION';

  const hasFirstAttemptDiff =
    typeof result.firstAttemptPercentage === 'number' &&
    result.firstAttemptPercentage !== result.percentage;

  const renderReviewCard = (d) => `
    <article class="review-item ${d.isCorrect ? 'rev-pass' : 'rev-fail'}">
      <div class="review-item-head">
        <div class="q-tags">
          <span class="q-topic-badge">${escapeHtml(d.topic)}</span>
          ${d.reinforced ? `<span class="memory-pill box-requeued">Recall Reinforced</span>` : ''}
          ${d.hintUsed ? `<span class="q-hint-badge">Hint Used</span>` : ''}
          ${d.retried ? `<span class="q-retry-badge">Retried</span>` : ''}
        </div>
        <span class="rev-status ${d.isCorrect ? 'text-pass' : 'text-fail'}">
          ${d.isCorrect ? `${icon('check')} Correct` : d.selectedIndex === null ? 'Unanswered' : `${icon('x')} Incorrect`}
        </span>
      </div>

      <p class="review-question">${escapeHtml(d.question)}</p>

      <div class="review-choices">
        ${d.choices.map((ch, ci) => {
          const isRight = ci === d.correctIndex;
          const isPicked = ci === d.selectedIndex;
          let cls = '';
          if (isRight) cls = 'rev-ch-correct';
          else if (isPicked) cls = 'rev-ch-wrong';
          return `
            <div class="rev-choice ${cls}">
              <strong>${letters[ci]}.</strong> ${escapeHtml(ch)}
              ${isRight ? '<span class="rev-tag tag-right">Correct Answer</span>' : ''}
              ${isPicked && !isRight ? '<span class="rev-tag tag-yours">Your Answer</span>' : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${(d.explanation || d.reference) ? `
        <div class="review-explanation">
          ${d.explanation ? `<div><strong>Explanation:</strong> ${escapeHtml(d.explanation)}</div>` : ''}
          ${d.reference ? `<div class="exp-ref">Ref: ${escapeHtml(d.reference)}</div>` : ''}
        </div>
      ` : ''}
    </article>
  `;

  let reviewHtml = '';
  if (activeReviewFilter === 'missed-first') {
    reviewHtml = `
      ${missedDetails.length > 0 ? `
        <div class="review-group-heading">Missed Answers (${missedDetails.length}) — Focus Here First</div>
        ${missedDetails.map((d) => renderReviewCard(d)).join('')}
      ` : `<div class="empty-state">Zero missed answers — 100% session mastery!</div>`}

      ${correctDetails.length > 0 ? `
        <details class="correct-collapse" ${missedDetails.length === 0 ? 'open' : ''}>
          <summary class="correct-collapse-summary">
            Show Correct Answers (${correctDetails.length})
          </summary>
          <div class="review-list" style="margin-top:12px;">
            ${correctDetails.map((d) => renderReviewCard(d)).join('')}
          </div>
        </details>
      ` : ''}
    `;
  } else {
    const list = result.details.filter((d) => {
      if (activeReviewFilter === 'incorrect') return !d.isCorrect;
      if (activeReviewFilter === 'correct') return d.isCorrect;
      if (activeReviewFilter === 'flagged') return store.isFlagged(d.questionId);
      return true;
    });
    reviewHtml = list.length === 0
      ? `<div class="empty-state">No questions match this filter.</div>`
      : list.map((d) => renderReviewCard(d)).join('');
  }

  container.innerHTML = `
    <div class="view-page results-page">
      <!-- Score Report Banner -->
      <section class="result-banner ${result.passed ? 'banner-pass' : 'banner-fail'}">
        <div class="result-banner-left">
          <div class="result-badges">
            <span class="result-pill ${result.passed ? 'pill-pass' : 'pill-fail'}">
              ${result.passed ? `${icon('trophy')} PASSED` : `${icon('x')} NEEDS REVIEW`}
            </span>
            <span class="result-mode-tag">${modeLabel}</span>
            ${result.reason === 'timeout' ? `<span class="result-mode-tag tag-warn">TIME EXPIRED</span>` : ''}
          </div>
          <h1 class="result-title">${escapeHtml(result.title)}</h1>
          <p class="result-meta">
            Completed ${escapeHtml(dateFormatted)} &bull; Passing threshold: ${result.passingScore}%
            ${hasFirstAttemptDiff ? ` &bull; First-attempt baseline: ${formatPercent(result.firstAttemptPercentage)}` : ''}
          </p>

          <div class="result-actions no-print">
            ${missedIds.length > 0 ? `
              <button class="btn btn-gold" id="btn-retry-missed">
                ${icon('retry')} Recall Missed (${missedIds.length})
              </button>
            ` : ''}
            <button class="btn btn-outline-light" id="btn-retry-all">
              ${icon('retry')} Retry Full Session
            </button>
            <button class="btn btn-outline-light" id="btn-print-report">
              ${icon('print')} Print Report
            </button>
            <button class="btn btn-outline-light" id="btn-back-subjects">
              Back to Study Hub
            </button>
          </div>
        </div>

        <div class="result-score-dial">
          <div class="score-circle ${result.passed ? 'circle-pass' : 'circle-fail'}">
            <span class="score-big">${formatPercent(result.percentage)}</span>
            <span class="score-frac">${result.passed ? 'Pass' : 'Review'}</span>
          </div>
        </div>
      </section>

      <!-- Key Metrics Row -->
      <section class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Final Score</span>
          <strong class="kpi-value">${formatPercent(result.percentage)}</strong>
          <span class="kpi-sub">
            ${hasFirstAttemptDiff
              ? `First try: ${formatPercent(result.firstAttemptPercentage)} → Final: ${formatPercent(result.percentage)}`
              : `${result.correct} correct &bull; ${result.incorrect} missed`}
          </span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Time Used</span>
          <strong class="kpi-value">${formatDurationHuman(result.timeUsedSeconds)}</strong>
          <span class="kpi-sub">Avg ${avgSec}s/item &bull; Limit ${result.timeLimitSeconds > 0 ? formatSeconds(result.timeLimitSeconds) : 'Untimed'}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Recall &amp; Retries</span>
          <strong class="kpi-value">${(result.reinforcedCount || 0) + (result.retriesUsed || 0)}</strong>
          <span class="kpi-sub">${result.reinforcedCount || 0} recalled &bull; ${result.retriesUsed || 0} retried</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Hints Used</span>
          <strong class="kpi-value">${result.hintsUsed}</strong>
          <span class="kpi-sub">1 wrong choice eliminated per hint</span>
        </div>
      </section>

      <!-- Per-Subject Performance Breakdown -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Subject Breakdown</h2>
          <span class="muted">Passing target: ${result.passingScore}%</span>
        </div>
        <div class="breakdown-list">
          ${result.subjectBreakdown.map((b) => `
            <div class="breakdown-row">
              <div class="breakdown-label">
                <strong>${escapeHtml(b.subjectName)}</strong>
                <span class="mono"><strong>${formatPercent(b.percentage)}</strong></span>
              </div>
              <div class="progress-track">
                <div class="progress-bar ${b.percentage >= result.passingScore ? 'bar-pass' : 'bar-fail'}" style="width: ${b.percentage}%"></div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- Detailed Question Review (Missed First by Default) -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Session Review</h2>
          <div class="filter-tabs no-print">
            <button class="tab-btn ${activeReviewFilter === 'missed-first' ? 'active' : ''}" data-rev-filter="missed-first">Missed First</button>
            <button class="tab-btn ${activeReviewFilter === 'incorrect' ? 'active' : ''}" data-rev-filter="incorrect">Incorrect (${missedIds.length})</button>
            <button class="tab-btn ${activeReviewFilter === 'correct' ? 'active' : ''}" data-rev-filter="correct">Correct (${result.correct})</button>
            <button class="tab-btn ${activeReviewFilter === 'flagged' ? 'active' : ''}" data-rev-filter="flagged">Flagged</button>
          </div>
        </div>

        <div class="review-list">
          ${reviewHtml}
        </div>
      </section>
    </div>
  `;

  container.querySelector('#btn-retry-missed')?.addEventListener('click', () => {
    const res = store.startSession({
      mode: 'study',
      subjectIds: result.subjectIds,
      questionIds: missedIds,
      timeMinutes: 0,
      title: `Recall Missed — ${result.title}`,
      isSmartReview: true,
    });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelector('#btn-retry-all')?.addEventListener('click', () => {
    const res = store.startSession({
      mode: result.mode === 'exam' ? 'exam' : 'study',
      subjectIds: result.subjectIds,
      questionIds: allIds,
      timeMinutes: Math.round(result.timeLimitSeconds / 60),
      title: result.title,
      isSmartReview: result.mode === 'recall',
    });
    if (!res.ok) showToast(res.error, 'warning');
  });

  container.querySelector('#btn-print-report')?.addEventListener('click', () => {
    if (isElectronDesktop()) window.electronAPI.printReport();
    else window.print();
  });

  container.querySelector('#btn-back-subjects')?.addEventListener('click', () => {
    store.setView('home');
  });

  container.querySelectorAll('[data-rev-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeReviewFilter = btn.dataset.revFilter;
      renderResultsView(container);
    });
  });
}

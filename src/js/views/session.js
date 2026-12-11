import { getSubjectById } from '../../data/subjects.js';
import { store, formatPercent } from '../state.js';
import { formatSeconds } from '../timer.js';
import { icon } from '../components/icons.js';
import { openCalculatorModal } from '../components/calculator.js';
import { showToast } from '../components/toast.js';
import { escapeHtml } from '../utils/escape.js';

let notePanelOpen = false;
let paletteDrawerOpen = false;
let lastRenderedQuestionId = null;

const BOX_LABELS = {
  0: { label: 'New', cls: 'box-new' },
  1: { label: 'Weak', cls: 'box-weak' },
  2: { label: 'Learning', cls: 'box-learning' },
  3: { label: 'Reviewing', cls: 'box-reviewing' },
  4: { label: 'Mastered', cls: 'box-mastered' },
};

function playTone(type) {
  if (!store.data.preferences.soundEffects) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (type === 'correct') {
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1);
    } else if (type === 'incorrect') {
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(210, ctx.currentTime + 0.13);
    } else {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
    }
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch {
    // Ignore audio context restrictions
  }
}

export function updateSessionTimerDOM(snapshot) {
  const clockEl = document.getElementById('session-clock-value');
  const pillEl = document.getElementById('session-timer-pill');
  if (!clockEl || !pillEl) return;

  const isCountdown = snapshot.totalSeconds > 0;
  clockEl.textContent = isCountdown
    ? formatSeconds(snapshot.remainingSeconds)
    : formatSeconds(snapshot.elapsedSeconds);

  pillEl.classList.remove('timer-normal', 'timer-warning', 'timer-critical', 'timer-paused');
  if (snapshot.paused) pillEl.classList.add('timer-paused');
  else pillEl.classList.add(`timer-${snapshot.urgency}`);
}

export function renderSessionView(container) {
  const ses = store.activeSession;
  if (!ses) {
    store.setView('home');
    return;
  }

  const idx = ses.currentIndex;
  const isLastQuestion = idx >= ses.items.length - 1;
  const q = ses.items[idx];
  const sub = getSubjectById(q.subjectId);
  const answer = ses.answers[idx] || null;
  const isAnswered = Boolean(answer && answer.selectedIndex !== null);
  const eliminated = ses.eliminatedChoices[idx] || [];
  const hintAlreadyUsed = eliminated.length >= 1;
  const isStudy = ses.mode === 'study';
  const showInstantFeedback = isStudy && store.data.preferences.instantFeedbackInStudy && isAnswered;
  const isFlagged = store.isFlagged(q.id);
  const savedNote = store.getNote(q.id);
  const liveScore = store.getLiveScore();
  const snap = ses.timerSnapshot;
  const boxNum = store.getQuestionBox(q.id);
  const boxInfo = BOX_LABELS[boxNum] || BOX_LABELS[0];
  const rating = ses.confidenceRatings[idx] || null;

  if (lastRenderedQuestionId !== `${q.id}-${idx}`) {
    notePanelOpen = Boolean(savedNote);
    lastRenderedQuestionId = `${q.id}-${idx}`;
  }

  const canUseHint =
    !hintAlreadyUsed &&
    !isAnswered &&
    (isStudy || store.data.preferences.allowHintInExam);

  const canRetryCurrent =
    isAnswered &&
    ((isStudy && store.data.preferences.allowRetryInStudy) || !isStudy);

  const isCountdown = snap.totalSeconds > 0;
  const timerDisplay = isCountdown
    ? formatSeconds(snap.remainingSeconds)
    : formatSeconds(snap.elapsedSeconds);

  const progressPct = ses.items.length > 0 ? Math.round(((idx + 1) / ses.items.length) * 100) : 0;
  const scorePctText = formatPercent(liveScore.percentage);
  const stepPctText = formatPercent(liveScore.stepPercent);
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  container.innerHTML = `
    <div class="session-page zen-session">
      <!-- Slim Top Progress Line -->
      <div class="session-progress-rail" aria-hidden="true">
        <div class="session-progress-fill" style="width:${progressPct}%"></div>
      </div>

      <!-- Minimal Single-Row Session Bar (Item numbers removed; shows clean correct %) -->
      <header class="session-topbar minimal-topbar">
        <div class="session-title-block">
          <span class="mode-badge ${ses.isSmartReview ? 'badge-recall' : isStudy ? 'badge-study' : 'badge-exam'}">
            ${ses.isSmartReview ? 'RECALL' : isStudy ? 'STUDY' : 'EXAM'}
          </span>
          <strong class="session-name">${escapeHtml(ses.title)}</strong>
        </div>

        <div class="session-metrics-group">
          <div
            class="live-score-inline"
            id="live-score-box"
            title="Correct answer adds +${stepPctText}; incorrect answer retains current score"
          >
            <span class="score-label">Score</span>
            <span class="score-pct ${liveScore.percentage >= store.data.preferences.passingScore ? 'pct-pass' : liveScore.percentage > 0 ? 'pct-warn' : ''}">
              ${scorePctText}
            </span>
          </div>

          <div class="timer-chip ${snap.paused ? 'timer-paused' : `timer-${snap.urgency}`}" id="session-timer-pill" title="${isCountdown ? 'Time Remaining' : 'Elapsed Time'}">
            ${icon('clock')}
            <span class="mono" id="session-clock-value">${timerDisplay}</span>
          </div>

          <button class="btn btn-ghost btn-xs ${paletteDrawerOpen ? 'active-btn' : ''}" id="btn-toggle-palette" title="Toggle question navigator">
            Grid
          </button>

          <button class="btn btn-ghost btn-xs" id="btn-pause-timer" title="Pause or resume timer">
            ${snap.paused ? 'Resume' : 'Pause'}
          </button>

          <button class="btn btn-gold btn-xs" id="btn-finish-session">
            Finish
          </button>
        </div>
      </header>

      ${snap.paused ? `
        <div class="paused-overlay-card">
          <div class="paused-inner">
            <div class="paused-icon">${icon('pause')}</div>
            <h2>Session Paused</h2>
            <p>Timer paused and question hidden to maintain focus.</p>
            <button class="btn btn-gold" id="btn-resume-overlay">${icon('play')} Resume</button>
          </div>
        </div>
      ` : `
        <div class="zen-layout ${paletteDrawerOpen ? 'drawer-open' : ''}">
          <!-- Centered Focused Question Column -->
          <section class="zen-question-col" aria-label="Question Workspace">
            <div class="question-card zen-card">
              <div class="zen-meta-line">
                <div class="zen-meta-left">
                  <span class="zen-topic">${escapeHtml(q.topic || (sub ? sub.name : ''))}</span>
                  <span class="memory-pill ${boxInfo.cls}">${boxInfo.label}</span>
                  ${q.isRequeued ? `<span class="memory-pill box-requeued">Recall Check</span>` : ''}
                  ${answer?.retried ? `<span class="memory-pill box-retried">Retried</span>` : ''}
                </div>
                ${store.data.preferences.showReferences && q.reference ? `
                  <span class="q-ref">${escapeHtml(q.reference)}</span>
                ` : ''}
              </div>

              <div class="question-stem zen-stem">${escapeHtml(q.question)}</div>

              <!-- Choices -->
              <div class="choices-list" role="radiogroup" aria-label="Answer choices">
                ${q.choices.map((choiceText, cIdx) => {
                  const isEliminated = eliminated.includes(cIdx);
                  const isSelected = isAnswered && answer.selectedIndex === cIdx;
                  const isCorrectChoice = cIdx === q.correctIndex;

                  let stateClass = '';
                  let statusIcon = '';

                  if (isEliminated) {
                    stateClass = 'choice-eliminated';
                  } else if (showInstantFeedback) {
                    if (isCorrectChoice) {
                      stateClass = 'choice-correct';
                      statusIcon = `<span class="choice-indicator ind-correct">${icon('check')}</span>`;
                    } else if (isSelected && !isCorrectChoice) {
                      stateClass = 'choice-incorrect';
                      statusIcon = `<span class="choice-indicator ind-incorrect">${icon('x')} Your answer</span>`;
                    } else {
                      stateClass = 'choice-muted';
                    }
                  } else if (isSelected) {
                    stateClass = 'choice-selected';
                    statusIcon = `<span class="choice-indicator ind-selected">Your answer</span>`;
                  }

                  return `
                    <button
                      type="button"
                      class="choice-btn ${stateClass}"
                      data-choice-index="${cIdx}"
                      ${isEliminated || isAnswered ? 'disabled' : ''}
                    >
                      <span class="choice-letter">${letters[cIdx]}</span>
                      <span class="choice-text">${escapeHtml(choiceText)}</span>
                      ${isEliminated ? `<span class="choice-indicator ind-eliminated">Eliminated</span>` : statusIcon}
                    </button>
                  `;
                }).join('')}
              </div>

              <!-- Study / Recall Feedback + Spaced Repetition Confidence Rating -->
              ${showInstantFeedback ? `
                <div class="explanation-box ${answer.isCorrect ? 'exp-correct' : 'exp-incorrect'}">
                  <div class="exp-header">
                    <div class="exp-status">
                      ${answer.isCorrect
                        ? `${icon('check')} <strong>Correct (+${stepPctText})</strong> &mdash; Score: <strong>${scorePctText}</strong>`
                        : `${icon('x')} <strong>Incorrect</strong> (Score retained at <strong>${scorePctText}</strong>) &mdash; Correct: <strong>${letters[q.correctIndex]}</strong>`}
                    </div>
                    ${!answer.isCorrect && store.data.preferences.allowRetryInStudy ? `
                      <button type="button" class="btn btn-xs btn-gold" id="btn-retry-inline">
                        ${icon('retry')} Try Again
                      </button>
                    ` : ''}
                  </div>
                  ${q.explanation
                    ? `<p class="exp-body">${escapeHtml(q.explanation)}</p>`
                    : `<p class="exp-body">${escapeHtml(q.choices[q.correctIndex])}</p>`}

                  <!-- Active Recall Memory Interval Selector -->
                  <div class="recall-rating-bar">
                    <span class="recall-prompt">Memory schedule:</span>
                    <div class="recall-btns">
                      <button type="button" class="recall-btn ${rating === 'again' ? 'active' : ''}" data-rate="again">Again <span>Re-queue</span></button>
                      <button type="button" class="recall-btn ${rating === 'hard' ? 'active' : ''}" data-rate="hard">Hard <span>1d</span></button>
                      <button type="button" class="recall-btn ${rating === 'good' ? 'active' : ''}" data-rate="good">Good <span>3d</span></button>
                      <button type="button" class="recall-btn ${rating === 'easy' ? 'active' : ''}" data-rate="easy">Easy <span>7d</span></button>
                    </div>
                  </div>
                </div>
              ` : ''}

              <!-- Quiet Utility Row -->
              <div class="question-toolbar quiet-toolbar">
                <div class="toolbar-left">
                  <button
                    type="button"
                    class="btn btn-hint btn-sm"
                    id="btn-use-hint"
                    ${canUseHint ? '' : 'disabled'}
                    title="Remove 1 incorrect answer (H)"
                  >
                    ${icon('hint')}
                    <span>${hintAlreadyUsed ? 'Hint Used' : 'Hint (-1 Wrong)'}</span>
                  </button>

                  <button
                    type="button"
                    class="btn btn-retry btn-sm"
                    id="btn-retry-question"
                    ${canRetryCurrent ? '' : 'disabled'}
                    title="Retry question (R)"
                  >
                    ${icon('retry')}
                    <span>Retry</span>
                  </button>
                </div>

                <div class="toolbar-right">
                  <button
                    type="button"
                    class="btn btn-tool ${isFlagged ? 'active-flag' : ''}"
                    id="btn-flag-question"
                    title="Flag for review (F)"
                  >
                    ${icon('flag')}
                    <span>${isFlagged ? 'Flagged' : 'Flag'}</span>
                  </button>

                  <button
                    type="button"
                    class="btn btn-tool ${notePanelOpen || savedNote ? 'active-note' : ''}"
                    id="btn-toggle-note"
                    title="Personal study note"
                  >
                    ${icon('note')}
                    <span>${savedNote ? 'Note' : 'Add Note'}</span>
                  </button>

                  <button type="button" class="btn btn-tool" id="btn-open-calc" title="Calculator (Alt+C)">
                    Calc
                  </button>
                </div>
              </div>

              <!-- Per-Question Study Notes -->
              ${notePanelOpen ? `
                <div class="note-drawer">
                  <div class="note-drawer-head">
                    <label for="q-note-textarea"><strong>Study Note</strong></label>
                    <button type="button" class="btn btn-navy btn-xs" id="btn-save-note">Save</button>
                  </div>
                  <textarea
                    id="q-note-textarea"
                    class="note-textarea"
                    rows="2"
                    placeholder="Add a brief memory cue or formula..."
                  >${escapeHtml(savedNote)}</textarea>
                </div>
              ` : ''}
            </div>

            <!-- Minimal Footer: Previous | Save & Exit | Finish (on last) + Next (greyed out on last question) -->
            <div class="session-footer-nav">
              <button type="button" class="btn btn-ghost btn-sm" id="btn-prev-q" ${idx === 0 ? 'disabled' : ''}>
                ${icon('arrowLeft')} Previous
              </button>
              <div class="footer-center-actions">
                <button type="button" class="link-btn" id="btn-save-exit-session" title="Save exact progress and resume later">
                  Save &amp; Exit
                </button>
              </div>
              <div class="footer-right-actions">
                ${isLastQuestion ? `
                  <button type="button" class="btn btn-gold btn-sm" id="btn-finish-bottom">
                    ${icon('check')} Finish
                  </button>
                ` : ''}
                <button
                  type="button"
                  class="btn btn-navy btn-sm ${isLastQuestion ? 'btn-next-disabled' : ''}"
                  id="btn-next-q"
                  ${isLastQuestion ? 'disabled aria-disabled="true"' : ''}
                >
                  Next ${icon('arrowRight')}
                </button>
              </div>
            </div>
          </section>

          <!-- Collapsible Question Palette Drawer -->
          ${paletteDrawerOpen ? `
            <aside class="session-sidebar zen-drawer" aria-label="Question Navigator">
              <div class="palette-card">
                <div class="palette-header">
                  <h3>Navigator</h3>
                  <span class="palette-count">${scorePctText}</span>
                </div>

                <div class="palette-grid">
                  ${ses.items.map((item, i) => {
                    const ans = ses.answers[i];
                    const hasAns = Boolean(ans && ans.selectedIndex !== null);
                    const flagged = store.isFlagged(item.id);

                    let cls = 'pal-unanswered';
                    if (hasAns) {
                      if (isStudy && store.data.preferences.instantFeedbackInStudy) {
                        cls = ans.isCorrect ? 'pal-correct' : 'pal-incorrect';
                      } else {
                        cls = 'pal-answered';
                      }
                    }
                    if (i === idx) cls += ' pal-current';
                    if (flagged) cls += ' pal-flagged';

                    return `
                      <button
                        type="button"
                        class="palette-item ${cls}"
                        data-jump-index="${i}"
                        title="${item.isRequeued ? 'Recall Check' : 'Jump to question'}"
                      >
                        <span class="pal-dot-mark">${hasAns ? (cls === 'pal-correct' ? '✓' : cls === 'pal-incorrect' ? '×' : '•') : '·'}</span>
                        ${flagged ? '<span class="pal-flag-dot"></span>' : ''}
                      </button>
                    `;
                  }).join('')}
                </div>

                <div class="session-mini-stats inline-mini">
                  <div class="mini-stat-row"><span>Score</span><strong>${scorePctText}</strong></div>
                  <div class="mini-stat-row"><span>Hints</span><strong>${ses.hintsUsed}</strong></div>
                  <div class="mini-stat-row"><span>Retries</span><strong>${ses.retriesUsed}</strong></div>
                  <div class="mini-stat-row"><span>Flagged</span><strong>${ses.items.filter((it) => store.isFlagged(it.id)).length}</strong></div>
                </div>
              </div>
            </aside>
          ` : ''}
        </div>
      `}
    </div>
  `;

  container.querySelectorAll('[data-choice-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choiceIdx = Number(btn.dataset.choiceIndex);
      const outcome = store.selectAnswer(choiceIdx);
      if (!outcome) return;

      if (isStudy) {
        playTone(outcome.isCorrect ? 'correct' : 'incorrect');
        if (outcome.reinforced && outcome.deltaPercent > 0) {
          showToast(`Recall reinforced! +${formatPercent(outcome.deltaPercent)} → ${formatPercent(outcome.percentage)}`, 'success', 2400);
        } else if (outcome.requeued) {
          showToast('Missed — re-queued in 3–4 items for active recall.', 'info', 2500);
        }
      } else {
        // Exam mode: correct adds percentage, incorrect retains current percentage
        if (outcome.isCorrect && outcome.deltaPercent > 0) {
          playTone('correct');
          showToast(`+${formatPercent(outcome.deltaPercent)} → Score: ${formatPercent(outcome.percentage)}`, 'success', 1600);
        } else {
          showToast(`Recorded — Score retained at ${formatPercent(outcome.percentage)}`, 'info', 1600);
        }
      }
    });
  });

  container.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = btn.dataset.rate;
      store.rateMemoryConfidence(r);
      const msg =
        r === 'again'
          ? 'Re-queued in this session for immediate recall.'
          : r === 'hard'
            ? 'Scheduled to review again in 1 day.'
            : r === 'good'
              ? 'Scheduled to review again in 3 days.'
              : 'Marked Mastered — review in 7 days.';
      showToast(msg, 'info', 2000);
    });
  });

  container.querySelector('#btn-toggle-palette')?.addEventListener('click', () => {
    paletteDrawerOpen = !paletteDrawerOpen;
    renderSessionView(container);
  });

  container.querySelector('#btn-use-hint')?.addEventListener('click', () => {
    const res = store.useHintOnCurrent();
    if (res.ok) {
      playTone('hint');
      showToast(`Hint: Choice ${res.letter} removed.`, 'gold');
    } else if (res.reason) {
      showToast(res.reason, 'warning');
    }
  });

  const handleRetry = () => {
    const res = store.retryCurrentQuestion();
    if (res.ok) showToast('Question reset — select a new answer.', 'info');
  };
  container.querySelector('#btn-retry-question')?.addEventListener('click', handleRetry);
  container.querySelector('#btn-retry-inline')?.addEventListener('click', handleRetry);

  container.querySelector('#btn-flag-question')?.addEventListener('click', () => {
    const nowFlagged = store.toggleFlag(q.id);
    showToast(nowFlagged ? 'Question flagged for review.' : 'Flag removed.', 'info');
  });

  container.querySelector('#btn-toggle-note')?.addEventListener('click', () => {
    notePanelOpen = !notePanelOpen;
    renderSessionView(container);
  });

  container.querySelector('#btn-save-note')?.addEventListener('click', () => {
    const textarea = container.querySelector('#q-note-textarea');
    if (textarea) {
      store.saveNote(q.id, textarea.value);
      showToast('Note saved.', 'success');
    }
  });

  container.querySelector('#btn-open-calc')?.addEventListener('click', () => openCalculatorModal());

  const togglePause = () => store.toggleTimerPause();
  container.querySelector('#btn-pause-timer')?.addEventListener('click', togglePause);
  container.querySelector('#btn-resume-overlay')?.addEventListener('click', togglePause);

  container.querySelector('#btn-prev-q')?.addEventListener('click', () => store.goToQuestion(idx - 1));
  container.querySelector('#btn-next-q')?.addEventListener('click', () => {
    if (!isLastQuestion) store.goToQuestion(idx + 1);
  });

  container.querySelectorAll('[data-jump-index]').forEach((btn) => {
    btn.addEventListener('click', () => store.goToQuestion(Number(btn.dataset.jumpIndex)));
  });

  const handleFinish = () => {
    const unanswered = ses.items.length - liveScore.answered;
    if (unanswered > 0) {
      const proceed = window.confirm(
        `You still have ${unanswered} unanswered item${unanswered === 1 ? '' : 's'}. Finish and record this session now?`
      );
      if (!proceed) return;
    }
    store.finishSession('submitted');
  };
  container.querySelector('#btn-finish-session')?.addEventListener('click', handleFinish);
  container.querySelector('#btn-finish-bottom')?.addEventListener('click', handleFinish);

  container.querySelector('#btn-save-exit-session')?.addEventListener('click', () => {
    store.saveAndExitSession();
    showToast('Session saved — resume anytime from Study Hub.', 'success');
  });
}

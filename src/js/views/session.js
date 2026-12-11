import { getSubjectById } from '../../data/subjects.js';
import { store } from '../state.js';
import { formatSeconds } from '../timer.js';
import { icon } from '../components/icons.js';
import { openCalculatorModal } from '../components/calculator.js';
import { showToast } from '../components/toast.js';

let notePanelOpen = false;
let lastRenderedQuestionId = null;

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
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.11);
    } else if (type === 'incorrect') {
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(210, ctx.currentTime + 0.14);
    } else {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
    }
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
  } catch {
    // Ignore audio context restrictions
  }
}

export function updateSessionTimerDOM(snapshot) {
  const clockEl = document.getElementById('session-clock-value');
  const pillEl = document.getElementById('session-timer-pill');
  const elapsedEl = document.getElementById('session-elapsed-value');
  if (!clockEl || !pillEl) return;

  const isCountdown = snapshot.totalSeconds > 0;
  clockEl.textContent = isCountdown
    ? formatSeconds(snapshot.remainingSeconds)
    : formatSeconds(snapshot.elapsedSeconds);

  if (elapsedEl) {
    elapsedEl.textContent = `Elapsed ${formatSeconds(snapshot.elapsedSeconds)}`;
  }

  pillEl.classList.remove('timer-normal', 'timer-warning', 'timer-critical', 'timer-paused');
  if (snapshot.paused) {
    pillEl.classList.add('timer-paused');
  } else {
    pillEl.classList.add(`timer-${snapshot.urgency}`);
  }
}

export function renderSessionView(container) {
  const ses = store.activeSession;
  if (!ses) {
    store.setView('home');
    return;
  }

  const idx = ses.currentIndex;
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

  if (lastRenderedQuestionId !== q.id) {
    notePanelOpen = Boolean(savedNote);
    lastRenderedQuestionId = q.id;
  }

  const canUseHint =
    !hintAlreadyUsed &&
    !(isStudy && isAnswered) &&
    (isStudy || store.data.preferences.allowHintInExam);

  const canRetryCurrent =
    isAnswered &&
    ((isStudy && store.data.preferences.allowRetryInStudy) || !isStudy);

  const isCountdown = snap.totalSeconds > 0;
  const timerDisplay = isCountdown
    ? formatSeconds(snap.remainingSeconds)
    : formatSeconds(snap.elapsedSeconds);

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  container.innerHTML = `
    <div class="session-page">
      <!-- Top Session Status Bar -->
      <header class="session-topbar">
        <div class="session-title-block">
          <span class="mode-badge ${isStudy ? 'badge-study' : 'badge-exam'}">
            ${isStudy ? 'STUDY MODE' : 'PRACTICE EXAM'}
          </span>
          <div class="session-meta-text">
            <strong class="session-name">${ses.title}</strong>
            <span class="session-counter">Question ${idx + 1} of ${ses.items.length} &bull; ${sub ? sub.name : q.subjectId}</span>
          </div>
        </div>

        <div class="session-metrics-group">
          <!-- Live Score Update Widget -->
          <div class="live-score-box" id="live-score-box" title="Live session score updates immediately as you answer or retry">
            <span class="metric-label">${isStudy ? 'LIVE SCORE' : 'PROGRESS'}</span>
            ${isStudy ? `
              <div class="live-score-value">
                <strong>${liveScore.correct}/${liveScore.answered}</strong>
                <span class="score-pct ${liveScore.answered > 0 && liveScore.percentage >= store.data.preferences.passingScore ? 'pct-pass' : liveScore.answered > 0 ? 'pct-warn' : ''}">
                  ${liveScore.answered > 0 ? `${liveScore.percentage}%` : '--%'}
                </span>
              </div>
            ` : `
              <div class="live-score-value">
                <strong>${liveScore.answered}/${liveScore.total}</strong>
                <span class="score-pct">Answered</span>
              </div>
            `}
          </div>

          <!-- Countdown Timer Widget -->
          <div class="timer-pill ${snap.paused ? 'timer-paused' : `timer-${snap.urgency}`}" id="session-timer-pill">
            <div class="timer-main">
              ${icon('clock')}
              <span class="timer-clock" id="session-clock-value">${timerDisplay}</span>
            </div>
            <div class="timer-sub" id="session-elapsed-value">
              ${snap.paused ? 'PAUSED' : `Elapsed ${formatSeconds(snap.elapsedSeconds)}`}
            </div>
          </div>

          <button class="btn btn-ghost btn-sm" id="btn-pause-timer" title="Pause or resume timer">
            ${snap.paused ? `${icon('play')} Resume` : `${icon('pause')} Pause`}
          </button>

          <button class="btn btn-gold btn-sm" id="btn-finish-session">
            ${icon('check')} Finish &amp; Grade
          </button>
        </div>
      </header>

      ${snap.paused ? `
        <div class="paused-overlay-card">
          <div class="paused-inner">
            <div class="paused-icon">${icon('pause')}</div>
            <h2>Session Paused</h2>
            <p>The timer is stopped and question text is hidden to preserve exam integrity.</p>
            <button class="btn btn-gold" id="btn-resume-overlay">${icon('play')} Resume Session</button>
          </div>
        </div>
      ` : `
        <div class="session-body">
          <!-- Left: Question & Choices Column -->
          <section class="question-stage" aria-label="Question Workspace">
            <div class="question-card">
              <div class="question-header">
                <div class="q-tags">
                  <span class="q-id-badge">${q.id}</span>
                  <span class="q-topic-badge">${q.topic}</span>
                  ${answer?.retried ? `<span class="q-retry-badge">Retried</span>` : ''}
                  ${hintAlreadyUsed ? `<span class="q-hint-badge">Hint Used (-1 Wrong)</span>` : ''}
                </div>
                ${store.data.preferences.showReferences ? `
                  <span class="q-ref">Ref: ${q.reference}</span>
                ` : ''}
              </div>

              <div class="question-stem">${q.question}</div>

              <!-- Choices List -->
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
                      statusIcon = `<span class="choice-indicator ind-correct">${icon('check')} Correct</span>`;
                    } else if (isSelected && !isCorrectChoice) {
                      stateClass = 'choice-incorrect';
                      statusIcon = `<span class="choice-indicator ind-incorrect">${icon('x')} Incorrect</span>`;
                    } else {
                      stateClass = 'choice-muted';
                    }
                  } else if (isSelected) {
                    stateClass = 'choice-selected';
                    statusIcon = `<span class="choice-indicator ind-selected">Selected</span>`;
                  }

                  return `
                    <button
                      type="button"
                      class="choice-btn ${stateClass}"
                      data-choice-index="${cIdx}"
                      ${isEliminated || (isStudy && isAnswered) ? 'disabled' : ''}
                    >
                      <span class="choice-letter">${letters[cIdx]}</span>
                      <span class="choice-text">${choiceText}</span>
                      ${isEliminated ? `<span class="choice-indicator ind-eliminated">Eliminated</span>` : statusIcon}
                    </button>
                  `;
                }).join('')}
              </div>

              <!-- Prepware Action Toolbar (Hint, Retry, Flag, Note, Calc) -->
              <div class="question-toolbar">
                <div class="toolbar-left">
                  <button
                    type="button"
                    class="btn btn-hint"
                    id="btn-use-hint"
                    ${canUseHint ? '' : 'disabled'}
                    title="Remove 1 incorrect answer choice (Shortcut: H)"
                  >
                    ${icon('hint')}
                    <span>${hintAlreadyUsed ? 'Hint Used (1 Removed)' : 'Hint: Remove 1 Wrong'}</span>
                    <kbd>H</kbd>
                  </button>

                  <button
                    type="button"
                    class="btn btn-retry"
                    id="btn-retry-question"
                    ${canRetryCurrent ? '' : 'disabled'}
                    title="Clear this question and retry to update your score (Shortcut: R)"
                  >
                    ${icon('retry')}
                    <span>Retry Question</span>
                    <kbd>R</kbd>
                  </button>
                </div>

                <div class="toolbar-right">
                  <button
                    type="button"
                    class="btn btn-tool ${isFlagged ? 'active-flag' : ''}"
                    id="btn-flag-question"
                    title="Flag for review (Shortcut: F)"
                  >
                    ${icon('flag')}
                    <span>${isFlagged ? 'Flagged' : 'Flag'}</span>
                  </button>

                  <button
                    type="button"
                    class="btn btn-tool ${notePanelOpen || savedNote ? 'active-note' : ''}"
                    id="btn-toggle-note"
                    title="Add or view study note"
                  >
                    ${icon('note')}
                    <span>${savedNote ? 'Note Saved' : 'Notes'}</span>
                  </button>

                  <button
                    type="button"
                    class="btn btn-tool"
                    id="btn-open-calc"
                    title="Open Aviation Calculator (Alt+C)"
                  >
                    Calc
                  </button>
                </div>
              </div>

              <!-- Study Mode Instant Explanation Panel -->
              ${showInstantFeedback ? `
                <div class="explanation-box ${answer.isCorrect ? 'exp-correct' : 'exp-incorrect'}">
                  <div class="exp-header">
                    <div class="exp-status">
                      ${answer.isCorrect
                        ? `${icon('check')} <strong>Correct!</strong> Live score updated.`
                        : `${icon('x')} <strong>Incorrect.</strong> Correct answer is <strong>${letters[q.correctIndex]}</strong>.`}
                    </div>
                    ${!answer.isCorrect && store.data.preferences.allowRetryInStudy ? `
                      <button type="button" class="btn btn-sm btn-gold" id="btn-retry-inline">
                        ${icon('retry')} Try Again
                      </button>
                    ` : ''}
                  </div>
                  <p class="exp-body">${q.explanation}</p>
                  <div class="exp-ref">Reference: ${q.reference}</div>
                </div>
              ` : ''}

              <!-- Per-Question Study Notes Drawer -->
              ${notePanelOpen ? `
                <div class="note-drawer">
                  <div class="note-drawer-head">
                    <label for="q-note-textarea"><strong>Personal Study Note (${q.id})</strong></label>
                    <button type="button" class="btn btn-navy btn-xs" id="btn-save-note">Save Note</button>
                  </div>
                  <textarea
                    id="q-note-textarea"
                    class="note-textarea"
                    rows="3"
                    placeholder="Write reminders, memory aids, or handbook page references for this question..."
                  >${savedNote}</textarea>
                </div>
              ` : ''}
            </div>

            <!-- Prev / Next Footer Bar -->
            <div class="session-footer-nav">
              <button type="button" class="btn btn-ghost" id="btn-prev-q" ${idx === 0 ? 'disabled' : ''}>
                ${icon('arrowLeft')} Previous
              </button>
              <div class="footer-center-actions">
                <button type="button" class="btn btn-ghost btn-sm" id="btn-abandon-session">Exit Session</button>
              </div>
              ${idx < ses.items.length - 1 ? `
                <button type="button" class="btn btn-navy" id="btn-next-q">
                  Next Question ${icon('arrowRight')}
                </button>
              ` : `
                <button type="button" class="btn btn-gold" id="btn-finish-bottom">
                  ${icon('check')} Finish &amp; View Score
                </button>
              `}
            </div>
          </section>

          <!-- Right: Prepware Question Palette & Session Stats -->
          <aside class="session-sidebar" aria-label="Question Navigator">
            <div class="palette-card">
              <div class="palette-header">
                <h3>Question Palette</h3>
                <span class="palette-count">${liveScore.answered}/${ses.items.length}</span>
              </div>

              <div class="palette-grid">
                ${ses.items.map((item, i) => {
                  const ans = ses.answers[i];
                  const hasAns = Boolean(ans && ans.selectedIndex !== null);
                  const flagged = store.isFlagged(item.id);
                  const hinted = (ses.eliminatedChoices[i] || []).length > 0;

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
                      title="Question ${i + 1}${flagged ? ' (Flagged)' : ''}${hinted ? ' (Hint used)' : ''}"
                    >
                      ${i + 1}
                      ${flagged ? '<span class="pal-flag-dot"></span>' : ''}
                    </button>
                  `;
                }).join('')}
              </div>

              <div class="palette-legend">
                <span><i class="dot dot-current"></i> Current</span>
                ${isStudy ? `
                  <span><i class="dot dot-correct"></i> Correct</span>
                  <span><i class="dot dot-incorrect"></i> Incorrect</span>
                ` : `
                  <span><i class="dot dot-answered"></i> Answered</span>
                `}
                <span><i class="dot dot-flagged"></i> Flagged</span>
              </div>
            </div>

            <div class="session-mini-stats">
              <h4>Session Summary</h4>
              <div class="mini-stat-row">
                <span>Answered</span>
                <strong>${liveScore.answered} / ${ses.items.length}</strong>
              </div>
              ${isStudy ? `
                <div class="mini-stat-row">
                  <span>Correct / Wrong</span>
                  <strong><span class="text-pass">${liveScore.correct}</span> / <span class="text-fail">${liveScore.incorrect}</span></strong>
                </div>
              ` : ''}
              <div class="mini-stat-row">
                <span>Hints Used</span>
                <strong>${ses.hintsUsed}</strong>
              </div>
              <div class="mini-stat-row">
                <span>Retries Used</span>
                <strong>${ses.retriesUsed}</strong>
              </div>
              <div class="mini-stat-row">
                <span>Flagged Items</span>
                <strong>${ses.items.filter((it) => store.isFlagged(it.id)).length}</strong>
              </div>
            </div>
          </aside>
        </div>
      `}
    </div>
  `;

  // Wire up choice clicks
  container.querySelectorAll('[data-choice-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choiceIdx = Number(btn.dataset.choiceIndex);
      const outcome = store.selectAnswer(choiceIdx);
      if (outcome && isStudy) {
        playTone(outcome.isCorrect ? 'correct' : 'incorrect');
      }
    });
  });

  // Hint button
  container.querySelector('#btn-use-hint')?.addEventListener('click', () => {
    const res = store.useHintOnCurrent();
    if (res.ok) {
      playTone('hint');
      showToast(`Hint applied: Incorrect choice ${res.letter} removed.`, 'gold');
    } else if (res.reason) {
      showToast(res.reason, 'warning');
    }
  });

  // Retry question button (toolbar & inline)
  const handleRetry = () => {
    const res = store.retryCurrentQuestion();
    if (res.ok) {
      showToast('Question reset — choose a new answer to update your score.', 'info');
    }
  };
  container.querySelector('#btn-retry-question')?.addEventListener('click', handleRetry);
  container.querySelector('#btn-retry-inline')?.addEventListener('click', handleRetry);

  // Flag question
  container.querySelector('#btn-flag-question')?.addEventListener('click', () => {
    const nowFlagged = store.toggleFlag(q.id);
    showToast(nowFlagged ? `Question ${q.id} flagged for review.` : `Flag removed from ${q.id}.`, 'info');
  });

  // Notes toggle & save
  container.querySelector('#btn-toggle-note')?.addEventListener('click', () => {
    notePanelOpen = !notePanelOpen;
    renderSessionView(container);
  });

  container.querySelector('#btn-save-note')?.addEventListener('click', () => {
    const textarea = container.querySelector('#q-note-textarea');
    if (textarea) {
      store.saveNote(q.id, textarea.value);
      showToast('Study note saved locally.', 'success');
    }
  });

  // Calculator
  container.querySelector('#btn-open-calc')?.addEventListener('click', () => {
    openCalculatorModal();
  });

  // Timer pause/resume
  const togglePause = () => {
    store.toggleTimerPause();
  };
  container.querySelector('#btn-pause-timer')?.addEventListener('click', togglePause);
  container.querySelector('#btn-resume-overlay')?.addEventListener('click', togglePause);

  // Navigation
  container.querySelector('#btn-prev-q')?.addEventListener('click', () => {
    store.goToQuestion(idx - 1);
  });
  container.querySelector('#btn-next-q')?.addEventListener('click', () => {
    store.goToQuestion(idx + 1);
  });

  container.querySelectorAll('[data-jump-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.goToQuestion(Number(btn.dataset.jumpIndex));
    });
  });

  // Finish & Grade
  const handleFinish = () => {
    const unanswered = ses.items.length - liveScore.answered;
    if (unanswered > 0) {
      const proceed = window.confirm(
        `You still have ${unanswered} unanswered question${unanswered === 1 ? '' : 's'}. Finish and grade this session now?`
      );
      if (!proceed) return;
    }
    store.finishSession('submitted');
  };
  container.querySelector('#btn-finish-session')?.addEventListener('click', handleFinish);
  container.querySelector('#btn-finish-bottom')?.addEventListener('click', handleFinish);

  // Abandon
  container.querySelector('#btn-abandon-session')?.addEventListener('click', () => {
    const ok = window.confirm('Exit this session without generating a final exam score report?');
    if (ok) store.abandonSession();
  });
}

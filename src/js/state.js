import { DEFAULT_QUESTIONS } from '../data/questions/index.js';
import { SUBJECTS, getSubjectById } from '../data/subjects.js';
import { loadPersistedData, savePersistedData } from './storage.js';
import { SessionTimer } from './timer.js';

export const DEFAULT_PREFERENCES = {
  passingScore: 70,
  instantFeedbackInStudy: true,
  showReferences: true,
  shuffleQuestions: false,
  shuffleChoices: false,
  allowHintInExam: true,
  allowRetryInStudy: true,
  defaultTimerPreset: 'official', // 'official' | 'proportional'
  soundEffects: true,
};

function createEmptyStore() {
  return {
    customQuestions: [],
    deletedDefaultIds: [],
    flaggedIds: [],
    notesById: {},
    questionStats: {}, // { [qId]: { attempts, correct, lastCorrect, missed } }
    history: [], // completed session summaries
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

class AppStore {
  constructor() {
    this.data = createEmptyStore();
    this.currentView = 'home';
    this.activeSession = null;
    this.lastResult = null;
    this.timer = null;
    this.listeners = new Set();
    this.timerListeners = new Set();
  }

  async init() {
    const loaded = await loadPersistedData();
    if (loaded) {
      this.data = {
        ...createEmptyStore(),
        ...loaded,
        preferences: {
          ...DEFAULT_PREFERENCES,
          ...(loaded.preferences || {}),
        },
      };
    }
    this.notify();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  subscribeTimer(fn) {
    this.timerListeners.add(fn);
    return () => this.timerListeners.delete(fn);
  }

  notify() {
    this.listeners.forEach((fn) => fn(this));
  }

  notifyTimer(snapshot) {
    this.timerListeners.forEach((fn) => fn(snapshot));
  }

  persist() {
    savePersistedData(this.data);
  }

  setView(view) {
    this.currentView = view;
    this.notify();
  }

  getAllQuestions() {
    const deleted = new Set(this.data.deletedDefaultIds || []);
    const base = DEFAULT_QUESTIONS.filter((q) => !deleted.has(q.id));
    return [...base, ...(this.data.customQuestions || [])];
  }

  getQuestionsBySubject(subjectId) {
    return this.getAllQuestions().filter((q) => q.subjectId === subjectId);
  }

  getQuestionById(id) {
    return this.getAllQuestions().find((q) => q.id === id) || null;
  }

  isFlagged(questionId) {
    return this.data.flaggedIds.includes(questionId);
  }

  toggleFlag(questionId) {
    const idx = this.data.flaggedIds.indexOf(questionId);
    if (idx >= 0) {
      this.data.flaggedIds.splice(idx, 1);
    } else {
      this.data.flaggedIds.push(questionId);
    }
    this.persist();
    this.notify();
    return idx < 0;
  }

  getNote(questionId) {
    return this.data.notesById[questionId] || '';
  }

  saveNote(questionId, text) {
    const cleaned = (text || '').trim();
    if (cleaned) {
      this.data.notesById[questionId] = cleaned;
    } else {
      delete this.data.notesById[questionId];
    }
    this.persist();
    this.notify();
  }

  updatePreferences(partial) {
    this.data.preferences = {
      ...this.data.preferences,
      ...partial,
    };
    this.persist();
    this.notify();
  }

  addCustomQuestion(question) {
    const id = question.id || `USR-${Date.now().toString(36).toUpperCase()}`;
    const entry = {
      id,
      subjectId: question.subjectId,
      topic: question.topic || 'General Topic',
      reference: question.reference || 'User Question Bank',
      question: question.question.trim(),
      choices: question.choices.map((c) => c.trim()),
      correctIndex: Number(question.correctIndex),
      explanation: (question.explanation || 'No explanation provided.').trim(),
      isCustom: true,
    };
    this.data.customQuestions.push(entry);
    this.persist();
    this.notify();
    return entry;
  }

  deleteQuestion(questionId) {
    const customIdx = this.data.customQuestions.findIndex((q) => q.id === questionId);
    if (customIdx >= 0) {
      this.data.customQuestions.splice(customIdx, 1);
    } else if (!this.data.deletedDefaultIds.includes(questionId)) {
      this.data.deletedDefaultIds.push(questionId);
    }
    this.persist();
    this.notify();
  }

  importQuestions(importedList) {
    const existingIds = new Set(this.getAllQuestions().map((q) => q.id));
    const validSubjects = new Set(SUBJECTS.map((s) => s.id));
    let added = 0;

    for (const item of importedList) {
      if (
        !item ||
        !validSubjects.has(item.subjectId) ||
        !item.question ||
        !Array.isArray(item.choices) ||
        item.choices.length < 2 ||
        typeof item.correctIndex !== 'number'
      ) {
        continue;
      }
      let id = item.id && !existingIds.has(item.id)
        ? String(item.id)
        : `IMP-${Date.now().toString(36).toUpperCase()}-${added + 1}`;
      existingIds.add(id);
      this.data.customQuestions.push({
        id,
        subjectId: item.subjectId,
        topic: item.topic || 'Imported Topic',
        reference: item.reference || 'Imported Reference',
        question: String(item.question).trim(),
        choices: item.choices.map((c) => String(c).trim()),
        correctIndex: Math.min(Math.max(0, Math.floor(item.correctIndex)), item.choices.length - 1),
        explanation: String(item.explanation || 'No explanation provided.').trim(),
        isCustom: true,
      });
      added += 1;
    }

    if (added > 0) {
      this.persist();
      this.notify();
    }
    return added;
  }

  resetAllProgress() {
    this.data.questionStats = {};
    this.data.history = [];
    this.data.flaggedIds = [];
    this.lastResult = null;
    this.persist();
    this.notify();
  }

  restoreDefaultQuestions() {
    this.data.deletedDefaultIds = [];
    this.persist();
    this.notify();
  }

  getSubjectPerformance(subjectId) {
    const subjectQs = this.getQuestionsBySubject(subjectId);
    const qIds = new Set(subjectQs.map((q) => q.id));

    let attempted = 0;
    let correctLast = 0;
    let missedCount = 0;
    let flaggedCount = 0;

    for (const q of subjectQs) {
      if (this.isFlagged(q.id)) flaggedCount += 1;
      const st = this.data.questionStats[q.id];
      if (st && st.attempts > 0) {
        attempted += 1;
        if (st.lastCorrect) correctLast += 1;
        if (st.missed) missedCount += 1;
      }
    }

    const relevantHistory = this.data.history.filter(
      (h) => h.subjectIds && h.subjectIds.includes(subjectId)
    );
    const latestRun = relevantHistory[0] || null;
    let bestScore = null;
    for (const run of relevantHistory) {
      const subBreakdown = run.subjectBreakdown?.find((b) => b.subjectId === subjectId);
      const sc = subBreakdown ? subBreakdown.percentage : run.percentage;
      if (bestScore === null || sc > bestScore) bestScore = sc;
    }

    const latestScore = latestRun
      ? (latestRun.subjectBreakdown?.find((b) => b.subjectId === subjectId)?.percentage ?? latestRun.percentage)
      : null;

    const accuracy = attempted > 0 ? Math.round((correctLast / attempted) * 100) : null;

    return {
      totalAvailable: subjectQs.length,
      attempted,
      correctLast,
      missedCount,
      flaggedCount,
      accuracy,
      latestScore,
      bestScore,
      sessionsCount: relevantHistory.length,
      qIds,
    };
  }

  getOverallStats() {
    const allQs = this.getAllQuestions();
    let totalAttempted = 0;
    let totalCorrectLast = 0;
    let totalMissed = 0;

    for (const q of allQs) {
      const st = this.data.questionStats[q.id];
      if (st && st.attempts > 0) {
        totalAttempted += 1;
        if (st.lastCorrect) totalCorrectLast += 1;
        if (st.missed) totalMissed += 1;
      }
    }

    const overallAccuracy = totalAttempted > 0
      ? Math.round((totalCorrectLast / totalAttempted) * 100)
      : null;

    const passedExams = this.data.history.filter((h) => h.passed).length;

    return {
      totalBank: allQs.length,
      totalAttempted,
      totalMissed,
      totalFlagged: this.data.flaggedIds.length,
      overallAccuracy,
      totalSessions: this.data.history.length,
      passedExams,
    };
  }

  // --- SESSION LIFECYCLE ---

  startSession({
    mode = 'study', // 'study' | 'exam'
    subjectIds = [],
    filter = 'all', // 'all' | 'missed' | 'flagged' | 'unseen'
    timeMinutes = null,
    questionIds = null,
    title = null,
  }) {
    this.stopActiveTimer();

    let pool = [];
    if (Array.isArray(questionIds) && questionIds.length > 0) {
      const idSet = new Set(questionIds);
      pool = this.getAllQuestions().filter((q) => idSet.has(q.id));
    } else {
      const subSet = new Set(subjectIds);
      pool = this.getAllQuestions().filter((q) => subSet.has(q.subjectId));
      if (filter === 'missed') {
        pool = pool.filter((q) => this.data.questionStats[q.id]?.missed);
      } else if (filter === 'flagged') {
        pool = pool.filter((q) => this.isFlagged(q.id));
      } else if (filter === 'unseen') {
        pool = pool.filter((q) => !this.data.questionStats[q.id]?.attempts);
      }
    }

    if (pool.length === 0) {
      return { ok: false, error: 'No questions matched the selected filter.' };
    }

    if (this.data.preferences.shuffleQuestions) {
      pool = shuffleArray(pool);
    }

    // Prepare session question instances (optionally shuffling choices while tracking correct index)
    const items = pool.map((q) => {
      let choiceEntries = q.choices.map((text, idx) => ({
        text,
        isCorrect: idx === q.correctIndex,
      }));
      if (this.data.preferences.shuffleChoices) {
        choiceEntries = shuffleArray(choiceEntries);
      }
      const correctIndex = choiceEntries.findIndex((c) => c.isCorrect);
      return {
        ...q,
        choices: choiceEntries.map((c) => c.text),
        correctIndex,
      };
    });

    const resolvedSubjectIds = [...new Set(items.map((q) => q.subjectId))];

    // Compute default time allocation if not explicitly provided
    let computedMinutes = timeMinutes;
    if (computedMinutes === null || computedMinutes === undefined) {
      computedMinutes = resolvedSubjectIds.reduce((sum, sid) => {
        const sub = getSubjectById(sid);
        return sum + (sub ? sub.officialTimeMinutes : 60);
      }, 0);
    }

    const totalSeconds = Math.max(0, Math.round(computedMinutes * 60));

    let sessionTitle = title;
    if (!sessionTitle) {
      if (resolvedSubjectIds.length === 1) {
        sessionTitle = getSubjectById(resolvedSubjectIds[0])?.name || 'AMT Session';
      } else if (resolvedSubjectIds.length === SUBJECTS.length) {
        sessionTitle = 'Full AMT Comprehensive Review';
      } else {
        sessionTitle = `Multi-Subject (${resolvedSubjectIds.length} Subjects)`;
      }
    }

    this.activeSession = {
      id: `SES-${Date.now()}`,
      mode,
      title: sessionTitle,
      subjectIds: resolvedSubjectIds,
      filter,
      startedAt: new Date().toISOString(),
      timeLimitSeconds: totalSeconds,
      items,
      currentIndex: 0,
      // Per-question state map keyed by item index
      answers: {}, // { [idx]: { selectedIndex, isCorrect, attempts, retried } }
      eliminatedChoices: {}, // { [idx]: number[] } — tracks choices eliminated by Hint
      hintsUsed: 0,
      retriesUsed: 0,
      finished: false,
      timerSnapshot: {
        totalSeconds,
        remainingSeconds: totalSeconds,
        elapsedSeconds: 0,
        paused: false,
        urgency: 'normal',
      },
    };

    this.timer = new SessionTimer({
      totalSeconds,
      onTick: (snap) => {
        if (this.activeSession) {
          this.activeSession.timerSnapshot = snap;
          this.notifyTimer(snap);
        }
      },
      onExpire: () => {
        if (this.activeSession && !this.activeSession.finished) {
          this.finishSession('timeout');
        }
      },
    });
    this.timer.start();

    this.currentView = 'session';
    this.notify();
    return { ok: true };
  }

  stopActiveTimer() {
    if (this.timer) {
      this.timer.stop();
      this.timer = null;
    }
  }

  toggleTimerPause() {
    if (!this.timer || !this.activeSession) return false;
    const paused = this.timer.togglePause();
    this.activeSession.timerSnapshot = this.timer.getSnapshot();
    this.notify();
    return paused;
  }

  goToQuestion(index) {
    if (!this.activeSession) return;
    const max = this.activeSession.items.length - 1;
    this.activeSession.currentIndex = Math.max(0, Math.min(max, index));
    this.notify();
  }

  selectAnswer(choiceIndex) {
    const ses = this.activeSession;
    if (!ses || ses.finished) return null;
    const idx = ses.currentIndex;
    const q = ses.items[idx];

    // Prevent clicking an eliminated choice
    const eliminated = ses.eliminatedChoices[idx] || [];
    if (eliminated.includes(choiceIndex)) return null;

    // In study mode, once answered, lock until user explicitly clicks Retry
    const prevAnswer = ses.answers[idx];
    if (ses.mode === 'study' && prevAnswer && prevAnswer.selectedIndex !== null) {
      return null;
    }

    const isCorrect = choiceIndex === q.correctIndex;
    const priorAttempts = prevAnswer ? prevAnswer.attempts : 0;

    ses.answers[idx] = {
      selectedIndex: choiceIndex,
      isCorrect,
      attempts: priorAttempts + 1,
      retried: prevAnswer ? prevAnswer.retried : false,
    };

    // Update persistent question statistics immediately in study mode (exam updates on finish)
    if (ses.mode === 'study') {
      this._recordQuestionStat(q.id, isCorrect);
      this.persist();
    }

    this.notify();
    return { isCorrect, q };
  }

  /**
   * Hint Feature: Removes 1 incorrect answer choice from the current question.
   */
  useHintOnCurrent() {
    const ses = this.activeSession;
    if (!ses || ses.finished) return { ok: false, reason: 'No active session.' };

    if (ses.mode === 'exam' && !this.data.preferences.allowHintInExam) {
      return { ok: false, reason: 'Hints are disabled for Practice Exam mode in Preferences.' };
    }

    const idx = ses.currentIndex;
    const q = ses.items[idx];
    const currentAns = ses.answers[idx];

    if (ses.mode === 'study' && currentAns && currentAns.selectedIndex !== null) {
      return { ok: false, reason: 'Answer already submitted. Click Retry Question to try again.' };
    }

    const eliminated = ses.eliminatedChoices[idx] || [];

    // Limit to removing 1 incorrect answer per question (classic 1-wrong-removed hint)
    if (eliminated.length >= 1) {
      return { ok: false, reason: 'Hint already used on this question (1 incorrect option removed).' };
    }

    const wrongIndices = q.choices
      .map((_, i) => i)
      .filter((i) => i !== q.correctIndex && !eliminated.includes(i));

    if (wrongIndices.length === 0) {
      return { ok: false, reason: 'No incorrect choices left to eliminate.' };
    }

    // If user already selected a wrong answer in exam mode, avoid eliminating their currently selected option if another exists
    let candidates = wrongIndices;
    if (currentAns && currentAns.selectedIndex !== null && wrongIndices.length > 1) {
      candidates = wrongIndices.filter((i) => i !== currentAns.selectedIndex);
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    ses.eliminatedChoices[idx] = [...eliminated, picked];
    ses.hintsUsed += 1;

    // If somehow the selected choice was eliminated, clear selection
    if (currentAns && currentAns.selectedIndex === picked) {
      ses.answers[idx].selectedIndex = null;
    }

    this.notify();
    return {
      ok: true,
      eliminatedIndex: picked,
      letter: String.fromCharCode(65 + picked),
    };
  }

  /**
   * Retry Feature (Per-Question): Resets current question attempt so the user can try again
   * and dynamically updates the live score.
   */
  retryCurrentQuestion() {
    const ses = this.activeSession;
    if (!ses || ses.finished) return { ok: false };

    const idx = ses.currentIndex;
    const prev = ses.answers[idx];
    if (!prev || prev.selectedIndex === null) {
      return { ok: false, reason: 'Answer the question first before retrying.' };
    }

    ses.answers[idx] = {
      selectedIndex: null,
      isCorrect: false,
      attempts: prev.attempts,
      retried: true,
    };
    ses.retriesUsed += 1;
    this.notify();
    return { ok: true };
  }

  getLiveScore() {
    const ses = this.activeSession;
    if (!ses) return { answered: 0, correct: 0, incorrect: 0, total: 0, percentage: 0 };

    const total = ses.items.length;
    let answered = 0;
    let correct = 0;
    let incorrect = 0;

    for (let i = 0; i < total; i += 1) {
      const a = ses.answers[i];
      if (a && a.selectedIndex !== null) {
        answered += 1;
        if (a.isCorrect) correct += 1;
        else incorrect += 1;
      }
    }

    const percentage = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const totalPercentage = total > 0 ? Math.round((correct / total) * 100) : 0;

    return { answered, correct, incorrect, total, percentage, totalPercentage };
  }

  finishSession(reason = 'submitted') {
    const ses = this.activeSession;
    if (!ses || ses.finished) return null;

    this.stopActiveTimer();
    ses.finished = true;

    const total = ses.items.length;
    let correct = 0;
    let answered = 0;

    const subjectMap = new Map();
    const details = ses.items.map((q, idx) => {
      const ans = ses.answers[idx];
      const selectedIndex = ans ? ans.selectedIndex : null;
      const isCorrect = selectedIndex !== null && selectedIndex === q.correctIndex;

      if (selectedIndex !== null) answered += 1;
      if (isCorrect) correct += 1;

      this._recordQuestionStat(q.id, isCorrect);

      if (!subjectMap.has(q.subjectId)) {
        const sub = getSubjectById(q.subjectId);
        subjectMap.set(q.subjectId, {
          subjectId: q.subjectId,
          subjectName: sub ? sub.name : q.subjectId,
          shortName: sub ? sub.shortName : q.subjectId,
          correct: 0,
          total: 0,
        });
      }
      const entry = subjectMap.get(q.subjectId);
      entry.total += 1;
      if (isCorrect) entry.correct += 1;

      return {
        questionId: q.id,
        subjectId: q.subjectId,
        topic: q.topic,
        reference: q.reference,
        question: q.question,
        choices: q.choices,
        correctIndex: q.correctIndex,
        selectedIndex,
        isCorrect,
        explanation: q.explanation,
        hintUsed: Boolean((ses.eliminatedChoices[idx] || []).length),
        retried: Boolean(ans?.retried),
      };
    });

    const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
    const passingScore = this.data.preferences.passingScore || 70;
    const passed = percentage >= passingScore;

    const subjectBreakdown = Array.from(subjectMap.values()).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
    }));

    const result = {
      id: ses.id,
      completedAt: new Date().toISOString(),
      mode: ses.mode,
      title: ses.title,
      subjectIds: ses.subjectIds,
      filter: ses.filter,
      reason,
      total,
      answered,
      correct,
      incorrect: total - correct,
      percentage,
      passingScore,
      passed,
      timeLimitSeconds: ses.timeLimitSeconds,
      timeUsedSeconds: ses.timerSnapshot.elapsedSeconds,
      hintsUsed: ses.hintsUsed,
      retriesUsed: ses.retriesUsed,
      subjectBreakdown,
      details,
    };

    this.data.history.unshift(result);
    if (this.data.history.length > 100) {
      this.data.history = this.data.history.slice(0, 100);
    }

    this.lastResult = result;
    this.activeSession = null;
    this.persist();
    this.currentView = 'results';
    this.notify();
    return result;
  }

  abandonSession() {
    this.stopActiveTimer();
    this.activeSession = null;
    this.currentView = 'home';
    this.notify();
  }

  viewHistoryResult(resultId) {
    const found = this.data.history.find((h) => h.id === resultId);
    if (found) {
      this.lastResult = found;
      this.currentView = 'results';
      this.notify();
    }
  }

  _recordQuestionStat(questionId, isCorrect) {
    const existing = this.data.questionStats[questionId] || {
      attempts: 0,
      correct: 0,
      lastCorrect: false,
      missed: false,
    };
    existing.attempts += 1;
    if (isCorrect) existing.correct += 1;
    existing.lastCorrect = Boolean(isCorrect);
    existing.missed = !isCorrect;
    this.data.questionStats[questionId] = existing;
  }
}

export const store = new AppStore();

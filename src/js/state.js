import { DEFAULT_QUESTIONS } from '../data/questions/index.js';
import { SUBJECTS, getSubjectById } from '../data/subjects.js';
import { loadPersistedData, savePersistedData } from './storage.js';
import { SessionTimer } from './timer.js';

export const DEFAULT_PREFERENCES = {
  passingScore: 70,
  instantFeedbackInStudy: true,
  showReferences: true,
  shuffleQuestions: true,
  shuffleChoices: false,
  allowHintInExam: true,
  allowRetryInStudy: true,
  requeueMissedInStudy: true,
  defaultTimerPreset: 'official', // 'official' | 'proportional'
  soundEffects: true,
};

// Leitner Spaced Repetition intervals in hours per mastery box (1..4)
const BOX_INTERVAL_HOURS = {
  1: 0,       // Immediate / same-day reinforcement
  2: 24,      // 1 day
  3: 72,      // 3 days
  4: 168,     // 7 days (Mastered)
};

function todayDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createEmptyStore() {
  return {
    customQuestions: [],
    deletedDefaultIds: [],
    flaggedIds: [],
    notesById: {},
    questionStats: {},
    history: [],
    studyActivity: {},
    savedSession: null, // Unfinished session snapshot for Save & Resume (AE Reviewer feature)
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
    this.selectedBankSubject = 'powerplant';
    this.activeSession = null;
    this.lastResult = null;
    this.timer = null;
    this.listeners = new Set();
    this.timerListeners = new Set();
  }

  async init() {
    const loaded = await loadPersistedData();
    if (loaded && typeof loaded === 'object') {
      this.data = {
        ...createEmptyStore(),
        ...loaded,
        studyActivity: loaded.studyActivity || {},
        savedSession: loaded.savedSession || null,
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

  openBankForSubject(subjectId) {
    if (subjectId && getSubjectById(subjectId)) {
      this.selectedBankSubject = subjectId;
    }
    this.currentView = 'bank';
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

  getTopicsBySubject(subjectId) {
    const set = new Set();
    for (const q of this.getQuestionsBySubject(subjectId)) {
      if (q.topic) set.add(q.topic);
    }
    return Array.from(set).sort();
  }

  getQuestionById(id) {
    return this.getAllQuestions().find((q) => q.id === id) || null;
  }

  getQuestionBox(questionId) {
    const st = this.data.questionStats[questionId];
    if (!st || !st.attempts) return 0;
    if (typeof st.box === 'number') return st.box;
    return st.lastCorrect ? 2 : 1;
  }

  isDueForReview(questionId, now = Date.now()) {
    const st = this.data.questionStats[questionId];
    if (!st || !st.attempts) return false;
    const box = this.getQuestionBox(questionId);
    if (box <= 1 || st.missed) return true;
    return Boolean(st.nextReviewAt && st.nextReviewAt <= now);
  }

  isFlagged(questionId) {
    return this.data.flaggedIds.includes(questionId);
  }

  toggleFlag(questionId) {
    const idx = this.data.flaggedIds.indexOf(questionId);
    if (idx >= 0) this.data.flaggedIds.splice(idx, 1);
    else this.data.flaggedIds.push(questionId);
    this.persist();
    this.notify();
    return idx < 0;
  }

  getNote(questionId) {
    return this.data.notesById[questionId] || '';
  }

  saveNote(questionId, text) {
    const cleaned = (text || '').trim();
    if (cleaned) this.data.notesById[questionId] = cleaned;
    else delete this.data.notesById[questionId];
    this.persist();
    this.notify();
  }

  updatePreferences(partial) {
    this.data.preferences = { ...this.data.preferences, ...partial };
    this.persist();
    this.notify();
  }

  addCustomQuestion(question) {
    const id = question.id || `USR-${Date.now().toString(36).toUpperCase()}`;
    const entry = {
      id,
      subjectId: question.subjectId,
      topic: (question.topic || 'General').trim(),
      reference: (question.reference || '').trim(),
      question: question.question.trim(),
      choices: question.choices.map((c) => c.trim()).filter(Boolean),
      correctIndex: Number(question.correctIndex),
      explanation: (question.explanation || '').trim(),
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

  clearSubjectQuestions(subjectId) {
    this.data.customQuestions = this.data.customQuestions.filter((q) => q.subjectId !== subjectId);
    const deletedSet = new Set(this.data.deletedDefaultIds || []);
    for (const q of DEFAULT_QUESTIONS) {
      if (q.subjectId === subjectId) deletedSet.add(q.id);
    }
    this.data.deletedDefaultIds = Array.from(deletedSet);
    this.persist();
    this.notify();
  }

  importQuestions(importedList, { replaceSubjects = false } = {}) {
    const validSubjects = new Set(SUBJECTS.map((s) => s.id));
    const cleanedItems = importedList.filter(
      (item) =>
        item &&
        validSubjects.has(item.subjectId) &&
        item.question &&
        Array.isArray(item.choices) &&
        item.choices.length >= 2 &&
        typeof item.correctIndex === 'number'
    );

    if (cleanedItems.length === 0) return { added: 0, affectedSubjects: [] };

    const affectedSet = new Set(cleanedItems.map((i) => i.subjectId));

    if (replaceSubjects) {
      this.data.customQuestions = this.data.customQuestions.filter(
        (q) => !affectedSet.has(q.subjectId)
      );
      const deletedSet = new Set(this.data.deletedDefaultIds || []);
      for (const q of DEFAULT_QUESTIONS) {
        if (affectedSet.has(q.subjectId)) deletedSet.add(q.id);
      }
      this.data.deletedDefaultIds = Array.from(deletedSet);
    }

    const existingIds = new Set(this.getAllQuestions().map((q) => q.id));
    let added = 0;

    for (const item of cleanedItems) {
      const id =
        item.id && !existingIds.has(String(item.id))
          ? String(item.id)
          : `IMP-${Date.now().toString(36).toUpperCase()}-${added + 1}`;
      existingIds.add(id);

      this.data.customQuestions.push({
        id,
        subjectId: item.subjectId,
        topic: String(item.topic || 'General').trim(),
        reference: String(item.reference || '').trim(),
        question: String(item.question).trim(),
        choices: item.choices.map((c) => String(c).trim()).filter(Boolean),
        correctIndex: Math.min(Math.max(0, Math.floor(item.correctIndex)), item.choices.length - 1),
        explanation: String(item.explanation || '').trim(),
        isCustom: true,
      });
      added += 1;
    }

    if (added > 0) {
      this.persist();
      this.notify();
    }
    return { added, affectedSubjects: Array.from(affectedSet) };
  }

  // --- PROGRESS BACKUP & RESTORE (Adapted from AE Reviewer) ---

  buildProgressBackup() {
    return {
      schema: 'amt-reviewer-progress-backup',
      version: '1.2.0',
      exportedAt: new Date().toISOString(),
      flaggedIds: this.data.flaggedIds || [],
      notesById: this.data.notesById || {},
      questionStats: this.data.questionStats || {},
      history: this.data.history || [],
      studyActivity: this.data.studyActivity || {},
      savedSession: this.data.savedSession || null,
      preferences: this.data.preferences || { ...DEFAULT_PREFERENCES },
    };
  }

  restoreProgressBackup(payload) {
    if (!payload || typeof payload !== 'object' || payload.schema !== 'amt-reviewer-progress-backup') {
      return { ok: false, error: 'Invalid progress backup file.' };
    }
    this.data.flaggedIds = Array.isArray(payload.flaggedIds) ? payload.flaggedIds.map(String) : [];
    this.data.notesById = payload.notesById && typeof payload.notesById === 'object' ? payload.notesById : {};
    this.data.questionStats = payload.questionStats && typeof payload.questionStats === 'object' ? payload.questionStats : {};
    this.data.history = Array.isArray(payload.history) ? payload.history.slice(0, 100) : [];
    this.data.studyActivity = payload.studyActivity && typeof payload.studyActivity === 'object' ? payload.studyActivity : {};
    this.data.savedSession = payload.savedSession && typeof payload.savedSession === 'object' ? payload.savedSession : null;
    if (payload.preferences && typeof payload.preferences === 'object') {
      this.data.preferences = { ...DEFAULT_PREFERENCES, ...payload.preferences };
    }
    this.persist();
    this.notify();
    return {
      ok: true,
      sessions: this.data.history.length,
      trackedItems: Object.keys(this.data.questionStats).length,
    };
  }

  resetAllProgress() {
    this.data.questionStats = {};
    this.data.history = [];
    this.data.flaggedIds = [];
    this.data.studyActivity = {};
    this.data.savedSession = null;
    this.lastResult = null;
    this.persist();
    this.notify();
  }

  restoreDefaultQuestions() {
    this.data.deletedDefaultIds = [];
    this.persist();
    this.notify();
  }

  // --- MEMORY RETENTION & ANALYTICS ---

  getStudyStreak() {
    const activity = this.data.studyActivity || {};
    const today = todayDateKey();
    const todayCount = activity[today] || 0;
    const activeDays = Object.values(activity).filter((v) => v > 0).length;

    let streak = 0;
    const cursor = new Date();
    if (todayCount === 0) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      if (activity[key] && activity[key] > 0) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return { streak, todayCount, activeDays };
  }

  getMemoryBreakdown(questionList) {
    const now = Date.now();
    let unseen = 0;
    let weak = 0;
    let learning = 0;
    let mastered = 0;
    let due = 0;

    for (const q of questionList) {
      const box = this.getQuestionBox(q.id);
      if (box === 0) unseen += 1;
      else if (box === 1) weak += 1;
      else if (box === 2 || box === 3) learning += 1;
      else mastered += 1;

      if (this.isDueForReview(q.id, now)) due += 1;
    }

    return { total: questionList.length, unseen, weak, learning, mastered, due };
  }

  getTopicRetentionStats(subjectId) {
    const qs = this.getQuestionsBySubject(subjectId);
    const map = new Map();
    for (const q of qs) {
      const tp = q.topic || 'General';
      if (!map.has(tp)) map.set(tp, []);
      map.get(tp).push(q);
    }
    return Array.from(map.entries())
      .map(([topic, list]) => {
        const mem = this.getMemoryBreakdown(list);
        const retentionPct = mem.total > 0
          ? Math.round(((mem.mastered + mem.learning * 0.5) / mem.total) * 100)
          : 0;
        return { topic, ...mem, retentionPct };
      })
      .sort((a, b) => b.weak - a.weak || b.due - a.due || a.retentionPct - b.retentionPct);
  }

  getSubjectPerformance(subjectId) {
    const subjectQs = this.getQuestionsBySubject(subjectId);
    const memory = this.getMemoryBreakdown(subjectQs);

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
      memory,
    };
  }

  getOverallStats() {
    const allQs = this.getAllQuestions();
    const memory = this.getMemoryBreakdown(allQs);
    const { streak, todayCount, activeDays } = this.getStudyStreak();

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
    const populatedSubjects = SUBJECTS.filter((s) => this.getQuestionsBySubject(s.id).length > 0).length;

    return {
      totalBank: allQs.length,
      populatedSubjects,
      totalAttempted,
      totalMissed,
      totalFlagged: this.data.flaggedIds.length,
      overallAccuracy,
      totalSessions: this.data.history.length,
      passedExams,
      memory,
      streak,
      todayCount,
      activeDays,
    };
  }

  // --- ADAPTIVE SELECTION (Prioritizes Weak -> Due -> Unseen spread across topics) ---

  _selectAdaptive(pool, limit) {
    const now = Date.now();
    const weak = shuffleArray(pool.filter((q) => this.getQuestionBox(q.id) === 1));
    const due = shuffleArray(
      pool.filter((q) => this.getQuestionBox(q.id) >= 2 && this.isDueForReview(q.id, now))
    );
    const unseen = shuffleArray(pool.filter((q) => this.getQuestionBox(q.id) === 0));
    const rest = shuffleArray(
      pool.filter((q) => this.getQuestionBox(q.id) >= 2 && !this.isDueForReview(q.id, now))
    );
    const ordered = [...weak, ...due, ...unseen, ...rest];
    return limit && limit > 0 ? ordered.slice(0, limit) : ordered;
  }

  startSmartReviewSession({ subjectId = null, targetCount = 20 } = {}) {
    const pool = subjectId ? this.getQuestionsBySubject(subjectId) : this.getAllQuestions();
    if (pool.length === 0) {
      return { ok: false, error: 'No questions loaded yet. Upload a dataset in Question Bank first.' };
    }

    const prioritized = this._selectAdaptive(pool, targetCount);
    const sub = subjectId ? getSubjectById(subjectId) : null;

    return this.startSession({
      mode: 'study',
      subjectIds: subjectId ? [subjectId] : [...new Set(prioritized.map((q) => q.subjectId))],
      questionIds: prioritized.map((q) => q.id),
      timeMinutes: 0,
      title: sub ? `Smart Recall — ${sub.name}` : 'Smart Spaced-Repetition Recall',
      isSmartReview: true,
    });
  }

  // --- SESSION LIFECYCLE + SAVE & RESUME ---

  startSession({
    mode = 'study',
    subjectIds = [],
    filter = 'all',
    topicFilter = 'all',
    selectionMode = 'adaptive', // 'adaptive' | 'random' | 'sequential'
    questionLimit = null,
    timeMinutes = null,
    questionIds = null,
    title = null,
    isSmartReview = false,
  }) {
    this.stopActiveTimer();

    let pool = [];
    if (Array.isArray(questionIds) && questionIds.length > 0) {
      const byId = new Map(this.getAllQuestions().map((q) => [q.id, q]));
      pool = questionIds.map((id) => byId.get(id)).filter(Boolean);
    } else {
      const subSet = new Set(subjectIds);
      pool = this.getAllQuestions().filter((q) => subSet.has(q.subjectId));
      if (topicFilter && topicFilter !== 'all') {
        pool = pool.filter((q) => q.topic === topicFilter);
      }
      if (filter === 'due') {
        pool = pool.filter((q) => this.isDueForReview(q.id));
      } else if (filter === 'missed') {
        pool = pool.filter((q) => this.data.questionStats[q.id]?.missed);
      } else if (filter === 'flagged') {
        pool = pool.filter((q) => this.isFlagged(q.id));
      } else if (filter === 'unseen') {
        pool = pool.filter((q) => !this.data.questionStats[q.id]?.attempts);
      }
    }

    if (pool.length === 0) {
      return { ok: false, error: 'No questions matched this selection.' };
    }

    const limitNum = questionLimit && Number(questionLimit) > 0 ? Number(questionLimit) : null;

    if (!isSmartReview) {
      if (selectionMode === 'adaptive') {
        pool = this._selectAdaptive(pool, limitNum);
      } else if (selectionMode === 'random' || (mode === 'exam' && limitNum && pool.length > limitNum)) {
        pool = shuffleArray(pool);
        if (limitNum) pool = pool.slice(0, limitNum);
      } else {
        if (this.data.preferences.shuffleQuestions && selectionMode !== 'sequential') {
          pool = shuffleArray(pool);
        }
        if (limitNum) pool = pool.slice(0, limitNum);
      }
    }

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
        isRequeued: false,
      };
    });

    const resolvedSubjectIds = [...new Set(items.map((q) => q.subjectId))];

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
        const baseName = getSubjectById(resolvedSubjectIds[0])?.name || 'AMT Session';
        sessionTitle = topicFilter && topicFilter !== 'all' ? `${baseName} · ${topicFilter}` : baseName;
      } else if (resolvedSubjectIds.length === SUBJECTS.length) {
        sessionTitle = 'Full AMT Review';
      } else {
        sessionTitle = `${resolvedSubjectIds.length} Subjects`;
      }
    }

    this.activeSession = {
      id: `SES-${Date.now()}`,
      mode,
      isSmartReview,
      title: sessionTitle,
      subjectIds: resolvedSubjectIds,
      filter,
      startedAt: new Date().toISOString(),
      timeLimitSeconds: totalSeconds,
      items,
      currentIndex: 0,
      answers: {},
      eliminatedChoices: {},
      confidenceRatings: {},
      requeuedIds: new Set(),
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

    this._startSessionTimer(totalSeconds, 0);
    this._saveSessionSnapshot();
    this.currentView = 'session';
    this.notify();
    return { ok: true };
  }

  _startSessionTimer(remainingSeconds, elapsedOffset = 0) {
    this.stopActiveTimer();
    this.timer = new SessionTimer({
      totalSeconds: remainingSeconds,
      onTick: (snap) => {
        if (this.activeSession) {
          this.activeSession.timerSnapshot = {
            ...snap,
            totalSeconds: this.activeSession.timeLimitSeconds,
            elapsedSeconds: elapsedOffset + snap.elapsedSeconds,
          };
          this.notifyTimer(this.activeSession.timerSnapshot);
        }
      },
      onExpire: () => {
        if (this.activeSession && !this.activeSession.finished) {
          this.finishSession('timeout');
        }
      },
    });
    this.timer.start();
  }

  _saveSessionSnapshot() {
    const ses = this.activeSession;
    if (!ses || ses.finished) return;
    this.data.savedSession = {
      id: ses.id,
      mode: ses.mode,
      isSmartReview: ses.isSmartReview,
      title: ses.title,
      subjectIds: ses.subjectIds,
      filter: ses.filter,
      startedAt: ses.startedAt,
      savedAt: new Date().toISOString(),
      timeLimitSeconds: ses.timeLimitSeconds,
      items: ses.items,
      currentIndex: ses.currentIndex,
      answers: ses.answers,
      eliminatedChoices: ses.eliminatedChoices,
      confidenceRatings: ses.confidenceRatings,
      requeuedIds: Array.from(ses.requeuedIds || []),
      hintsUsed: ses.hintsUsed,
      retriesUsed: ses.retriesUsed,
      timerSnapshot: ses.timerSnapshot,
    };
    this.persist();
  }

  saveAndExitSession() {
    if (!this.activeSession) return;
    this._saveSessionSnapshot();
    this.stopActiveTimer();
    this.activeSession = null;
    this.currentView = 'home';
    this.notify();
  }

  resumeSavedSession() {
    const snap = this.data.savedSession;
    if (!snap || !Array.isArray(snap.items) || snap.items.length === 0) {
      return { ok: false, error: 'No unfinished session found.' };
    }

    this.stopActiveTimer();
    const timerSnap = snap.timerSnapshot || {
      totalSeconds: snap.timeLimitSeconds || 0,
      remainingSeconds: snap.timeLimitSeconds || 0,
      elapsedSeconds: 0,
      paused: false,
      urgency: 'normal',
    };

    this.activeSession = {
      ...snap,
      requeuedIds: new Set(snap.requeuedIds || []),
      finished: false,
      timerSnapshot: { ...timerSnap, paused: false },
    };

    const remaining = snap.timeLimitSeconds > 0 ? Math.max(1, timerSnap.remainingSeconds) : 0;
    this._startSessionTimer(remaining, timerSnap.elapsedSeconds || 0);
    this.currentView = 'session';
    this.notify();
    return { ok: true };
  }

  discardSavedSession() {
    this.data.savedSession = null;
    this.persist();
    this.notify();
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
    this.activeSession.timerSnapshot = {
      ...this.activeSession.timerSnapshot,
      paused,
    };
    this._saveSessionSnapshot();
    this.notify();
    return paused;
  }

  goToQuestion(index) {
    if (!this.activeSession) return;
    const max = this.activeSession.items.length - 1;
    this.activeSession.currentIndex = Math.max(0, Math.min(max, index));
    this._saveSessionSnapshot();
    this.notify();
  }

  selectAnswer(choiceIndex) {
    const ses = this.activeSession;
    if (!ses || ses.finished) return null;
    const idx = ses.currentIndex;
    const q = ses.items[idx];
    if (choiceIndex < 0 || choiceIndex >= q.choices.length) return null;

    const eliminated = ses.eliminatedChoices[idx] || [];
    if (eliminated.includes(choiceIndex)) return null;

    const prevAnswer = ses.answers[idx];
    if (ses.mode === 'study' && prevAnswer && prevAnswer.selectedIndex !== null) {
      return null;
    }

    const isCorrect = choiceIndex === q.correctIndex;
    const usedHint = eliminated.length > 0;
    const priorAttempts = prevAnswer ? prevAnswer.attempts : 0;

    ses.answers[idx] = {
      selectedIndex: choiceIndex,
      isCorrect,
      attempts: priorAttempts + 1,
      retried: prevAnswer ? prevAnswer.retried : false,
    };

    let requeued = false;
    if (ses.mode === 'study') {
      this._recordQuestionStat(q.id, isCorrect, { usedHint });
      this._incrementDailyActivity();

      if (
        !isCorrect &&
        this.data.preferences.requeueMissedInStudy &&
        !q.isRequeued &&
        !ses.requeuedIds.has(q.id)
      ) {
        ses.requeuedIds.add(q.id);
        const insertAt = Math.min(ses.items.length, idx + 4);
        ses.items.splice(insertAt, 0, {
          ...q,
          isRequeued: true,
        });
        requeued = true;
      }
    }

    this._saveSessionSnapshot();
    this.notify();
    return { isCorrect, q, requeued };
  }

  rateMemoryConfidence(rating) {
    const ses = this.activeSession;
    if (!ses || ses.mode !== 'study') return null;
    const idx = ses.currentIndex;
    const q = ses.items[idx];
    if (!q) return null;

    const now = Date.now();
    const st = this.data.questionStats[q.id] || {
      attempts: 1,
      correct: 0,
      lastCorrect: false,
      missed: false,
      box: 1,
    };

    if (rating === 'again') {
      st.box = 1;
      st.missed = true;
      st.nextReviewAt = now;
      if (!ses.requeuedIds.has(`${q.id}-again-${idx}`)) {
        ses.requeuedIds.add(`${q.id}-again-${idx}`);
        const insertAt = Math.min(ses.items.length, idx + 3);
        ses.items.splice(insertAt, 0, { ...q, isRequeued: true });
      }
    } else if (rating === 'hard') {
      st.box = 2;
      st.missed = false;
      st.nextReviewAt = now + 24 * 3600 * 1000;
    } else if (rating === 'good') {
      st.box = 3;
      st.missed = false;
      st.nextReviewAt = now + 72 * 3600 * 1000;
    } else if (rating === 'easy') {
      st.box = 4;
      st.missed = false;
      st.nextReviewAt = now + 168 * 3600 * 1000;
    }

    st.lastSeenAt = now;
    this.data.questionStats[q.id] = st;
    ses.confidenceRatings[idx] = rating;
    this._saveSessionSnapshot();
    this.notify();
    return { rating, box: st.box };
  }

  useHintOnCurrent() {
    const ses = this.activeSession;
    if (!ses || ses.finished) return { ok: false, reason: 'No active session.' };

    if (ses.mode === 'exam' && !this.data.preferences.allowHintInExam) {
      return { ok: false, reason: 'Hints are disabled for Practice Exam mode in Settings.' };
    }

    const idx = ses.currentIndex;
    const q = ses.items[idx];
    const currentAns = ses.answers[idx];

    if (ses.mode === 'study' && currentAns && currentAns.selectedIndex !== null) {
      return { ok: false, reason: 'Answer submitted. Click Retry to try again.' };
    }

    const eliminated = ses.eliminatedChoices[idx] || [];
    if (eliminated.length >= 1) {
      return { ok: false, reason: 'Hint already used on this question.' };
    }

    const wrongIndices = q.choices
      .map((_, i) => i)
      .filter((i) => i !== q.correctIndex && !eliminated.includes(i));

    if (wrongIndices.length === 0) {
      return { ok: false, reason: 'No incorrect choices left to eliminate.' };
    }

    let candidates = wrongIndices;
    if (currentAns && currentAns.selectedIndex !== null && wrongIndices.length > 1) {
      candidates = wrongIndices.filter((i) => i !== currentAns.selectedIndex);
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    ses.eliminatedChoices[idx] = [...eliminated, picked];
    ses.hintsUsed += 1;

    if (currentAns && currentAns.selectedIndex === picked) {
      ses.answers[idx].selectedIndex = null;
    }

    this._saveSessionSnapshot();
    this.notify();
    return {
      ok: true,
      eliminatedIndex: picked,
      letter: String.fromCharCode(65 + picked),
    };
  }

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
    delete ses.confidenceRatings[idx];
    ses.retriesUsed += 1;
    this._saveSessionSnapshot();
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
    return { answered, correct, incorrect, total, percentage };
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
      const hintUsed = Boolean((ses.eliminatedChoices[idx] || []).length);

      if (selectedIndex !== null) answered += 1;
      if (isCorrect) correct += 1;

      if (ses.mode === 'exam') {
        this._recordQuestionStat(q.id, isCorrect, { usedHint: hintUsed });
        if (selectedIndex !== null) this._incrementDailyActivity();
      }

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
        hintUsed,
        retried: Boolean(ans?.retried),
        isRequeued: Boolean(q.isRequeued),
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
    this.data.savedSession = null;
    this.persist();
    this.currentView = 'results';
    this.notify();
    return result;
  }

  abandonSession() {
    this.stopActiveTimer();
    this.activeSession = null;
    this.data.savedSession = null;
    this.persist();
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

  _incrementDailyActivity() {
    const key = todayDateKey();
    if (!this.data.studyActivity) this.data.studyActivity = {};
    this.data.studyActivity[key] = (this.data.studyActivity[key] || 0) + 1;
  }

  _recordQuestionStat(questionId, isCorrect, { usedHint = false } = {}) {
    const now = Date.now();
    const existing = this.data.questionStats[questionId] || {
      attempts: 0,
      correct: 0,
      lastCorrect: false,
      missed: false,
      box: 0,
      nextReviewAt: now,
      lastSeenAt: now,
    };
    existing.attempts += 1;
    if (isCorrect) existing.correct += 1;
    existing.lastCorrect = Boolean(isCorrect);
    existing.missed = !isCorrect;
    existing.lastSeenAt = now;

    const prevBox = typeof existing.box === 'number' ? existing.box : 0;
    if (!isCorrect) {
      existing.box = 1;
    } else if (usedHint) {
      existing.box = Math.max(2, Math.min(prevBox || 2, 2));
    } else {
      existing.box = Math.min(4, Math.max(2, prevBox + 1));
    }

    const hours = BOX_INTERVAL_HOURS[existing.box] ?? 24;
    existing.nextReviewAt = now + hours * 3600 * 1000;
    this.data.questionStats[questionId] = existing;
  }
}

export const store = new AppStore();

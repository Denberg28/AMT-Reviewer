import { DEFAULT_QUESTIONS } from '../data/questions/index.js';
import { SUBJECTS, getSubjectById } from '../data/subjects.js';
import { loadPersistedData, savePersistedData } from './storage.js';
import { SessionTimer } from './timer.js';
import { sha256Hex, generateSalt, timingSafeEqualHex } from './utils/crypto.js';

const DEFAULT_ADMIN_SALT = 'amt-reviewer-aap-2026';
const DEFAULT_ADMIN_HASH = '1236739699536a25c16d1cd5f486c3000237776d873f0b247a6b428c489b24fd';

export const DEFAULT_SYNC_HUB_URL =
  'https://raw.githubusercontent.com/Denberg28/AMT-Reviewer/main/database/bank-sync.json';
export const DEFAULT_STREAMLIT_HUB_URL = 'http://localhost:8501';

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
  syncHubUrl: DEFAULT_SYNC_HUB_URL,
  streamlitHubUrl: DEFAULT_STREAMLIT_HUB_URL,
};

// Leitner Spaced Repetition intervals in hours per mastery box (1..4)
const BOX_INTERVAL_HOURS = {
  1: 0,       // Immediate / same-day reinforcement
  2: 24,      // 1 day
  3: 72,      // 3 days
  4: 168,     // 7 days (Mastered)
};

export function calcPercentNumber(correct, total) {
  if (!total || total <= 0) return 0;
  const raw = (Math.max(0, correct) / total) * 100;
  return Math.round(raw * 10) / 10;
}

export function formatPercent(value) {
  const num = Number(value) || 0;
  return Number.isInteger(num) ? `${num}%` : `${num.toFixed(1).replace(/\.0$/, '')}%`;
}

function todayDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createEmptyStore() {
  return {
    syncedBank: null, // { bankVersion, updatedAt, syncedAt, sha256, sourceUrl, questions }
    editedQuestionsById: {}, // Admin overrides for bundled/synced items keyed by question ID
    adminAuth: {
      salt: DEFAULT_ADMIN_SALT,
      hash: DEFAULT_ADMIN_HASH,
    },
    customQuestions: [],
    deletedDefaultIds: [],
    flaggedIds: [],
    notesById: {},
    questionStats: {},
    history: [],
    studyActivity: {},
    savedSession: null,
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

export class AppStore {
  constructor() {
    this.data = createEmptyStore();
    this.currentView = 'home';
    this.selectedBankSubject = 'powerplant';
    this.isAdminUnlocked = false;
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
        editedQuestionsById: loaded.editedQuestionsById || {},
        adminAuth: {
          salt: loaded.adminAuth?.salt || DEFAULT_ADMIN_SALT,
          hash: loaded.adminAuth?.hash || DEFAULT_ADMIN_HASH,
        },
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

  // --- ADMIN ACCOUNT AUTHENTICATION (SESSION-ONLY) ---

  async unlockAdmin(passcode) {
    const entered = String(passcode || '');
    if (!entered) {
      return { ok: false, error: 'Enter the admin passcode.' };
    }
    const auth = this.data.adminAuth || { salt: DEFAULT_ADMIN_SALT, hash: DEFAULT_ADMIN_HASH };
    const candidateHash = await sha256Hex(`${auth.salt}:${entered}`);
    if (!timingSafeEqualHex(candidateHash, auth.hash)) {
      return { ok: false, error: 'Invalid admin passcode.' };
    }
    this.isAdminUnlocked = true;
    this.notify();
    return { ok: true };
  }

  lockAdmin() {
    if (!this.isAdminUnlocked) return;
    this.isAdminUnlocked = false;
    this.notify();
  }

  async changeAdminPasscode(currentPasscode, newPasscode) {
    if (!this.isAdminUnlocked) {
      return { ok: false, error: 'Unlock Admin Mode first.' };
    }
    const verify = await this.unlockAdmin(currentPasscode);
    if (!verify.ok) {
      return { ok: false, error: 'Current admin passcode is incorrect.' };
    }
    const cleaned = String(newPasscode || '').trim();
    if (cleaned.length < 6) {
      return { ok: false, error: 'New passcode must be at least 6 characters.' };
    }
    const salt = generateSalt(16);
    const hash = await sha256Hex(`${salt}:${cleaned}`);
    this.data.adminAuth = { salt, hash };
    this.persist();
    this.notify();
    return { ok: true };
  }

  getBaseQuestions() {
    if (
      this.data.syncedBank &&
      Array.isArray(this.data.syncedBank.questions) &&
      this.data.syncedBank.questions.length > 0
    ) {
      return this.data.syncedBank.questions;
    }
    return DEFAULT_QUESTIONS;
  }

  getAllQuestions() {
    const deleted = new Set(this.data.deletedDefaultIds || []);
    const edited = this.data.editedQuestionsById || {};
    const base = this.getBaseQuestions()
      .filter((q) => !deleted.has(q.id))
      .map((q) => (edited[q.id] ? { ...q, ...edited[q.id], id: q.id, isEdited: true } : q));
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

  /**
   * Admin-only edit for any question (bundled, synced, or custom).
   * Preserves question ID, student stats, notes, and flags while persisting entry text and correct answer.
   */
  updateQuestion(questionId, updates) {
    if (!this.isAdminUnlocked) {
      return { ok: false, error: 'Admin login required to edit questions.' };
    }
    const existing = this.getQuestionById(questionId);
    if (!existing) {
      return { ok: false, error: 'Question not found.' };
    }

    const questionText = String(updates.question ?? existing.question).trim();
    if (!questionText) {
      return { ok: false, error: 'Question text cannot be empty.' };
    }

    const rawChoices = Array.isArray(updates.choices) ? updates.choices : existing.choices;
    const choices = rawChoices.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (choices.length < 2) {
      return { ok: false, error: 'Provide at least 2 answer choices.' };
    }

    const correctIndex = Number(updates.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= choices.length) {
      return { ok: false, error: 'Select a valid correct answer.' };
    }

    const subjectId =
      updates.subjectId && getSubjectById(updates.subjectId)
        ? updates.subjectId
        : existing.subjectId;

    const normalized = {
      subjectId,
      topic: String(updates.topic ?? existing.topic ?? 'General').trim() || 'General',
      reference: String(updates.reference ?? existing.reference ?? '').trim(),
      question: questionText,
      choices,
      correctIndex,
      explanation: String(updates.explanation ?? existing.explanation ?? '').trim(),
    };

    const customIdx = this.data.customQuestions.findIndex((q) => q.id === questionId);
    if (customIdx >= 0) {
      this.data.customQuestions[customIdx] = {
        ...this.data.customQuestions[customIdx],
        ...normalized,
        id: questionId,
        isCustom: true,
      };
    } else {
      if (!this.data.editedQuestionsById) this.data.editedQuestionsById = {};
      this.data.editedQuestionsById[questionId] = normalized;
    }

    this.persist();
    this.notify();
    return { ok: true, question: this.getQuestionById(questionId) };
  }

  revertEditedQuestion(questionId) {
    if (!this.isAdminUnlocked) {
      return { ok: false, error: 'Admin login required.' };
    }
    if (this.data.editedQuestionsById && this.data.editedQuestionsById[questionId]) {
      delete this.data.editedQuestionsById[questionId];
      this.persist();
      this.notify();
      return { ok: true };
    }
    return { ok: false, error: 'No saved edit found for this item.' };
  }

  deleteQuestion(questionId) {
    const customIdx = this.data.customQuestions.findIndex((q) => q.id === questionId);
    if (customIdx >= 0) {
      this.data.customQuestions.splice(customIdx, 1);
    } else if (!this.data.deletedDefaultIds.includes(questionId)) {
      this.data.deletedDefaultIds.push(questionId);
    }
    if (this.data.editedQuestionsById && this.data.editedQuestionsById[questionId]) {
      delete this.data.editedQuestionsById[questionId];
    }
    this.persist();
    this.notify();
  }

  clearSubjectQuestions(subjectId) {
    this.data.customQuestions = this.data.customQuestions.filter((q) => q.subjectId !== subjectId);
    const deletedSet = new Set(this.data.deletedDefaultIds || []);
    const edited = this.data.editedQuestionsById || {};
    for (const q of this.getBaseQuestions()) {
      const effectiveSub = edited[q.id]?.subjectId || q.subjectId;
      if (effectiveSub === subjectId) {
        deletedSet.add(q.id);
        delete edited[q.id];
      }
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
      const edited = this.data.editedQuestionsById || {};
      for (const q of this.getBaseQuestions()) {
        const effectiveSub = edited[q.id]?.subjectId || q.subjectId;
        if (affectedSet.has(effectiveSub)) {
          deletedSet.add(q.id);
          delete edited[q.id];
        }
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

  // --- MASTER DATABASE SYNC & OFFLINE HUB EXPORT ---

  getSyncStatus() {
    const sb = this.data.syncedBank;
    if (sb && Array.isArray(sb.questions) && sb.questions.length > 0) {
      return {
        isSynced: true,
        bankVersion: sb.bankVersion || 'Custom Sync',
        updatedAt: sb.updatedAt || null,
        syncedAt: sb.syncedAt || null,
        sha256: sb.sha256 || '',
        count: sb.questions.length,
        sourceUrl: sb.sourceUrl || this.data.preferences.syncHubUrl || DEFAULT_SYNC_HUB_URL,
      };
    }
    return {
      isSynced: false,
      bankVersion: 'Bundled',
      updatedAt: null,
      syncedAt: null,
      sha256: '',
      count: DEFAULT_QUESTIONS.length,
      sourceUrl: this.data.preferences.syncHubUrl || DEFAULT_SYNC_HUB_URL,
    };
  }

  syncFromHubPayload(payload, { sourceUrl = '' } = {}) {
    if (!payload || !Array.isArray(payload.questions)) {
      return { ok: false, error: 'Invalid sync payload: missing questions list.' };
    }
    const validSubjects = new Set(SUBJECTS.map((s) => s.id));
    const seenIds = new Set();
    const cleaned = [];

    for (const item of payload.questions) {
      if (!item || !validSubjects.has(item.subjectId) || !item.question) continue;
      const choices = Array.isArray(item.choices)
        ? item.choices.map((c) => String(c ?? '').trim()).filter(Boolean)
        : [];
      if (choices.length < 2) continue;
      const cIdx = Number(item.correctIndex);
      if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx >= choices.length) continue;

      const id = String(item.id || `HUB-${cleaned.length + 1}`).trim();
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      cleaned.push({
        id,
        subjectId: item.subjectId,
        topic: String(item.topic || 'General').trim() || 'General',
        reference: String(item.reference || '').trim(),
        question: String(item.question).trim(),
        choices,
        correctIndex: cIdx,
        explanation: String(item.explanation || '').trim(),
      });
    }

    if (cleaned.length === 0) {
      return { ok: false, error: 'No valid questions found in sync package.' };
    }

    const incomingSha = String(payload.sha256 || '');
    const incomingVer = String(payload.bankVersion || new Date().toISOString().slice(0, 10));
    const prev = this.data.syncedBank;
    const unchanged = Boolean(
      prev &&
      incomingSha &&
      prev.sha256 === incomingSha &&
      prev.bankVersion === incomingVer &&
      prev.questions?.length === cleaned.length
    );

    this.data.syncedBank = {
      bankVersion: incomingVer,
      updatedAt: payload.updatedAt || new Date().toISOString(),
      syncedAt: new Date().toISOString(),
      sha256: incomingSha,
      sourceUrl: sourceUrl || this.data.preferences.syncHubUrl || DEFAULT_SYNC_HUB_URL,
      questions: cleaned,
    };
    this.data.deletedDefaultIds = [];
    this.persist();
    this.notify();

    return { ok: true, bankVersion: incomingVer, count: cleaned.length, unchanged };
  }

  resetToBundledBank() {
    this.data.syncedBank = null;
    this.data.deletedDefaultIds = [];
    this.persist();
    this.notify();
  }

  /**
   * Builds a Streamlit-Hub-compatible Offline Database Export Pack (.json)
   * containing either all loaded questions or a single subject (base + custom items)
   * ready to upload into the Master Database via the Streamlit Hub.
   */
  buildOfflineSyncExport({ subjectId = null } = {}) {
    const rawList = subjectId ? this.getQuestionsBySubject(subjectId) : this.getAllQuestions();
    const subjectCounts = {};
    for (const s of SUBJECTS) subjectCounts[s.id] = 0;

    const cleanQuestions = rawList.map((q) => {
      if (subjectCounts[q.subjectId] !== undefined) subjectCounts[q.subjectId] += 1;
      return {
        id: q.id,
        subjectId: q.subjectId,
        topic: q.topic || 'General',
        reference: q.reference || '',
        question: q.question,
        choices: Array.isArray(q.choices) ? q.choices : [],
        correctIndex: Number(q.correctIndex) || 0,
        explanation: q.explanation || '',
      };
    });

    const todayTag = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    return {
      schemaVersion: 1,
      app: 'amt-reviewer',
      source: 'offline-desktop-export',
      bankVersion: `${todayTag}-offline`,
      updatedAt: new Date().toISOString(),
      institution: 'Aeronautical Academy of the Philippines (AAP), Inc.',
      developers: ['James Harvey A. Roselada, A&P', 'Engr. Marlou T. Dy, MSc'],
      scope: subjectId || 'all',
      totalQuestions: cleanQuestions.length,
      subjectCounts,
      questions: cleanQuestions,
    };
  }

  // --- PROGRESS BACKUP & RESTORE (WITH MERGE SUPPORT) ---

  buildProgressBackup() {
    return {
      schema: 'amt-reviewer-progress-backup',
      schemaVersion: 1,
      version: '1.4.0',
      exportedAt: new Date().toISOString(),
      flaggedIds: this.data.flaggedIds || [],
      notesById: this.data.notesById || {},
      questionStats: this.data.questionStats || {},
      history: this.data.history || [],
      studyActivity: this.data.studyActivity || {},
      customQuestions: this.data.customQuestions || [],
      savedSession: this.data.savedSession || null,
      preferences: this.data.preferences || { ...DEFAULT_PREFERENCES },
    };
  }

  restoreProgressBackup(payload, { mode = 'merge' } = {}) {
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'Invalid progress backup file.' };
    }
    const incoming = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const isKnownSchema =
      payload.schema === 'amt-reviewer-progress-backup' ||
      payload.type === 'amt-reviewer-progress-backup' ||
      Boolean(incoming.questionStats || incoming.history || incoming.notesById || incoming.flaggedIds || incoming.studyActivity);

    if (!isKnownSchema) {
      return { ok: false, error: 'File does not contain valid AMT Reviewer progress data.' };
    }

    if (mode === 'replace') {
      this.data.flaggedIds = Array.isArray(incoming.flaggedIds) ? incoming.flaggedIds.map(String) : [];
      this.data.notesById = incoming.notesById && typeof incoming.notesById === 'object' ? incoming.notesById : {};
      this.data.questionStats = incoming.questionStats && typeof incoming.questionStats === 'object' ? incoming.questionStats : {};
      this.data.history = Array.isArray(incoming.history) ? incoming.history.slice(0, 100) : [];
      this.data.studyActivity = incoming.studyActivity && typeof incoming.studyActivity === 'object' ? incoming.studyActivity : {};
      if (Array.isArray(incoming.customQuestions)) {
        this.data.customQuestions = incoming.customQuestions;
      }
      this.data.savedSession = incoming.savedSession && typeof incoming.savedSession === 'object' ? incoming.savedSession : null;
      if (incoming.preferences && typeof incoming.preferences === 'object') {
        this.data.preferences = { ...DEFAULT_PREFERENCES, ...incoming.preferences };
      }
    } else {
      // Non-destructive merge (matches Streamlit Hub Progress Transfer)
      const mergedStats = { ...(this.data.questionStats || {}) };
      for (const [qid, inc] of Object.entries(incoming.questionStats || {})) {
        const cur = mergedStats[qid];
        if (!cur) {
          mergedStats[qid] = { ...inc };
        } else {
          const curSeen = Number(cur.lastSeenAt || 0);
          const incSeen = Number(inc.lastSeenAt || 0);
          const newer = incSeen >= curSeen ? inc : cur;
          const older = incSeen >= curSeen ? cur : inc;
          mergedStats[qid] = {
            ...older,
            ...newer,
            attempts: Math.max(Number(cur.attempts || 0), Number(inc.attempts || 0)),
            correct: Math.max(Number(cur.correct || 0), Number(inc.correct || 0)),
            box: Number(newer.box || older.box || 0),
            lastSeenAt: Math.max(curSeen, incSeen),
            nextReviewAt: Math.max(Number(cur.nextReviewAt || 0), Number(inc.nextReviewAt || 0)),
          };
        }
      }
      this.data.questionStats = mergedStats;

      const mergedNotes = { ...(this.data.notesById || {}) };
      for (const [qid, text] of Object.entries(incoming.notesById || {})) {
        const cleaned = String(text || '').trim();
        if (cleaned && !mergedNotes[qid]) mergedNotes[qid] = cleaned;
      }
      this.data.notesById = mergedNotes;

      const flagSet = new Set([
        ...(this.data.flaggedIds || []),
        ...(Array.isArray(incoming.flaggedIds) ? incoming.flaggedIds.map(String) : []),
      ]);
      this.data.flaggedIds = Array.from(flagSet);

      const mergedActivity = { ...(this.data.studyActivity || {}) };
      for (const [day, count] of Object.entries(incoming.studyActivity || {})) {
        mergedActivity[day] = Math.max(Number(mergedActivity[day] || 0), Number(count || 0));
      }
      this.data.studyActivity = mergedActivity;

      const histMap = new Map();
      for (const h of [...(incoming.history || []), ...(this.data.history || [])]) {
        if (h && h.id) histMap.set(String(h.id), h);
      }
      this.data.history = Array.from(histMap.values())
        .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')))
        .slice(0, 100);

      if (Array.isArray(incoming.customQuestions)) {
        const customMap = new Map();
        for (const cq of [...incoming.customQuestions, ...(this.data.customQuestions || [])]) {
          if (cq && cq.id) customMap.set(String(cq.id), cq);
        }
        this.data.customQuestions = Array.from(customMap.values());
      }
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

  // --- SESSION LIFECYCLE + UNIFIED CUMULATIVE PERCENTAGE SCORING ---

  startSession({
    mode = 'study',
    subjectIds = [],
    filter = 'all',
    topicFilter = 'all',
    selectionMode = 'adaptive',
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
      mode, // 'study' | 'exam'
      isSmartReview,
      title: sessionTitle,
      subjectIds: resolvedSubjectIds,
      filter,
      startedAt: new Date().toISOString(),
      timeLimitSeconds: totalSeconds,
      baseTotal: items.length, // Unique session items denominator (never inflated by recall re-queues)
      items,
      currentIndex: 0,
      answers: {}, // { [idx]: { selectedIndex, isCorrect, attempts, retried } }
      questionOutcomes: {}, // { [qId]: { firstCorrect, latestCorrect, latestSelectedIndex, attempts, retried, hintUsed, reinforced } }
      eliminatedChoices: {},
      confidenceRatings: {},
      requeuedIds: new Set(),
      hintsUsed: 0,
      retriesUsed: 0,
      reinforcedCount: 0,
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
      baseTotal: ses.baseTotal || ses.items.length,
      items: ses.items,
      currentIndex: ses.currentIndex,
      answers: ses.answers,
      questionOutcomes: ses.questionOutcomes || {},
      eliminatedChoices: ses.eliminatedChoices,
      confidenceRatings: ses.confidenceRatings,
      requeuedIds: Array.from(ses.requeuedIds || []),
      hintsUsed: ses.hintsUsed,
      retriesUsed: ses.retriesUsed,
      reinforcedCount: ses.reinforcedCount || 0,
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

    const uniqueIds = new Set(snap.items.map((it) => it.id));
    this.activeSession = {
      ...snap,
      baseTotal: snap.baseTotal || uniqueIds.size,
      questionOutcomes: snap.questionOutcomes || {},
      reinforcedCount: snap.reinforcedCount || 0,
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

  /**
   * Records an answer selection in Exam, Study, or Recall mode.
   * - Correct answer adds its percentage share (+100 / baseTotal %) to live score.
   * - Incorrect answer retains the current percentage score without dropping.
   * - Once answered, the item locks until explicitly clicked "Retry" (prevents answer probing in Exam).
   */
  selectAnswer(choiceIndex) {
    const ses = this.activeSession;
    if (!ses || ses.finished) return null;
    const idx = ses.currentIndex;
    const q = ses.items[idx];
    if (choiceIndex < 0 || choiceIndex >= q.choices.length) return null;

    const eliminated = ses.eliminatedChoices[idx] || [];
    if (eliminated.includes(choiceIndex)) return null;

    const prevAnswer = ses.answers[idx];
    if (prevAnswer && prevAnswer.selectedIndex !== null) {
      return null;
    }

    const beforeScore = this.getLiveScore();
    const isCorrect = choiceIndex === q.correctIndex;
    const usedHint = eliminated.length > 0;
    const priorAttempts = prevAnswer ? prevAnswer.attempts : 0;

    ses.answers[idx] = {
      selectedIndex: choiceIndex,
      isCorrect,
      attempts: priorAttempts + 1,
      retried: prevAnswer ? prevAnswer.retried : false,
    };

    // Track per-unique-question outcome (first attempt + latest outcome)
    const prevOutcome = ses.questionOutcomes[q.id];
    const wasPreviouslyWrong = Boolean(prevOutcome && !prevOutcome.latestCorrect);
    const reinforced = Boolean(isCorrect && (q.isRequeued || wasPreviouslyWrong));

    ses.questionOutcomes[q.id] = {
      firstCorrect: prevOutcome ? prevOutcome.firstCorrect : isCorrect,
      latestCorrect: isCorrect,
      latestSelectedIndex: choiceIndex,
      attempts: (prevOutcome?.attempts || 0) + 1,
      retried: Boolean(prevOutcome?.retried || prevAnswer?.retried),
      hintUsed: Boolean(prevOutcome?.hintUsed || usedHint),
      reinforced: Boolean(prevOutcome?.reinforced || reinforced),
    };

    if (reinforced) {
      ses.reinforcedCount = (ses.reinforcedCount || 0) + 1;
    }

    // Record persistent memory stats & daily activity immediately for Study/Recall (and Exam records on finish or immediately? Let's record immediately so progress is never lost even if interrupted!)
    this._recordQuestionStat(q.id, isCorrect, { usedHint });
    this._incrementDailyActivity();

    let requeued = false;
    if (
      ses.mode === 'study' &&
      !isCorrect &&
      this.data.preferences.requeueMissedInStudy &&
      !q.isRequeued &&
      !ses.requeuedIds.has(q.id)
    ) {
      ses.requeuedIds.add(q.id);
      const insertAt = Math.min(ses.items.length, idx + 4);
      this._insertRequeuedItem(ses, insertAt, { ...q, isRequeued: true });
      requeued = true;
    }

    const afterScore = this.getLiveScore();
    const deltaPercent = Math.round((afterScore.percentage - beforeScore.percentage) * 10) / 10;

    this._saveSessionSnapshot();
    this.notify();
    return { isCorrect, q, requeued, reinforced, deltaPercent, percentage: afterScore.percentage };
  }

  _insertRequeuedItem(ses, insertAt, item) {
    const shiftMap = (mapObj) => {
      if (!mapObj) return {};
      const next = {};
      for (const [k, v] of Object.entries(mapObj)) {
        const n = Number(k);
        next[n >= insertAt ? n + 1 : n] = v;
      }
      return next;
    };
    ses.items.splice(insertAt, 0, item);
    ses.answers = shiftMap(ses.answers);
    ses.eliminatedChoices = shiftMap(ses.eliminatedChoices);
    ses.confidenceRatings = shiftMap(ses.confidenceRatings);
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
        this._insertRequeuedItem(ses, insertAt, { ...q, isRequeued: true });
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

    if (currentAns && currentAns.selectedIndex !== null) {
      return { ok: false, reason: 'Answer already submitted. Click Retry to try again.' };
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

    const picked = wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
    ses.eliminatedChoices[idx] = [...eliminated, picked];
    ses.hintsUsed += 1;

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
    const q = ses.items[idx];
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

    // Update unique outcome so live score recalculates accurately without double-counting
    if (ses.questionOutcomes[q.id]) {
      let otherAns = null;
      for (let i = ses.items.length - 1; i >= 0; i -= 1) {
        if (i !== idx && ses.items[i].id === q.id && ses.answers[i] && ses.answers[i].selectedIndex !== null) {
          otherAns = ses.answers[i];
          break;
        }
      }
      ses.questionOutcomes[q.id].latestCorrect = otherAns ? otherAns.isCorrect : false;
      ses.questionOutcomes[q.id].latestSelectedIndex = otherAns ? otherAns.selectedIndex : null;
      ses.questionOutcomes[q.id].retried = true;
    }

    delete ses.confidenceRatings[idx];
    ses.retriesUsed += 1;
    this._saveSessionSnapshot();
    this.notify();
    return { ok: true };
  }

  /**
   * Computes live cumulative percentage out of unique session questions (baseTotal):
   * - Correct answer adds +(100 / baseTotal)%
   * - Incorrect answer retains current percentage without dropping
   * - Re-queued Recall Checks recover percentage when answered correctly without inflating denominator
   */
  getLiveScore() {
    const ses = this.activeSession;
    if (!ses) {
      return {
        answered: 0,
        uniqueAnswered: 0,
        correct: 0,
        firstAttemptCorrect: 0,
        incorrect: 0,
        total: 0,
        baseTotal: 0,
        percentage: 0,
        firstAttemptPercentage: 0,
        stepPercent: 0,
      };
    }

    const baseTotal = ses.baseTotal || new Set(ses.items.map((it) => it.id)).size;
    const total = ses.items.length;

    let answeredSlots = 0;
    for (let i = 0; i < total; i += 1) {
      if (ses.answers[i] && ses.answers[i].selectedIndex !== null) {
        answeredSlots += 1;
      }
    }

    // Aggregate per unique question ID from latest outcomes (fallback to answers map for old saved snapshots)
    const outcomes = ses.questionOutcomes || {};
    const seenUnique = new Map();
    for (let i = 0; i < total; i += 1) {
      const q = ses.items[i];
      if (outcomes[q.id]) {
        seenUnique.set(q.id, outcomes[q.id]);
      } else if (ses.answers[i] && ses.answers[i].selectedIndex !== null) {
        const a = ses.answers[i];
        seenUnique.set(q.id, {
          firstCorrect: a.isCorrect,
          latestCorrect: a.isCorrect,
          latestSelectedIndex: a.selectedIndex,
        });
      }
    }

    let uniqueAnswered = 0;
    let correct = 0;
    let firstAttemptCorrect = 0;
    let incorrect = 0;

    for (const oc of seenUnique.values()) {
      if (oc.latestSelectedIndex !== null && oc.latestSelectedIndex !== undefined) {
        uniqueAnswered += 1;
        if (oc.latestCorrect) correct += 1;
        else incorrect += 1;
      }
      if (oc.firstCorrect) firstAttemptCorrect += 1;
    }

    const percentage = calcPercentNumber(correct, baseTotal);
    const firstAttemptPercentage = calcPercentNumber(firstAttemptCorrect, baseTotal);
    const stepPercent = calcPercentNumber(1, baseTotal);

    return {
      answered: answeredSlots,
      uniqueAnswered,
      correct,
      firstAttemptCorrect,
      incorrect,
      total,
      baseTotal,
      percentage,
      firstAttemptPercentage,
      stepPercent,
    };
  }

  finishSession(reason = 'submitted') {
    const ses = this.activeSession;
    if (!ses || ses.finished) return null;

    this.stopActiveTimer();
    ses.finished = true;

    // Deduplicate items by unique question ID (keeping original order, using latest recorded outcome)
    const uniqueItems = [];
    const seenIds = new Set();
    for (const q of ses.items) {
      if (!seenIds.has(q.id)) {
        seenIds.add(q.id);
        uniqueItems.push(q);
      }
    }

    const baseTotal = uniqueItems.length;
    const outcomes = ses.questionOutcomes || {};
    let correct = 0;
    let firstAttemptCorrect = 0;
    let answered = 0;

    const subjectMap = new Map();
    const details = uniqueItems.map((q) => {
      // Find latest slot answer if outcome wasn't populated
      let oc = outcomes[q.id];
      if (!oc) {
        for (let i = ses.items.length - 1; i >= 0; i -= 1) {
          if (ses.items[i].id === q.id && ses.answers[i] && ses.answers[i].selectedIndex !== null) {
            const a = ses.answers[i];
            oc = {
              firstCorrect: a.isCorrect,
              latestCorrect: a.isCorrect,
              latestSelectedIndex: a.selectedIndex,
              retried: Boolean(a.retried),
              hintUsed: Boolean((ses.eliminatedChoices[i] || []).length),
              reinforced: false,
            };
            break;
          }
        }
      }

      const selectedIndex = oc && oc.latestSelectedIndex !== undefined ? oc.latestSelectedIndex : null;
      const isCorrect = Boolean(oc && oc.latestCorrect && selectedIndex !== null);
      const firstCorrect = Boolean(oc && oc.firstCorrect);

      if (selectedIndex !== null) answered += 1;
      if (isCorrect) correct += 1;
      if (firstCorrect) firstAttemptCorrect += 1;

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
        firstCorrect,
        explanation: q.explanation,
        hintUsed: Boolean(oc?.hintUsed),
        retried: Boolean(oc?.retried),
        reinforced: Boolean(oc?.reinforced),
      };
    });

    const percentage = calcPercentNumber(correct, baseTotal);
    const firstAttemptPercentage = calcPercentNumber(firstAttemptCorrect, baseTotal);
    const passingScore = this.data.preferences.passingScore || 70;
    const passed = percentage >= passingScore;

    const subjectBreakdown = Array.from(subjectMap.values()).map((s) => ({
      ...s,
      percentage: calcPercentNumber(s.correct, s.total),
    }));

    const sessionType = ses.isSmartReview ? 'recall' : ses.mode;

    const result = {
      id: ses.id,
      completedAt: new Date().toISOString(),
      mode: sessionType, // 'recall' | 'study' | 'exam'
      title: ses.title,
      subjectIds: ses.subjectIds,
      filter: ses.filter,
      reason,
      total: baseTotal,
      answered,
      correct,
      firstAttemptCorrect,
      incorrect: baseTotal - correct,
      percentage,
      firstAttemptPercentage,
      passingScore,
      passed,
      timeLimitSeconds: ses.timeLimitSeconds,
      timeUsedSeconds: ses.timerSnapshot.elapsedSeconds,
      hintsUsed: ses.hintsUsed,
      retriesUsed: ses.retriesUsed,
      reinforcedCount: ses.reinforcedCount || 0,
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

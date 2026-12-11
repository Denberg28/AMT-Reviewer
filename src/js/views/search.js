import { SUBJECTS, getSubjectById } from '../../data/subjects.js';
import { store } from '../state.js';
import { icon } from '../components/icons.js';
import { showToast } from '../components/toast.js';

let searchQuery = '';
let searchSubject = 'all';
let searchTag = 'all'; // 'all' | 'flagged' | 'missed' | 'noted'

export function renderSearchView(container) {
  const all = store.getAllQuestions();
  const qLower = searchQuery.trim().toLowerCase();

  const matches = all.filter((q) => {
    if (searchSubject !== 'all' && q.subjectId !== searchSubject) return false;
    if (searchTag === 'flagged' && !store.isFlagged(q.id)) return false;
    if (searchTag === 'missed' && !store.data.questionStats[q.id]?.missed) return false;
    if (searchTag === 'noted' && !store.getNote(q.id)) return false;

    if (!qLower) return true;
    const hay = [
      q.id,
      q.topic,
      q.reference,
      q.question,
      ...q.choices,
      q.explanation,
      store.getNote(q.id),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(qLower);
  });

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  container.innerHTML = `
    <div class="view-page search-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Prepware Question Search</h1>
          <p class="page-subtitle">Search across questions, answers, explanations, references, and personal notes.</p>
        </div>
        <button class="btn btn-gold" id="btn-study-search-results" ${matches.length === 0 ? 'disabled' : ''}>
          ${icon('play')} Study Results (${matches.length})
        </button>
      </div>

      <section class="panel-card search-bar-panel">
        <div class="search-controls">
          <div class="search-input-wrap">
            ${icon('search')}
            <input
              type="text"
              id="search-keyword-input"
              class="form-input search-input"
              placeholder="Search keyword, reference (e.g., PCAR, Skydrol, Bernoulli, magneto, 37 degrees)..."
              value="${searchQuery.replace(/"/g, '&quot;')}"
            />
          </div>
          <select id="search-subject-select" class="form-select">
            <option value="all">All Subjects (${all.length})</option>
            ${SUBJECTS.map((s) => `
              <option value="${s.id}" ${searchSubject === s.id ? 'selected' : ''}>${s.name}</option>
            `).join('')}
          </select>
          <select id="search-tag-select" class="form-select">
            <option value="all" ${searchTag === 'all' ? 'selected' : ''}>All Items</option>
            <option value="flagged" ${searchTag === 'flagged' ? 'selected' : ''}>Flagged Only</option>
            <option value="missed" ${searchTag === 'missed' ? 'selected' : ''}>Missed Only</option>
            <option value="noted" ${searchTag === 'noted' ? 'selected' : ''}>With Notes</option>
          </select>
        </div>
      </section>

      <div class="search-results-count">Showing <strong>${matches.length}</strong> of ${all.length} questions</div>

      <div class="search-results-list">
        ${matches.length === 0 ? `
          <div class="panel-card empty-state">No questions matched your search filter.</div>
        ` : matches.map((q) => {
          const sub = getSubjectById(q.subjectId);
          const note = store.getNote(q.id);
          const flagged = store.isFlagged(q.id);
          return `
            <details class="search-item-card">
              <summary class="search-item-summary">
                <div class="search-item-meta">
                  <span class="q-id-badge">${q.id}</span>
                  <span class="q-topic-badge">${sub ? sub.shortName : q.subjectId}</span>
                  <span class="muted">${q.topic}</span>
                  ${flagged ? `<span class="q-hint-badge">Flagged</span>` : ''}
                </div>
                <div class="search-item-q">${q.question}</div>
              </summary>
              <div class="search-item-body">
                <div class="search-correct-ans">
                  <strong>Answer (${letters[q.correctIndex]}):</strong> ${q.choices[q.correctIndex]}
                </div>
                <p class="search-exp">${q.explanation}</p>
                <div class="exp-ref">Reference: ${q.reference}</div>
                ${note ? `<div class="search-note"><strong>Your Note:</strong> ${note}</div>` : ''}
              </div>
            </details>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const input = container.querySelector('#search-keyword-input');
  input?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderSearchView(container);
    const nextInput = container.querySelector('#search-keyword-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  container.querySelector('#search-subject-select')?.addEventListener('change', (e) => {
    searchSubject = e.target.value;
    renderSearchView(container);
  });

  container.querySelector('#search-tag-select')?.addEventListener('change', (e) => {
    searchTag = e.target.value;
    renderSearchView(container);
  });

  container.querySelector('#btn-study-search-results')?.addEventListener('click', () => {
    const res = store.startSession({
      mode: 'study',
      questionIds: matches.map((m) => m.id),
      timeMinutes: Math.max(5, matches.length * 2),
      title: searchQuery ? `Search Study: "${searchQuery}"` : 'Filtered Question Study',
    });
    if (!res.ok) showToast(res.error, 'warning');
  });
}

import { store } from './state.js';
import { icon } from './components/icons.js';
import { isElectronDesktop } from './storage.js';
import { openCalculatorModal } from './components/calculator.js';
import { showToast } from './components/toast.js';
import { renderHomeView } from './views/home.js';
import { renderSessionView, updateSessionTimerDOM } from './views/session.js';
import { renderResultsView } from './views/results.js';
import { renderHistoryView } from './views/history.js';
import { renderSearchView } from './views/search.js';
import { renderBankManagerView } from './views/bankManager.js';
import { renderPreferencesView } from './views/preferences.js';

function hydrateStaticIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon);
  });
}

function setupWindowControls() {
  const isDesktop = isElectronDesktop();
  document.body.classList.toggle('is-electron', isDesktop);

  document.getElementById('btn-calc-shortcut')?.addEventListener('click', () => {
    openCalculatorModal();
  });

  if (!isDesktop) return;

  document.getElementById('win-min')?.addEventListener('click', () => {
    window.electronAPI.minimize();
  });

  document.getElementById('win-max')?.addEventListener('click', async () => {
    await window.electronAPI.toggleMaximize();
  });

  document.getElementById('win-close')?.addEventListener('click', () => {
    window.electronAPI.close();
  });
}

function updateSidebarShell() {
  const overall = store.getOverallStats();
  const accEl = document.getElementById('sidebar-accuracy');
  const fillEl = document.getElementById('sidebar-accuracy-fill');
  const attEl = document.getElementById('sidebar-attempts');
  const bankEl = document.getElementById('sidebar-bank-count');

  if (accEl) accEl.textContent = overall.overallAccuracy !== null ? `${overall.overallAccuracy}%` : '--%';
  if (fillEl) fillEl.style.width = `${overall.overallAccuracy ?? 0}%`;
  if (attEl) attEl.textContent = `${overall.totalSessions} ${overall.totalSessions === 1 ? 'session' : 'sessions'}`;
  if (bankEl) bankEl.textContent = `${overall.totalBank} items`;

  // Show Active Session nav button whenever a session is in progress
  const sessionNavBtn = document.getElementById('nav-session');
  if (sessionNavBtn) {
    sessionNavBtn.style.display = store.activeSession ? 'flex' : 'none';
  }

  // Highlight active nav item
  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    const view = btn.dataset.view;
    const isActive =
      store.currentView === view ||
      (store.currentView === 'results' && view === 'history');
    btn.classList.toggle('active', isActive);
  });

  // Update titlebar context text
  const ctxEl = document.getElementById('titlebar-context');
  if (ctxEl) {
    if (store.currentView === 'session' && store.activeSession) {
      ctxEl.textContent = `${store.activeSession.mode === 'exam' ? 'Practice Exam' : 'Study Mode'} — ${store.activeSession.title}`;
    } else if (store.currentView === 'results' && store.lastResult) {
      ctxEl.textContent = `Score Report — ${store.lastResult.title} (${store.lastResult.percentage}%)`;
    } else {
      ctxEl.textContent = 'Aircraft Maintenance Technician Licensure Preparation';
    }
  }
}

function renderCurrentView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  updateSidebarShell();

  switch (store.currentView) {
    case 'session':
      renderSessionView(main);
      break;
    case 'results':
      renderResultsView(main);
      break;
    case 'history':
      renderHistoryView(main);
      break;
    case 'search':
      renderSearchView(main);
      break;
    case 'bank':
      renderBankManagerView(main);
      break;
    case 'preferences':
      renderPreferencesView(main);
      break;
    case 'home':
    default:
      renderHomeView(main);
      break;
  }
}

function setupKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    // Ignore shortcuts when typing inside inputs/textareas or modal is open
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const modalOpen = document.getElementById('modal-root')?.classList.contains('open');

    if (e.altKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      if (!modalOpen) openCalculatorModal();
      return;
    }

    if (isTyping || modalOpen) return;

    if (store.currentView === 'session' && store.activeSession && !store.activeSession.timerSnapshot.paused) {
      const key = e.key.toLowerCase();
      if (['a', 'b', 'c', 'd'].includes(key)) {
        const idx = key.charCodeAt(0) - 97;
        store.selectAnswer(idx);
      } else if (key === 'h') {
        const res = store.useHintOnCurrent();
        if (res.ok) showToast(`Hint applied: Incorrect choice ${res.letter} removed.`, 'gold');
        else if (res.reason) showToast(res.reason, 'warning');
      } else if (key === 'r') {
        const res = store.retryCurrentQuestion();
        if (res.ok) showToast('Question reset — try again to update your score.', 'info');
      } else if (key === 'f') {
        const q = store.activeSession.items[store.activeSession.currentIndex];
        if (q) {
          const flagged = store.toggleFlag(q.id);
          showToast(flagged ? `Question ${q.id} flagged.` : `Flag removed from ${q.id}.`, 'info');
        }
      } else if (e.key === 'ArrowRight') {
        store.goToQuestion(store.activeSession.currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        store.goToQuestion(store.activeSession.currentIndex - 1);
      }
    }
  });
}

async function bootstrap() {
  hydrateStaticIcons();
  setupWindowControls();
  setupKeyboardShortcuts();

  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setView(btn.dataset.view);
    });
  });

  store.subscribe(() => {
    renderCurrentView();
  });

  store.subscribeTimer((snapshot) => {
    if (store.currentView === 'session') {
      updateSessionTimerDOM(snapshot);
    }
  });

  await store.init();
}

bootstrap();

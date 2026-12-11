import { SUBJECTS, SUBJECT_CATEGORIES } from '../../data/subjects.js';
import { store } from '../state.js';
import { isAndroidNative } from '../storage.js';
import { icon } from '../components/icons.js';

export const APP_VERSION = '1.4.0';

export function renderAboutView(container) {
  const overall = store.getOverallStats();
  const platformBadge = isAndroidNative() ? 'Android' : 'Windows';

  container.innerHTML = `
    <div class="view-page about-page">
      <!-- App Identity & Developer Card -->
      <section class="about-hero">
        <svg class="about-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="AMT Reviewer Logo">
          <rect x="8" y="8" width="496" height="496" rx="108" fill="#0B1F44"/>
          <rect x="23" y="23" width="466" height="466" rx="88" fill="#102A5C" stroke="#F2B705" stroke-width="14"/>
          <text x="256" y="295" text-anchor="middle" fill="#FFFFFF" font-family="Segoe UI, DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="162" letter-spacing="4">AMT</text>
          <rect x="106" y="334" width="300" height="18" rx="9" fill="#F2B705"/>
        </svg>
        <div class="about-hero-text">
          <div class="about-version-row">
            <h1 class="page-title">AMT Reviewer</h1>
            <span class="pill-gold">v${APP_VERSION} &middot; ${platformBadge}</span>
            <span class="pill-navy">Licensed to AAP, Inc.</span>
          </div>
          <p class="page-subtitle">
            Minimalist Aircraft Maintenance Technician licensure exam reviewer adapted from AE Prepware principles for offline Windows &amp; Android study with Streamlit Master Database Sync.
          </p>
          <div class="developer-credit-box">
            <span class="dev-label">DEVELOPERS</span>
            <div class="dev-list">
              <strong class="dev-name">James Harvey A. Roselada, A&amp;P</strong>
              <strong class="dev-name">Engr. Marlou T. Dy, MSc</strong>
            </div>
            <span class="dev-role">Aviation Maintenance &amp; Aeronautical Engineering Review Suite</span>
          </div>
        </div>
      </section>

      <!-- Institutional License & Authorized Usage -->
      <section class="panel-card license-panel">
        <div class="panel-head">
          <h2>License &amp; Authorized Institutional Usage</h2>
          <span class="pill-gold">Educational License</span>
        </div>
        <div class="license-box">
          <div class="license-org-row">
            <span class="meta-k">Authorized Institution</span>
            <strong class="license-org-name">Aeronautical Academy of the Philippines (AAP), Inc.</strong>
          </div>
          <p class="license-text">
            This software and its accompanying review tools are licensed for the exclusive educational, academic, and
            Aircraft Maintenance Technician (AMT) licensure review usage of enrolled students, faculty, and authorized
            personnel of <strong>Aeronautical Academy of the Philippines (AAP), Inc.</strong>
          </p>
          <ul class="license-terms">
            <li><strong>Permitted Use:</strong> Offline installation, classroom instruction, self-paced practice testing, Master Database synchronization, and local progress backup on authorized Windows PCs and Android devices for AAP, Inc. academic and board/licensure review programs.</li>
            <li><strong>Restrictions:</strong> Commercial resale, unauthorized public redistribution of institutional question datasets, or removal of developer and institutional notices is prohibited without written authorization from the developers and Aeronautical Academy of the Philippines (AAP), Inc.</li>
            <li><strong>Educational Disclaimer:</strong> Provided &ldquo;AS IS&rdquo; strictly as a licensure study aid. It does not replace official CAAP/PCAR regulations, manufacturer-approved maintenance manuals, or governing aviation authority directives, and makes no pass guarantee.</li>
          </ul>
          <div class="license-footer">
            &copy; 2026 James Harvey A. Roselada, A&amp;P &amp; Engr. Marlou T. Dy, MSc &middot; Licensed for Aeronautical Academy of the Philippines (AAP), Inc.
          </div>
        </div>
      </section>

      <!-- Core Development Principle -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Core Principle: Commitment &middot; Competence &middot; Readiness</h2>
        </div>
        <div class="pillars-grid">
          <div class="pillar-card">
            <strong>Commitment</strong>
            <p>Build a sustainable daily review habit with streak tracking, save-and-resume unfinished sessions, and distraction-free study blocks.</p>
          </div>
          <div class="pillar-card">
            <strong>Competence</strong>
            <p>Strengthen active recall through Leitner 4-box spaced repetition, missed-item re-queueing, hint elimination, and instant per-question retry.</p>
          </div>
          <div class="pillar-card">
            <strong>Readiness</strong>
            <p>Keep remaining subject and topic gaps visible with first-attempt accuracy tracking, timed exam simulations, and missed-first session reviews.</p>
          </div>
        </div>
      </section>

      <!-- Official Exam Blueprint -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>AMT Licensure Exam Blueprint</h2>
          <span class="muted">${overall.totalBank} total questions currently loaded</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Subject</th>
                <th>Typical Items</th>
                <th>Time Allocation</th>
                <th>Loaded Bank</th>
              </tr>
            </thead>
            <tbody>
              ${SUBJECTS.map((sub) => {
                const cat = SUBJECT_CATEGORIES.find((c) => c.id === sub.category);
                const count = store.getQuestionsBySubject(sub.id).length;
                return `
                  <tr>
                    <td class="muted">${cat ? cat.name : sub.category}</td>
                    <td><strong>${sub.name}</strong></td>
                    <td class="mono">${sub.officialItemCount} items</td>
                    <td>${sub.timeAllocationLabel}</td>
                    <td class="mono">${count > 0 ? `<strong>${count}</strong>` : '<span class="muted">0 (Blank)</span>'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Privacy, Offline Storage & Security -->
      <section class="panel-card">
        <div class="panel-head">
          <h2>Privacy &amp; Security</h2>
        </div>
        <div class="about-security-list">
          <div class="sec-item">
            ${icon('shield')}
            <div>
              <strong>100% Offline &amp; Private</strong>
              <p>All scores, spaced-repetition schedules, study notes, and imported Excel datasets stay locally on your Windows PC. No accounts, telemetry, or external network calls are required.</p>
            </div>
          </div>
          <div class="sec-item">
            ${icon('check')}
            <div>
              <strong>Hardened Desktop Runtime</strong>
              <p>Runs with Electron renderer sandboxing, strict Content-Security-Policy (no <code>eval</code>), XSS-escaped rendering for imported datasets, and atomic local file saves.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;
}

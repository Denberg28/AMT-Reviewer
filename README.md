# AMT Reviewer — Windows Prepware Edition

A Windows desktop licensure exam reviewer for **Aircraft Maintenance Technicians (AMT)** patterned after **AE / ASA Prepware** features, styled in a crisp **White, Navy Blue, and Golden Yellow** aviation theme.

## Subjects & Exam Blueprint

| Subject Category | Subjects Included | Typical Item Count | Typical Allocation | Sample Questions Included |
| :--- | :--- | :--- | :--- | :--- |
| **Core Subjects** | Air Law & Airworthiness | 30 items | ~1 hour (60 min) | 5 sample items |
| **Core Subjects** | Natural Science & Aircraft General Knowledge | 30 items | ~1 hour (60 min) | 5 sample items |
| **Core Subjects** | Aircraft Engineering | 30 items | ~1 hour (60 min) | 5 sample items |
| **Core Subjects** | Aircraft Maintenance | 30 items | ~1 hour (60 min) | 5 sample items |
| **Core Subjects** | Human Performance | 30 items | ~1 hour (60 min) | 5 sample items |
| **Rating Subjects** | Airframe | 50 items | ~1 to 1.5 hours (90 min) | 5 sample items |
| **Rating Subjects** | Powerplant | 50 items | ~1 to 1.5 hours (90 min) | 5 sample items |

> **Total sample test bank:** 35 technically verified AMT questions (5 per subject). Use the built-in **Question Bank Manager** to add more questions or import/export full JSON banks anytime.

## Key Features

- **AE Prepware Study & Practice Exam Modes**
  - **Study Mode**: Instant feedback, detailed technical explanations, PCAR/FAA/ICAO reference citations, live score updates, per-question Retry, and study notes.
  - **Practice Exam Mode**: Timed testing-center simulation with official exam allocations (60m Core / 90m Rating), proportional sample timers, or custom durations, plus end-of-test score reports.
- **Hint Feature (Remove 1 Incorrect Answer)**: Press **Hint** (or `H`) to eliminate one incorrect answer choice with a clear visual strike-through.
- **Retry Feature**:
  - **Per-Question Retry** (`R`) in Study Mode to clear an attempt and immediately recalculate your live score.
  - **Retry Missed Questions** after any session or from the History & Analytics screen.
  - **Retry Full Session** to retake a subject fresh while keeping past attempts logged.
- **Live Score Updates & Performance Analytics**: Real-time score readout during Study Mode, per-subject accuracy bars, best/latest score tracking, pass/fail thresholds (default 70%), and printable score reports.
- **Countdown Timer & Pause/Resume**: Official allocation countdown with low-time warnings, elapsed clock, pause/resume privacy curtain, and automatic grading on expiration.
- **Prepware Utilities**: Question Palette navigator, Flag for Review (`F`), Per-Question Study Notes, Keyword Question Search, Built-in AMT Calculator & Quick Formulas (`Alt+C`), and Question Bank Import/Export (JSON).
- **Offline Windows Desktop Storage**: Saves all scores, exam history, notes, flags, and custom questions locally in `%APPDATA%\AMT-Reviewer\amt-reviewer-data.json`.

## Running & Building on Windows 10 / 11

### Prerequisites
- [Node.js 20+ or 22+](https://nodejs.org/) installed on Windows.

### Quick Run on Windows
Double-click **`RUN_WINDOWS.bat`**, or run in Command Prompt / PowerShell:
```powershell
npm install
npm start
```

### Build Windows Installer (`.exe`) & Portable `.exe`
Double-click **`BUILD_WINDOWS.bat`**, or run:
```powershell
npm install
npm run dist:win
```
The compiled Windows `.exe` installer and portable executable will be output in the `release/` folder. You can also download automated Windows `.exe` builds from the repository's **GitHub Actions** (`Build Windows Installer` workflow).

## Keyboard Shortcuts
| Shortcut | Action |
| :--- | :--- |
| `A` / `B` / `C` / `D` | Select answer choice |
| `H` | Use Hint (remove 1 incorrect answer) |
| `R` | Retry current question |
| `F` | Flag / unflag question for review |
| `←` / `→` | Previous / Next question |
| `Alt + C` | Open AMT Calculator & Quick Formulas |

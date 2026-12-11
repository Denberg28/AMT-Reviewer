# AMT Reviewer — Windows Prepware Edition

**Developers:** James Harvey A. Roselada, A&P · Engr. Marlou T. Dy, MSc  
**Licensed for:** Aeronautical Academy of the Philippines (AAP), Inc. (see [LICENSE](LICENSE))

A Windows desktop licensure exam reviewer for **Aircraft Maintenance Technicians (AMT)** patterned after **AE / ASA Prepware** features, styled in a crisp **White, Navy Blue, and Golden Yellow** aviation theme.

## Subjects & Exam Blueprint

| Subject Category | Subject | Typical Item Count | Typical Allocation | Loaded Question Bank |
| :--- | :--- | :--- | :--- | :--- |
| **Core Subjects** | Air Law & Airworthiness | 30 items | ~1 hour (60 min) | Blank (upload via Excel/JSON) |
| **Core Subjects** | Natural Science & Aircraft General Knowledge | 30 items | ~1 hour (60 min) | Blank (upload via Excel/JSON) |
| **Core Subjects** | Aircraft Engineering | 30 items | ~1 hour (60 min) | Blank (upload via Excel/JSON) |
| **Core Subjects** | Aircraft Maintenance | 30 items | ~1 hour (60 min) | Blank (upload via Excel/JSON) |
| **Core Subjects** | Human Performance | 30 items | ~1 hour (60 min) | Blank (upload via Excel/JSON) |
| **Rating Subjects** | Airframe | 50 items | ~1 to 1.5 hours (90 min) | Blank (upload via Excel/JSON) |
| **Rating Subjects** | Powerplant | 50 items | ~1 to 1.5 hours (90 min) | **901 questions** (from `database/POWERPLANT REVIEWER-.2.pdf`) |

## Excel Dataset Template & Import / Export

A compatible Excel template is included at **`database/AMT-Reviewer-Template.xlsx`** (and can also be downloaded directly from inside the app under **Question Bank → Download Excel Template (.xlsx)**).

### Template Columns (`Questions` Sheet)
| Column | Required | Notes |
| :--- | :---: | :--- |
| `Subject` | Optional* | Subject name (dropdown included on sheet). *If left blank, rows import into the currently selected subject tab.* |
| `Topic` | Optional | Sub-topic (e.g., `Turbine Engines`, `Hydraulic Systems`) |
| `Question` | **Yes** | Question stem (supports multi-line statements) |
| `Choice A` | **Yes** | Option A text |
| `Choice B` | **Yes** | Option B text |
| `Choice C` | Optional | Option C text |
| `Choice D` | Optional | Leave blank for 3-choice FAA/CAAP exams |
| `Correct Answer` | **Yes** | `A`, `B`, `C`, or `D` (also accepts `1`–`4` or exact answer text) |
| `Explanation` | Optional | Shown in Study Mode and Review |
| `Reference` | Optional | Source/handbook citation |
| `ID` | Optional | Auto-generated if omitted |

- **Import**: Upload `.xlsx`, `.xls`, `.csv`, or `.json` datasets with **Append** or **Replace existing subject** options.
- **Export**: Export any single subject or the entire question bank to `.xlsx` or `.json`.
- A full Excel export of the parsed Powerplant dataset is also available at `database/Powerplant-Dataset.xlsx`.

## Key Features

- **AE Prepware Study & Practice Exam Modes**: Instant feedback & references in Study Mode; timed 30/50-item mock exams in Practice Exam Mode with Topic & Question Count selectors.
- **Hint Feature (Remove 1 Incorrect Answer)**: Eliminates one incorrect choice (`H`).
- **Retry Feature**: Per-question Retry (`R`), Retry Missed Questions, and Retry Full Session with live score recalculation.
- **Live Score Updates & Countdown Timer**: Real-time score readout, official/proportional/custom timers, pause/resume curtain, and printable score reports.
- **Prepware Utilities**: Question Palette, Flag for Review (`F`), Per-Question Study Notes, Paginated Keyword Search, Built-in AMT Calculator (`Alt+C`), and offline Windows AppData persistence (`%APPDATA%\AMT-Reviewer\amt-reviewer-data.json`).

## Running & Building on Windows 10 / 11

- **Quick Run**: Double-click `RUN_WINDOWS.bat` (or `npm install && npm start`).
- **Build Installer & Portable `.exe`**: Double-click `BUILD_WINDOWS.bat` (or `npm install && npm run dist:win`).
- **GitHub Releases**: Pushing a `v*` tag automatically builds `AMT-Reviewer-<ver>-Setup.exe` and `AMT-Reviewer-<ver>-Portable.exe` via GitHub Actions and publishes them to Releases.

# AMT Reviewer — Streamlit Master Database & Sync Hub

Central repository for managing the **AMT Reviewer** Master Database across all 7 AMT licensure subjects (5 Core + 2 Rating), uploading new offline databases into the Master Database, and syncing updates to offline Windows desktop installations.

## Quick Start (Local / School LAN)

```bash
pip install -r hub/requirements.txt
streamlit run hub/app.py
```

Or double-click **`RUN_HUB.bat`** on Windows.

## Deploy to Streamlit Community Cloud

1. Go to [share.streamlit.io](https://share.streamlit.io) and connect **`Denberg28/AMT-Reviewer`**.
2. Set **Main file path** to `streamlit_app.py` (or `hub/app.py`) and **Branch** to `main`.
3. Add **Secrets** (TOML) under App Settings:
   ```toml
   AMT_HUB_ADMIN_PASSCODE = "your-strong-faculty-passcode"
   GITHUB_TOKEN = "ghp_your_repo_write_token"
   GITHUB_REPO = "Denberg28/AMT-Reviewer"
   GITHUB_BRANCH = "main"
   ```
   - `AMT_HUB_ADMIN_PASSCODE` protects the **Upload to Master DB** workspace.
   - `GITHUB_TOKEN` (optional) enables **atomic GitHub commits** whenever faculty upload an offline database or edit questions so every offline Windows desktop app can pull the updated `database/bank-sync.json` immediately.

## Offline ↔ Master Synchronization Workflows

- **Sync Master → Offline Desktop (1-Click Online)**: Open **AMT Reviewer Desktop → Question Bank → Sync Now**. Pulls `database/bank-sync.json` over HTTPS while keeping personal mastery boxes, scores, notes, flags, and custom questions untouched.
- **Sync Master → Offline Desktop (USB / Air-Gapped)**: Download `AMT-Bank-Sync-v*.json` (or `.xlsx`) from the **Sync Hub** page and import it via **Question Bank → Import Excel / CSV / JSON**.
- **Upload New Offline Database → Master Database (via Streamlit)**:
  1. In **AMT Reviewer Desktop → Question Bank**, click **Export Offline DB for Hub (.json)** (or export Excel `.xlsx`).
  2. Click **Open Streamlit Hub** (or open your deployed Streamlit URL).
  3. Go to **Upload to Master DB** → unlock Admin Mode → upload the exported file in **Upload Offline DB → Master**.
  4. Review the automatic **New / Updated / Unchanged** diff preview per subject, choose your merge strategy (**Merge / Upsert**, **Append New Only**, **Replace Affected Subjects**, or **Replace Entire Master**), and click **Publish to Master Database**.
- **Device-to-Device Progress Transfer**: Export `AMT-Progress-Backup-*.json` from **Settings → Export Progress Backup**, inspect or merge two PCs in **Progress Transfer**, and import back into AMT Reviewer Desktop.

---
Developed by **James Harvey A. Roselada, A&P** & **Engr. Marlou T. Dy, MSc** · Licensed exclusively for **Aeronautical Academy of the Philippines (AAP), Inc.**

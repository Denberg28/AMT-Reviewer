"""AMT Reviewer — Streamlit Master Database & Sync Hub."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pandas as pd
import streamlit as st

HUB_DIR = Path(__file__).resolve().parent
if str(HUB_DIR) not in sys.path:
    sys.path.insert(0, str(HUB_DIR))

from bank_io import (  # noqa: E402
    DEFAULT_BRANCH,
    DEFAULT_REPO,
    LETTERS,
    SUBJECT_BY_ID,
    SUBJECT_ORDER,
    audit_bank,
    balance_subject_choices,
    build_sync_payload,
    diff_uploaded_bank,
    export_questions_to_xlsx_bytes,
    load_all_questions,
    merge_progress_backups,
    merge_uploaded_bank,
    parse_uploaded_dataset,
    publish_bank_to_github,
    save_bank_files,
    shuffle_question_choices_deterministic,
    summarize_progress_backup,
    verify_admin_passcode,
)


def get_secret(key: str, default: str = "") -> str:
    try:
        if key in st.secrets:
            return str(st.secrets[key]).strip()
    except Exception:
        pass
    return os.environ.get(key, default).strip()


st.set_page_config(
    page_title="AMT Reviewer — Master Database & Sync Hub",
    page_icon="AMT",
    layout="wide",
    initial_sidebar_state="expanded",
)

# White, Navy Blue (#0B1F44), and Golden Yellow (#F2B705) theme CSS
st.markdown(
    """
    <style>
      .stApp { background-color: #F7F9FC; color: #0B1F44; }
      section[data-testid="stSidebar"] {
        background-color: #0B1F44;
        color: #FFFFFF;
      }
      section[data-testid="stSidebar"] * { color: #EEF3FA; }
      section[data-testid="stSidebar"] hr { border-color: rgba(255,255,255,0.16); }
      .amt-brand-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: #F2B705;
        color: #0B1F44 !important;
        font-weight: 800;
        font-size: 15px;
        letter-spacing: 0.08em;
        padding: 5px 10px;
        border-radius: 7px;
        margin-right: 8px;
      }
      .hub-card {
        background: #FFFFFF;
        border: 1px solid #DCE4F0;
        border-top: 3px solid #0B1F44;
        border-radius: 10px;
        padding: 16px 18px;
        margin-bottom: 12px;
      }
      .hub-card-gold {
        background: #FFFFFF;
        border: 1px solid #E9D99B;
        border-top: 3px solid #F2B705;
        border-radius: 10px;
        padding: 16px 18px;
        margin-bottom: 12px;
      }
      .hub-pill {
        display: inline-block;
        background: #0B1F44;
        color: #F2B705;
        font-weight: 700;
        font-size: 12px;
        padding: 3px 10px;
        border-radius: 999px;
      }
      .hub-meta-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 10px;
        margin-top: 14px;
      }
      .hub-meta-box {
        background: #F7F9FC;
        border: 1px solid #DCE4F0;
        border-radius: 8px;
        padding: 10px 12px;
      }
      .hub-meta-k {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #5C6D8A;
        font-weight: 700;
      }
      .hub-meta-v {
        font-size: 14px;
        color: #0B1F44;
        font-weight: 700;
        margin-top: 3px;
      }
      .hub-license-card {
        background: #FFFDF5;
        border: 1px solid #F2B705;
        border-left: 4px solid #F2B705;
        border-radius: 10px;
        padding: 16px 18px;
        margin-top: 10px;
      }
      .q-card {
        background: #FFFFFF;
        border: 1px solid #E1E7F2;
        border-radius: 8px;
        padding: 14px 16px;
        margin-bottom: 10px;
      }
      .q-ans {
        background: #ECFDF3;
        border: 1px solid #86EFAC;
        color: #15803D;
        border-radius: 6px;
        padding: 6px 10px;
        font-weight: 600;
        margin-top: 8px;
      }
    </style>
    """,
    unsafe_allow_html=True,
)


def get_bank_state() -> tuple[list[dict], dict]:
    if "bank_questions" not in st.session_state:
        st.session_state.bank_questions = load_all_questions()
    questions = st.session_state.bank_questions
    payload = build_sync_payload(questions)
    return questions, payload


def reload_bank_from_disk() -> None:
    st.session_state.bank_questions = load_all_questions()


def persist_bank_changes(questions: list[dict], commit_msg: str | None = None) -> tuple[dict, str | None]:
    payload = save_bank_files(questions)
    st.session_state.bank_questions = payload["questions"]

    gh_token = get_secret("GITHUB_TOKEN")
    gh_repo = get_secret("GITHUB_REPO", DEFAULT_REPO)
    gh_branch = get_secret("GITHUB_BRANCH", DEFAULT_BRANCH)
    published_note = None
    if gh_token:
        res = publish_bank_to_github(
            questions=payload["questions"],
            sync_payload=payload,
            repo=gh_repo,
            branch=gh_branch,
            token=gh_token,
            commit_message=commit_msg,
        )
        published_note = f"Published to Master GitHub Repository ({gh_repo}@{gh_branch}, commit `{res['commitSha'][:7]}`)."
    return payload, published_note


# --- SIDEBAR ---
questions, sync_payload = get_bank_state()
audit = audit_bank(questions)
repo_name = get_secret("GITHUB_REPO", DEFAULT_REPO)
repo_branch = get_secret("GITHUB_BRANCH", DEFAULT_BRANCH)
live_sync_url = f"https://raw.githubusercontent.com/{repo_name}/{repo_branch}/database/bank-sync.json"

with st.sidebar:
    st.markdown(
        '<div style="display:flex;align-items:center;margin-bottom:4px;">'
        '<span class="amt-brand-badge">AMT</span>'
        '<strong style="font-size:17px;color:#FFFFFF;">Reviewer Hub</strong>'
        '</div>',
        unsafe_allow_html=True,
    )
    st.caption("Master Database & Sync · AAP, Inc.")
    st.divider()

    page = st.radio(
        "Navigation",
        ["Sync Hub", "Upload to Master DB", "Browse & Audit", "Progress Transfer", "About"],
        label_visibility="collapsed",
    )

    st.divider()
    st.caption(f"**Master Version:** `v{sync_payload['bankVersion']}`")
    st.caption(f"**Master Items:** `{sync_payload['totalQuestions']}` across 7 subjects")
    st.caption(f"**Checksum:** `{sync_payload['sha256'][:10]}`")
    if st.session_state.get("is_admin"):
        st.success("Admin Mode Active")
        if st.button("Lock Admin", use_container_width=True):
            st.session_state.is_admin = False
            st.rerun()


# --- PAGE 1: SYNC HUB ---
if page == "Sync Hub":
    st.title("AMT Master Database & Sync Hub")
    st.caption("Central Aircraft Maintenance Technician (AMT) licensure question repository and offline desktop synchronization.")

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Master Version", f"v{sync_payload['bankVersion']}")
    c2.metric("Master Questions", sync_payload["totalQuestions"])
    c3.metric("Populated Subjects", f"{sum(1 for s in audit['perSubject'].values() if s['count'] > 0)} / 7")
    c4.metric("Checksum", sync_payload["sha256"][:8])

    st.markdown("### Offline Desktop Synchronization")
    sync_col1, sync_col2 = st.columns([1.25, 1])

    with sync_col1:
        st.markdown(
            """
            <div class="hub-card">
              <strong>1-Click Sync from Master (Inside AMT Reviewer Desktop)</strong>
              <p style="margin:6px 0 0;color:#475875;font-size:13.5px;">
                Open <strong>AMT Reviewer Desktop → Question Bank → Sync Now</strong>.
                Your Windows desktop app pulls the latest master database over HTTPS and keeps working 100% offline while preserving all personal mastery scores, notes, flags, and custom questions.
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        st.text_input("Live Master Sync URL (pre-configured in AMT Reviewer Desktop)", value=live_sync_url, disabled=True)

        st.markdown(
            """
            <div class="hub-card-gold">
              <strong>Upload New Offline Database → Master Database</strong>
              <p style="margin:6px 0 0;color:#475875;font-size:13.5px;">
                Added or updated questions offline on a PC? Export via <strong>AMT Reviewer Desktop → Question Bank → Export Offline DB for Hub (.json)</strong> (or Excel <code>.xlsx</code>), then switch to the <strong>Upload to Master DB</strong> tab on the left to preview changes and publish to the Master Database.
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )

    with sync_col2:
        st.markdown(
            """
            <div class="hub-card">
              <strong>Offline USB / File Sync Packs</strong>
              <p style="margin:6px 0 0;color:#475875;font-size:13.5px;">
                No internet on the study PC? Download a Master sync pack below and import it via <strong>Question Bank → Import Excel / CSV / JSON</strong>.
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        full_json_bytes = (json.dumps(sync_payload, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
        full_xlsx_bytes = export_questions_to_xlsx_bytes(questions)
        tmpl_xlsx_bytes = export_questions_to_xlsx_bytes([], template_only=True)

        b1, b2 = st.columns(2)
        b1.download_button(
            "Full Sync (.json)",
            data=full_json_bytes,
            file_name=f"AMT-Bank-Sync-v{sync_payload['bankVersion']}.json",
            mime="application/json",
            use_container_width=True,
            type="primary",
        )
        b2.download_button(
            "Full Bank (.xlsx)",
            data=full_xlsx_bytes,
            file_name=f"AMT-Bank-v{sync_payload['bankVersion']}.xlsx",
            mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            use_container_width=True,
        )
        st.download_button(
            "Blank Excel Template (.xlsx)",
            data=tmpl_xlsx_bytes,
            file_name="AMT-Reviewer-Template.xlsx",
            mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            use_container_width=True,
        )

    st.markdown("### AMT Subject Inventory & Per-Subject Sync")
    rows = []
    for sid in SUBJECT_ORDER:
        info = audit["perSubject"][sid]
        d = info["dist"]
        rows.append(
            {
                "Category": info["category"],
                "Subject": info["name"],
                "Exam Items": info["officialItemCount"],
                "Exam Time": info["timeAllocation"],
                "Loaded Items": info["count"],
                "Topics": info["topicCount"],
                "A / B / C / D": f"{d[0]} / {d[1]} / {d[2]} / {d[3]}",
            }
        )
    st.dataframe(pd.DataFrame(rows), use_container_width=True, hide_index=True)

    with st.expander("Download Individual Subject Sync Pack"):
        sub_choice = st.selectbox(
            "Choose Subject",
            SUBJECT_ORDER,
            format_func=lambda sid: f"{SUBJECT_BY_ID[sid]['name']} ({audit['perSubject'][sid]['count']} items)",
        )
        sub_qs = [q for q in questions if q.get("subjectId") == sub_choice]
        sub_payload = build_sync_payload(sub_qs, bank_version=sync_payload["bankVersion"])
        sc1, sc2 = st.columns(2)
        sc1.download_button(
            f"Download {SUBJECT_BY_ID[sub_choice]['shortName']} (.json)",
            data=(json.dumps(sub_payload, indent=2, ensure_ascii=False) + "\n").encode("utf-8"),
            file_name=f"AMT-{sub_choice}-v{sync_payload['bankVersion']}.json",
            mime="application/json",
            use_container_width=True,
            disabled=len(sub_qs) == 0,
        )
        sc2.download_button(
            f"Download {SUBJECT_BY_ID[sub_choice]['shortName']} (.xlsx)",
            data=export_questions_to_xlsx_bytes(sub_qs),
            file_name=f"AMT-{sub_choice}-v{sync_payload['bankVersion']}.xlsx",
            mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            use_container_width=True,
            disabled=len(sub_qs) == 0,
        )


# --- PAGE 2: UPLOAD TO MASTER DB (ADMIN) ---
elif page == "Upload to Master DB":
    st.title("Upload Offline Database & Manage Master Bank")
    st.caption("Upload offline databases from AMT Reviewer Desktop or Excel templates into the Master Database and publish live sync updates.")

    expected_passcode = get_secret("AMT_HUB_ADMIN_PASSCODE", "aap-admin-2026")
    is_default_pass = expected_passcode == "aap-admin-2026"

    if not st.session_state.get("is_admin"):
        st.info("Enter the faculty admin passcode to upload offline databases, edit questions, or publish Master Database updates.")
        if is_default_pass:
            st.caption("Local dev note: set `AMT_HUB_ADMIN_PASSCODE` in Streamlit secrets or environment before public deployment.")
        with st.form("admin_login_form"):
            entered = st.text_input("Admin Passcode", type="password")
            submitted = st.form_submit_button("Unlock Master Database Admin", type="primary")
            if submitted:
                if verify_admin_passcode(entered, expected_passcode):
                    st.session_state.is_admin = True
                    st.rerun()
                else:
                    st.error("Invalid passcode.")
        st.stop()

    gh_configured = bool(get_secret("GITHUB_TOKEN"))
    if gh_configured:
        st.success(f"GitHub auto-publish connected (`{repo_name}@{repo_branch}`). Publishing updates the Master Database and immediately notifies offline desktop apps.")
    else:
        st.info("Running in local file mode. Changes save atomically to `src/data/questions/*.json` and `database/bank-sync.json`. Add `GITHUB_TOKEN` in Streamlit secrets for automatic GitHub Master publishing.")

    t_upload, t_add, t_edit, t_tools = st.tabs([
        "Upload Offline DB -> Master",
        "Add Question",
        "Edit / Delete",
        "Balance & Sync Manifest",
    ])

    with t_upload:
        st.subheader("Upload Offline Database to Master Database")
        st.write(
            "Upload an offline database exported from **AMT Reviewer Desktop** (`Export Offline DB for Hub (.json)` or `.xlsx`) "
            "or a filled **AMT Excel Template** (`.xlsx` / `.csv`). Review the diff preview below before publishing to Master."
        )

        u1, u2 = st.columns([1, 1.35])
        default_sub = u1.selectbox(
            "Fallback Subject (if blank in file)",
            SUBJECT_ORDER,
            format_func=lambda s: SUBJECT_BY_ID[s]["name"],
            key="upload_fallback_sub",
        )
        merge_strategy = u2.selectbox(
            "Master Merge Strategy",
            [
                "upsert",
                "append",
                "replace_affected",
                "replace_all",
            ],
            format_func=lambda m: {
                "upsert": "Merge / Upsert into Master (Recommended — adds new & updates matching IDs)",
                "append": "Append New Items Only (skips exact duplicates, keeps all existing Master items)",
                "replace_affected": "Replace Affected Subjects (overwrites only subjects present in uploaded file)",
                "replace_all": "Replace Entire Master Database (overwrites all 7 subjects)",
            }[m],
        )
        shuffle_imp = st.checkbox("Randomize A–D answer choices on uploaded items", value=False)
        imp_file = st.file_uploader(
            "Select Offline Database File (.json, .xlsx, .csv)",
            type=["json", "xlsx", "csv"],
            key="offline_master_upload",
        )

        if imp_file is not None:
            try:
                parsed_qs, skipped, fmt = parse_uploaded_dataset(
                    imp_file.name,
                    imp_file.getvalue(),
                    default_subject_id=default_sub,
                )
                st.info(f"Parsed **{len(parsed_qs)}** valid items from `{fmt}` ({skipped} skipped).")

                if parsed_qs:
                    diff = diff_uploaded_bank(questions, parsed_qs)
                    dm1, dm2, dm3, dm4 = st.columns(4)
                    dm1.metric("New Items", diff["newItems"])
                    dm2.metric("Updated Existing", diff["updatedItems"])
                    dm3.metric("Unchanged", diff["unchangedItems"])
                    dm4.metric("Subjects Affected", len(diff["affectedSubjects"]))

                    diff_rows = []
                    for sid in diff["affectedSubjects"]:
                        b = diff["bySubject"][sid]
                        current_cnt = audit["perSubject"][sid]["count"]
                        diff_rows.append(
                            {
                                "Subject": SUBJECT_BY_ID[sid]["name"],
                                "Current Master": current_cnt,
                                "Uploaded": b["total"],
                                "New": b["new"],
                                "Updated": b["updated"],
                                "Unchanged": b["unchanged"],
                            }
                        )
                    st.dataframe(pd.DataFrame(diff_rows), use_container_width=True, hide_index=True)

                    with st.expander(f"Preview Uploaded Questions (first {min(20, len(parsed_qs))} of {len(parsed_qs)})"):
                        preview_df = pd.DataFrame(
                            [
                                {
                                    "ID": q["id"] or "(auto)",
                                    "Subject": SUBJECT_BY_ID[q["subjectId"]]["shortName"],
                                    "Topic": q["topic"],
                                    "Question": q["question"][:90],
                                    "Answer": LETTERS[q["correctIndex"]],
                                }
                                for q in parsed_qs[:20]
                            ]
                        )
                        st.dataframe(preview_df, use_container_width=True, hide_index=True)

                    commit_note = st.text_input(
                        "Publish Note / Commit Message (optional)",
                        value=f"Upload offline database ({imp_file.name}, {len(parsed_qs)} items, mode={merge_strategy})",
                    )

                    confirm_ok = True
                    if merge_strategy == "replace_all":
                        confirm_ok = st.checkbox(
                            "I confirm I want to replace the entire Master Database across all 7 subjects.",
                            value=False,
                        )

                    if st.button(
                        f"Publish {len(parsed_qs)} Items to Master Database",
                        type="primary",
                        disabled=not confirm_ok,
                    ):
                        to_apply = (
                            [shuffle_question_choices_deterministic(q, salt=imp_file.name) for q in parsed_qs]
                            if shuffle_imp
                            else parsed_qs
                        )
                        merged_master = merge_uploaded_bank(questions, to_apply, mode=merge_strategy)
                        payload, gh_note = persist_bank_changes(
                            merged_master,
                            commit_msg=commit_note.strip() or None,
                        )
                        st.success(
                            f"Published to Master Database! Version is now `v{payload['bankVersion']}` "
                            f"({payload['totalQuestions']} total questions)."
                        )
                        if gh_note:
                            st.info(gh_note)
                        st.rerun()
            except Exception as exc:
                st.error(f"Upload error: {exc}")

    with t_add:
        with st.form("add_q_form"):
            c_sub, c_topic = st.columns([1.2, 1.2])
            new_sub = c_sub.selectbox("Subject", SUBJECT_ORDER, format_func=lambda s: SUBJECT_BY_ID[s]["name"])
            new_topic = c_topic.text_input("Topic", placeholder="e.g., PCAR Part 5, Hydraulic Systems, Turbine Engines")
            new_ref = st.text_input("Reference / Handbook (optional)", placeholder="e.g., FAA-H-8083-31A / PCAR Part 2")
            new_stem = st.text_area("Question Stem", height=90)
            ch_cols = st.columns(2)
            ch_a = ch_cols[0].text_input("Choice A")
            ch_b = ch_cols[1].text_input("Choice B")
            ch_c = ch_cols[0].text_input("Choice C (optional)")
            ch_d = ch_cols[1].text_input("Choice D (optional)")
            r1, r2 = st.columns([0.8, 1.2])
            correct_ltr = r1.selectbox("Correct Answer", LETTERS)
            auto_shuf = r2.checkbox("Randomize A–D slot on save", value=False)
            new_exp = st.text_area("Explanation (optional)", height=70)

            if st.form_submit_button("Add & Publish to Master", type="primary"):
                choices = [c.strip() for c in (ch_a, ch_b, ch_c, ch_d) if c.strip()]
                c_idx = LETTERS.index(correct_ltr)
                if not new_stem.strip() or len(choices) < 2 or c_idx >= len(choices):
                    st.error("Provide a question stem, at least 2 choices, and a valid correct letter.")
                else:
                    entry = {
                        "id": "",
                        "subjectId": new_sub,
                        "topic": new_topic.strip() or "General",
                        "reference": new_ref.strip(),
                        "question": new_stem.strip(),
                        "choices": choices,
                        "correctIndex": c_idx,
                        "explanation": new_exp.strip(),
                    }
                    if auto_shuf:
                        entry = shuffle_question_choices_deterministic(entry, salt=str(len(questions)))
                    updated = list(questions) + [entry]
                    payload, gh_note = persist_bank_changes(updated, commit_msg=f"Add AMT question to {new_sub}")
                    st.success(f"Saved! Master Bank is now `v{payload['bankVersion']}` ({payload['totalQuestions']} items).")
                    if gh_note:
                        st.info(gh_note)
                    st.rerun()

    with t_edit:
        e_sub = st.selectbox("Filter Subject", SUBJECT_ORDER, format_func=lambda s: SUBJECT_BY_ID[s]["name"], key="edit_sub")
        sub_items = [q for q in questions if q.get("subjectId") == e_sub]
        if not sub_items:
            st.warning("No questions loaded in this subject yet.")
        else:
            sel_id = st.selectbox(
                "Select Question",
                [q["id"] for q in sub_items],
                format_func=lambda qid: f"{qid} — {next(x['question'] for x in sub_items if x['id'] == qid)[:85]}",
            )
            target = next(q for q in sub_items if q["id"] == sel_id)
            with st.form("edit_q_form"):
                ed_topic = st.text_input("Topic", value=target.get("topic", "General"))
                ed_ref = st.text_input("Reference", value=target.get("reference", ""))
                ed_stem = st.text_area("Question Stem", value=target.get("question", ""), height=90)
                t_choices = list(target.get("choices") or [])
                ec1, ec2 = st.columns(2)
                ed_a = ec1.text_input("Choice A", value=t_choices[0] if len(t_choices) > 0 else "")
                ed_b = ec2.text_input("Choice B", value=t_choices[1] if len(t_choices) > 1 else "")
                ed_c = ec1.text_input("Choice C", value=t_choices[2] if len(t_choices) > 2 else "")
                ed_d = ec2.text_input("Choice D", value=t_choices[3] if len(t_choices) > 3 else "")
                cur_ltr = LETTERS[int(target.get("correctIndex", 0))] if int(target.get("correctIndex", 0)) < 4 else "A"
                ed_ans = st.selectbox("Correct Answer", LETTERS, index=LETTERS.index(cur_ltr))
                ed_exp = st.text_area("Explanation", value=target.get("explanation", ""), height=70)

                b_save, b_del = st.columns(2)
                save_btn = b_save.form_submit_button("Save Changes to Master", type="primary", use_container_width=True)
                del_btn = b_del.form_submit_button("Delete Question", use_container_width=True)

                if save_btn:
                    new_ch = [c.strip() for c in (ed_a, ed_b, ed_c, ed_d) if c.strip()]
                    c_idx = LETTERS.index(ed_ans)
                    if not ed_stem.strip() or len(new_ch) < 2 or c_idx >= len(new_ch):
                        st.error("Check question stem, choices, and correct answer.")
                    else:
                        updated = []
                        for q in questions:
                            if q["id"] == sel_id:
                                updated.append(
                                    {
                                        **q,
                                        "topic": ed_topic.strip() or "General",
                                        "reference": ed_ref.strip(),
                                        "question": ed_stem.strip(),
                                        "choices": new_ch,
                                        "correctIndex": c_idx,
                                        "explanation": ed_exp.strip(),
                                    }
                                )
                            else:
                                updated.append(q)
                        payload, gh_note = persist_bank_changes(updated, commit_msg=f"Edit AMT question {sel_id}")
                        st.success(f"Updated `{sel_id}` · Master `v{payload['bankVersion']}`.")
                        if gh_note:
                            st.info(gh_note)
                        st.rerun()

                if del_btn:
                    updated = [q for q in questions if q["id"] != sel_id]
                    payload, gh_note = persist_bank_changes(updated, commit_msg=f"Remove AMT question {sel_id}")
                    st.warning(f"Deleted `{sel_id}` · Master `v{payload['bankVersion']}`.")
                    if gh_note:
                        st.info(gh_note)
                    st.rerun()

    with t_tools:
        st.subheader("Answer Balance & Master Sync Manifest")
        bal_sub = st.selectbox(
            "Target Scope",
            ["all"] + SUBJECT_ORDER,
            format_func=lambda s: "All 7 AMT Subjects (Full Bank)" if s == "all" else SUBJECT_BY_ID[s]["name"],
        )
        tc1, tc2 = st.columns(2)
        if tc1.button("Randomize & Balance A–D Choices", use_container_width=True):
            balanced = balance_subject_choices(questions, None if bal_sub == "all" else bal_sub)
            payload, gh_note = persist_bank_changes(balanced, commit_msg="Rebalance A-D answer choices")
            st.success(f"Rebalanced choices · Master `v{payload['bankVersion']}`.")
            if gh_note:
                st.info(gh_note)
            st.rerun()

        if tc2.button("Regenerate Master Sync Package & Reload", type="primary", use_container_width=True):
            payload, gh_note = persist_bank_changes(questions, commit_msg="Refresh AMT bank-sync manifest")
            reload_bank_from_disk()
            st.success(f"Sync package refreshed (`v{payload['bankVersion']}`).")
            if gh_note:
                st.info(gh_note)
            st.rerun()


# --- PAGE 3: BROWSE & AUDIT ---
elif page == "Browse & Audit":
    st.title("Browse & Audit Master Question Bank")
    st.caption("Inspect items across all 7 AMT subjects, verify answer keys, and check A–D answer balance.")

    a1, a2, a3, a4 = st.columns(4)
    dg = audit["distGlobal"]
    a1.metric("A / B / C / D", f"{dg[0]} / {dg[1]} / {dg[2]} / {dg[3]}")
    a2.metric("Missing Explanations", audit["missingExplanation"])
    a3.metric("Missing References", audit["missingReference"])
    a4.metric("Duplicate IDs", len(audit["duplicateIds"]))

    f1, f2, f3 = st.columns([1.2, 1, 1.4])
    sub_filter = f1.selectbox(
        "Subject",
        ["all"] + SUBJECT_ORDER,
        format_func=lambda x: "All Subjects" if x == "all" else SUBJECT_BY_ID[x]["name"],
    )
    scoped = questions if sub_filter == "all" else [q for q in questions if q.get("subjectId") == sub_filter]
    topics = sorted({q.get("topic") or "General" for q in scoped})
    topic_filter = f2.selectbox("Topic", ["all"] + topics, format_func=lambda x: "All Topics" if x == "all" else x)
    kw = f3.text_input("Search Keyword / ID", placeholder="e.g., magneto, turbine, PP-0001")

    filtered = scoped
    if topic_filter != "all":
        filtered = [q for q in filtered if (q.get("topic") or "General") == topic_filter]
    if kw.strip():
        q_low = kw.strip().lower()
        filtered = [
            q
            for q in filtered
            if q_low in f"{q.get('id', '')} {q.get('topic', '')} {q.get('question', '')} {' '.join(q.get('choices', []))}".lower()
        ]

    st.caption(f"Showing **{min(len(filtered), 50)}** of **{len(filtered)}** matching items.")
    for q in filtered[:50]:
        ans_idx = int(q.get("correctIndex", 0))
        ans_letter = LETTERS[ans_idx] if 0 <= ans_idx < len(LETTERS) else "A"
        with st.expander(f"[{q['id']}] {SUBJECT_BY_ID[q['subjectId']]['shortName']} · {q['topic']} — {q['question'][:95]}"):
            st.markdown(f"**{q['question']}**")
            for i, ch in enumerate(q.get("choices", [])):
                ltr = LETTERS[i] if i < len(LETTERS) else str(i + 1)
                if i == ans_idx:
                    st.markdown(f"- **{ltr}. {ch}** ✅")
                else:
                    st.markdown(f"- {ltr}. {ch}")
            if q.get("explanation"):
                st.info(f"**Explanation:** {q['explanation']}")
            st.caption(f"Answer: **{ans_letter}** · Ref: {q.get('reference') or '—'}")


# --- PAGE 4: OFFLINE PROGRESS TRANSFER ---
elif page == "Progress Transfer":
    st.title("Offline Progress Sync & Diagnostics")
    st.caption("Inspect an offline desktop progress backup or merge progress across two study PCs.")

    tab_inspect, tab_merge = st.tabs(["Inspect Backup", "Merge Two Devices"])

    with tab_inspect:
        st.write("In **AMT Reviewer Desktop → Settings → Export Progress Backup**, then upload the `.json` file here for a full 7-subject mastery breakdown.")
        up = st.file_uploader("Upload Progress Backup (.json)", type=["json"], key="inspect_backup_file")
        if up is not None:
            try:
                backup = json.loads(up.getvalue().decode("utf-8"))
                summary = summarize_progress_backup(backup, questions)
                m1, m2, m3, m4, m5 = st.columns(5)
                m1.metric("Overall Accuracy", f"{summary['overallAccuracy']}%" if summary["overallAccuracy"] is not None else "—")
                m2.metric("Mastered", summary["mastered"])
                m3.metric("Weak Items", summary["weak"])
                m4.metric("Sessions", summary["sessions"])
                m5.metric("Active Days", summary["activeDays"])

                st.dataframe(pd.DataFrame(summary["perSubject"]), use_container_width=True, hide_index=True)
            except Exception as exc:
                st.error(f"Could not read backup file: {exc}")

    with tab_merge:
        st.write("Studying on both a laptop and a lab PC? Upload both `AMT-Progress-Backup-*.json` files to merge mastery, notes, flags, streaks, and history cleanly.")
        mc1, mc2 = st.columns(2)
        up_a = mc1.file_uploader("Primary Device Backup (.json)", type=["json"], key="merge_a")
        up_b = mc2.file_uploader("Secondary Device Backup (.json)", type=["json"], key="merge_b")

        if up_a is not None and up_b is not None:
            try:
                data_a = json.loads(up_a.getvalue().decode("utf-8"))
                data_b = json.loads(up_b.getvalue().decode("utf-8"))
                merged = merge_progress_backups(data_a, data_b)
                merged_summary = summarize_progress_backup(merged, questions)
                st.success(
                    f"Merged cleanly: {merged_summary['attempted']} attempted items, "
                    f"{merged_summary['mastered']} mastered, {merged_summary['notesCount']} notes, "
                    f"{merged_summary['sessions']} sessions."
                )
                st.download_button(
                    "Download Merged Progress Backup (.json)",
                    data=(json.dumps(merged, indent=2, ensure_ascii=False) + "\n").encode("utf-8"),
                    file_name="AMT-Progress-Backup-Merged.json",
                    mime="application/json",
                    type="primary",
                )
            except Exception as exc:
                st.error(f"Merge failed: {exc}")


# --- PAGE 5: ABOUT ---
elif page == "About":
    st.title("About")
    st.caption("Application details, authorship, and institutional licensing.")

    st.markdown(
        f"""
        <div class="hub-card">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span class="amt-brand-badge">AMT</span>
            <strong style="font-size:20px;color:#0B1F44;">AMT Reviewer — Master Database &amp; Sync Hub</strong>
            <span class="hub-pill">Master v{sync_payload['bankVersion']}</span>
          </div>
          <p style="margin:8px 0 0;color:#475875;">
            Central Aircraft Maintenance Technician (AMT) licensure exam question bank repository, offline-to-master uploader, and desktop synchronization hub.
          </p>
          <div class="hub-meta-grid">
            <div class="hub-meta-box">
              <div class="hub-meta-k">Developed By</div>
              <div class="hub-meta-v">James Harvey A. Roselada, A&amp;P</div>
              <div class="hub-meta-v">Engr. Marlou T. Dy, MSc</div>
            </div>
            <div class="hub-meta-box">
              <div class="hub-meta-k">Licensed For</div>
              <div class="hub-meta-v">Aeronautical Academy of the Philippines (AAP), Inc.</div>
            </div>
            <div class="hub-meta-box">
              <div class="hub-meta-k">Subjects Managed</div>
              <div class="hub-meta-v">5 Core + 2 Rating Subjects (7 Total)</div>
            </div>
            <div class="hub-meta-box">
              <div class="hub-meta-k">Year</div>
              <div class="hub-meta-v">2026</div>
            </div>
          </div>
        </div>

        <div class="hub-license-card">
          <strong style="font-size:15px;color:#0B1F44;">Institutional License &amp; Authorized Use</strong>
          <p style="margin:8px 0 6px;color:#0B1F44;font-size:14px;">
            This software and Master Database Hub are licensed exclusively for the authorized academic, faculty, and student licensure review use of
            <strong>Aeronautical Academy of the Philippines (AAP), Inc.</strong>
          </p>
          <p style="margin:0;color:#475875;font-size:13px;">
            Unauthorized copying, public redistribution, resale, or external commercial deployment outside the Aeronautical Academy of the Philippines (AAP), Inc. is strictly prohibited without prior written authorization.
          </p>
        </div>
        """,
        unsafe_allow_html=True,
    )
    st.caption("© 2026 James Harvey A. Roselada, A&P & Engr. Marlou T. Dy, MSc · Licensed exclusively for Aeronautical Academy of the Philippines (AAP), Inc.")

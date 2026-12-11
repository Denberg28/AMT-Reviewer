"""Core I/O, sync manifest, offline-to-master merge, Excel/CSV/JSON parsing, and GitHub publishing for AMT Reviewer Hub."""

from __future__ import annotations

import base64
import csv
import hashlib
import hmac
import io
import json
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openpyxl import Workbook, load_workbook

REPO_ROOT = Path(__file__).resolve().parent.parent
QUESTIONS_DIR = REPO_ROOT / "src" / "data" / "questions"
SYNC_MANIFEST_PATH = REPO_ROOT / "database" / "bank-sync.json"

DEFAULT_REPO = "Denberg28/AMT-Reviewer"
DEFAULT_BRANCH = "main"
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB safety cap
LETTERS = ["A", "B", "C", "D"]

SUBJECTS: list[dict[str, Any]] = [
    {
        "id": "air-law",
        "prefix": "AL",
        "name": "Air Law & Airworthiness",
        "shortName": "Air Law",
        "category": "Core",
        "officialItemCount": 30,
        "timeAllocation": "~1 hour",
    },
    {
        "id": "natural-science",
        "prefix": "NS",
        "name": "Natural Science & Aircraft General Knowledge",
        "shortName": "Natural Science",
        "category": "Core",
        "officialItemCount": 30,
        "timeAllocation": "~1 hour",
    },
    {
        "id": "aircraft-engineering",
        "prefix": "AE",
        "name": "Aircraft Engineering",
        "shortName": "Engineering",
        "category": "Core",
        "officialItemCount": 30,
        "timeAllocation": "~1 hour",
    },
    {
        "id": "aircraft-maintenance",
        "prefix": "AM",
        "name": "Aircraft Maintenance",
        "shortName": "Maintenance",
        "category": "Core",
        "officialItemCount": 30,
        "timeAllocation": "~1 hour",
    },
    {
        "id": "human-performance",
        "prefix": "HP",
        "name": "Human Performance",
        "shortName": "Human Perf.",
        "category": "Core",
        "officialItemCount": 30,
        "timeAllocation": "~1 hour",
    },
    {
        "id": "airframe",
        "prefix": "AF",
        "name": "Airframe",
        "shortName": "Airframe",
        "category": "Rating",
        "officialItemCount": 50,
        "timeAllocation": "~1 to 1.5 hours",
    },
    {
        "id": "powerplant",
        "prefix": "PP",
        "name": "Powerplant",
        "shortName": "Powerplant",
        "category": "Rating",
        "officialItemCount": 50,
        "timeAllocation": "~1 to 1.5 hours",
    },
]

SUBJECT_BY_ID: dict[str, dict[str, Any]] = {s["id"]: s for s in SUBJECTS}
SUBJECT_ORDER: list[str] = [s["id"] for s in SUBJECTS]

ALIAS_MAP: dict[str, str] = {
    "air law": "air-law",
    "airworthiness": "air-law",
    "pcar": "air-law",
    "natural science": "natural-science",
    "aircraft general knowledge": "natural-science",
    "general knowledge": "natural-science",
    "general": "natural-science",
    "aircraft engineering": "aircraft-engineering",
    "engineering": "aircraft-engineering",
    "aircraft maintenance": "aircraft-maintenance",
    "maintenance": "aircraft-maintenance",
    "human performance": "human-performance",
    "human factors": "human-performance",
    "human perf": "human-performance",
    "airframe": "airframe",
    "powerplant": "powerplant",
}


def resolve_subject_id(raw: Any) -> str | None:
    if raw is None:
        return None
    cleaned = str(raw).strip().lower()
    if not cleaned:
        return None
    for s in SUBJECTS:
        if cleaned in (s["id"], s["prefix"].lower(), s["name"].lower(), s["shortName"].lower()):
            return s["id"]
    for alias, sid in ALIAS_MAP.items():
        if alias in cleaned:
            return sid
    return None


def _normalize_key(k: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(k or "").strip().lower())


def _resolve_correct_index(raw_ans: Any, choices: list[str]) -> int:
    if isinstance(raw_ans, int) and 0 <= raw_ans < len(choices):
        return raw_ans
    cleaned = str(raw_ans if raw_ans is not None else "").strip()
    if not cleaned:
        return -1

    m = re.match(r"^(?:choice\s*|option\s*)?([a-dA-D])\.?$", cleaned)
    if m:
        idx = ord(m.group(1).upper()) - 65
        if 0 <= idx < len(choices):
            return idx

    if re.match(r"^[1-4]$", cleaned):
        idx = int(cleaned) - 1
        if 0 <= idx < len(choices):
            return idx

    lower = cleaned.lower()
    for i, ch in enumerate(choices):
        if ch.strip().lower() == lower:
            return i
    return -1


def normalize_question(raw: dict[str, Any], default_subject_id: str | None = None) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    if raw.get("active") is False or raw.get("retired") is True:
        return None

    q_text = str(raw.get("question") or raw.get("prompt") or "").strip()
    if not q_text:
        return None

    sid = resolve_subject_id(raw.get("subjectId") or raw.get("subject")) or default_subject_id
    if sid not in SUBJECT_BY_ID:
        return None

    raw_choices = raw.get("choices")
    if isinstance(raw_choices, list):
        choices = [str(c).strip() for c in raw_choices if str(c or "").strip()]
    else:
        choices = [
            str(raw.get(k) or "").strip()
            for k in ("choiceA", "choiceB", "choiceC", "choiceD")
            if str(raw.get(k) or "").strip()
        ]
    if len(choices) < 2:
        return None

    raw_idx = raw.get("correctIndex")
    if isinstance(raw_idx, int) and 0 <= raw_idx < len(choices):
        correct_idx = raw_idx
    elif isinstance(raw.get("answer"), int) and 0 <= raw["answer"] < len(choices):
        correct_idx = raw["answer"]
    else:
        correct_idx = _resolve_correct_index(raw.get("correctAnswer") or raw.get("answer"), choices)
    if correct_idx < 0 or correct_idx >= len(choices):
        return None

    qid = str(raw.get("id") or "").strip()
    return {
        "id": qid,
        "subjectId": sid,
        "topic": str(raw.get("topic") or "General").strip() or "General",
        "reference": str(raw.get("reference") or "").strip(),
        "question": q_text,
        "choices": choices,
        "correctIndex": correct_idx,
        "explanation": str(raw.get("explanation") or "").strip(),
    }


def load_all_questions(questions_dir: Path = QUESTIONS_DIR) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for sid in SUBJECT_ORDER:
        fp = questions_dir / f"{sid}.json"
        if fp.exists():
            with fp.open("r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                items.extend(data)
    return items


def compute_bank_sha256(questions: list[dict[str, Any]]) -> str:
    canonical = json.dumps(questions, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def load_existing_sync_meta(manifest_path: Path = SYNC_MANIFEST_PATH) -> dict[str, Any]:
    if manifest_path.exists():
        try:
            with manifest_path.open("r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def next_bank_version(prev_version: str | None = None) -> str:
    today_prefix = datetime.now(timezone.utc).strftime("%Y.%m.%d")
    if prev_version and prev_version.startswith(f"{today_prefix}-"):
        try:
            seq = int(prev_version.split("-")[-1]) + 1
            return f"{today_prefix}-{seq}"
        except ValueError:
            pass
    return f"{today_prefix}-1"


def build_sync_payload(
    questions: list[dict[str, Any]],
    bank_version: str | None = None,
    updated_at: str | None = None,
    manifest_path: Path = SYNC_MANIFEST_PATH,
) -> dict[str, Any]:
    counts = {sid: 0 for sid in SUBJECT_ORDER}
    for q in questions:
        sid = q.get("subjectId")
        if sid in counts:
            counts[sid] += 1

    sha = compute_bank_sha256(questions)
    prev = load_existing_sync_meta(manifest_path)
    if bank_version is None:
        if prev.get("sha256") == sha and prev.get("bankVersion"):
            bank_version = prev["bankVersion"]
            updated_at = updated_at or prev.get("updatedAt")
        else:
            bank_version = next_bank_version(prev.get("bankVersion"))

    return {
        "schemaVersion": 1,
        "app": "amt-reviewer",
        "bankVersion": bank_version,
        "updatedAt": updated_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "institution": "Aeronautical Academy of the Philippines (AAP), Inc.",
        "developers": [
            "James Harvey A. Roselada, A&P",
            "Engr. Marlou T. Dy, MSc",
        ],
        "totalQuestions": len(questions),
        "subjectCounts": counts,
        "sha256": sha,
        "questions": questions,
    }


def save_bank_files(
    questions: list[dict[str, Any]],
    questions_dir: Path = QUESTIONS_DIR,
    manifest_path: Path = SYNC_MANIFEST_PATH,
    bank_version: str | None = None,
) -> dict[str, Any]:
    """Saves all 7 per-subject JSON files and regenerates database/bank-sync.json atomically."""
    questions_dir.mkdir(parents=True, exist_ok=True)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)

    grouped: dict[str, list[dict[str, Any]]] = {sid: [] for sid in SUBJECT_ORDER}
    seen_ids: set[str] = set()
    ordered_all: list[dict[str, Any]] = []

    for raw_q in questions:
        sid = raw_q.get("subjectId")
        if sid not in grouped:
            continue
        qid = str(raw_q.get("id") or "").strip()
        if not qid or qid in seen_ids:
            prefix = SUBJECT_BY_ID[sid]["prefix"]
            seq = len(grouped[sid]) + 1
            while f"{prefix}-{seq:04d}" in seen_ids:
                seq += 1
            qid = f"{prefix}-{seq:04d}"
        seen_ids.add(qid)
        clean_q = {
            "id": qid,
            "subjectId": sid,
            "topic": str(raw_q.get("topic") or "General").strip() or "General",
            "reference": str(raw_q.get("reference") or "").strip(),
            "question": str(raw_q["question"]).strip(),
            "choices": [str(c).strip() for c in raw_q["choices"] if str(c or "").strip()],
            "correctIndex": int(raw_q["correctIndex"]),
            "explanation": str(raw_q.get("explanation") or "").strip(),
        }
        grouped[sid].append(clean_q)

    for sid in SUBJECT_ORDER:
        target = questions_dir / f"{sid}.json"
        tmp = target.with_suffix(".json.tmp")
        with tmp.open("w", encoding="utf-8") as f:
            json.dump(grouped[sid], f, indent=2, ensure_ascii=False)
            f.write("\n")
        tmp.replace(target)
        ordered_all.extend(grouped[sid])

    payload = build_sync_payload(ordered_all, bank_version=bank_version, manifest_path=manifest_path)
    tmp_manifest = manifest_path.with_suffix(".json.tmp")
    with tmp_manifest.open("w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
        f.write("\n")
    tmp_manifest.replace(manifest_path)
    return payload


def _question_fingerprint(q: dict[str, Any]) -> str:
    stem = re.sub(r"\s+", " ", str(q.get("question") or "").strip().lower())
    choices = "|".join(re.sub(r"\s+", " ", str(c).strip().lower()) for c in (q.get("choices") or []))
    return f"{q.get('subjectId', '')}::{stem}::{choices}"


def diff_uploaded_bank(
    master_questions: list[dict[str, Any]],
    uploaded_questions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Computes a preview diff between the Master Database and an uploaded offline database."""
    master_by_id = {str(q.get("id") or ""): q for q in master_questions if q.get("id")}
    master_fps = {_question_fingerprint(q): q for q in master_questions}

    new_items = 0
    updated_items = 0
    unchanged_items = 0
    affected_subjects: set[str] = set()
    by_subject: dict[str, dict[str, int]] = {}

    for uq in uploaded_questions:
        sid = uq.get("subjectId", "")
        if sid not in SUBJECT_BY_ID:
            continue
        affected_subjects.add(sid)
        sub_bucket = by_subject.setdefault(sid, {"new": 0, "updated": 0, "unchanged": 0, "total": 0})
        sub_bucket["total"] += 1

        qid = str(uq.get("id") or "").strip()
        existing = master_by_id.get(qid) if qid else None
        if existing is None:
            existing = master_fps.get(_question_fingerprint(uq))

        if existing is None:
            new_items += 1
            sub_bucket["new"] += 1
        else:
            same = (
                existing.get("subjectId") == uq.get("subjectId")
                and existing.get("topic") == uq.get("topic")
                and existing.get("question") == uq.get("question")
                and existing.get("choices") == uq.get("choices")
                and int(existing.get("correctIndex", -1)) == int(uq.get("correctIndex", -2))
                and existing.get("explanation", "") == uq.get("explanation", "")
                and existing.get("reference", "") == uq.get("reference", "")
            )
            if same:
                unchanged_items += 1
                sub_bucket["unchanged"] += 1
            else:
                updated_items += 1
                sub_bucket["updated"] += 1

    return {
        "uploadedTotal": len(uploaded_questions),
        "newItems": new_items,
        "updatedItems": updated_items,
        "unchangedItems": unchanged_items,
        "affectedSubjects": sorted(affected_subjects, key=lambda s: SUBJECT_ORDER.index(s)),
        "bySubject": by_subject,
    }


def merge_uploaded_bank(
    master_questions: list[dict[str, Any]],
    uploaded_questions: list[dict[str, Any]],
    mode: str = "upsert",
) -> list[dict[str, Any]]:
    """
    Merges an uploaded offline database into the Master Database.
    Modes:
      - 'upsert': Update existing questions matching ID or stem/choices fingerprint, append new ones, keep untouched master items.
      - 'append': Append all uploaded items as new entries (deduplicating exact identical fingerprints).
      - 'replace_affected': Replace all master items in subjects present in the upload, keep unaffected subjects.
      - 'replace_all': Replace the entire Master Database with the uploaded questions.
    """
    if mode == "replace_all":
        return list(uploaded_questions)

    if mode == "replace_affected":
        affected = {q.get("subjectId") for q in uploaded_questions if q.get("subjectId") in SUBJECT_BY_ID}
        base = [q for q in master_questions if q.get("subjectId") not in affected]
        return base + list(uploaded_questions)

    if mode == "append":
        existing_fps = {_question_fingerprint(q) for q in master_questions}
        additions = []
        for uq in uploaded_questions:
            fp = _question_fingerprint(uq)
            if fp in existing_fps:
                continue
            existing_fps.add(fp)
            # Clear colliding IDs so save_bank_files assigns clean sequential IDs
            additions.append({**uq, "id": ""})
        return list(master_questions) + additions

    # Default: 'upsert'
    result = [dict(q) for q in master_questions]
    idx_by_id: dict[str, int] = {str(q.get("id") or ""): i for i, q in enumerate(result) if q.get("id")}
    idx_by_fp: dict[str, int] = {_question_fingerprint(q): i for i, q in enumerate(result)}

    for uq in uploaded_questions:
        qid = str(uq.get("id") or "").strip()
        fp = _question_fingerprint(uq)
        target_idx = idx_by_id.get(qid) if qid and qid in idx_by_id else idx_by_fp.get(fp)
        if target_idx is not None:
            keep_id = result[target_idx].get("id") or qid
            result[target_idx] = {**uq, "id": keep_id}
            idx_by_fp[_question_fingerprint(result[target_idx])] = target_idx
            if keep_id:
                idx_by_id[str(keep_id)] = target_idx
        else:
            new_idx = len(result)
            result.append(dict(uq))
            if qid:
                idx_by_id[qid] = new_idx
            idx_by_fp[fp] = new_idx

    return result


def shuffle_question_choices_deterministic(q: dict[str, Any], salt: str = "") -> dict[str, Any]:
    choices = list(q.get("choices") or [])
    if len(choices) < 2:
        return dict(q)
    cidx = int(q.get("correctIndex", 0))
    tagged = [(ch, i == cidx) for i, ch in enumerate(choices)]
    seed_base = f"{q.get('id', '')}|{q.get('question', '')}|{salt}"
    tagged.sort(key=lambda item: hashlib.sha256(f"{seed_base}|{item[0]}".encode("utf-8")).hexdigest())
    new_choices = [t[0] for t in tagged]
    new_cidx = next(i for i, t in enumerate(tagged) if t[1])
    return {**q, "choices": new_choices, "correctIndex": new_cidx}


def balance_subject_choices(questions: list[dict[str, Any]], subject_id: str | None = None) -> list[dict[str, Any]]:
    out = []
    for idx, q in enumerate(questions):
        if subject_id is None or q.get("subjectId") == subject_id:
            out.append(shuffle_question_choices_deterministic(q, salt=f"bal-{idx}"))
        else:
            out.append(dict(q))
    return out


def audit_bank(questions: list[dict[str, Any]]) -> dict[str, Any]:
    per_subject: dict[str, dict[str, Any]] = {}
    dist_global = {0: 0, 1: 0, 2: 0, 3: 0}
    missing_explanation = 0
    missing_reference = 0
    seen: set[str] = set()
    duplicate_ids: list[str] = []

    for s in SUBJECTS:
        per_subject[s["id"]] = {
            "id": s["id"],
            "name": s["name"],
            "shortName": s["shortName"],
            "prefix": s["prefix"],
            "category": s["category"],
            "officialItemCount": s["officialItemCount"],
            "timeAllocation": s["timeAllocation"],
            "count": 0,
            "dist": {0: 0, 1: 0, 2: 0, 3: 0},
            "topics": set(),
        }

    for q in questions:
        qid = q.get("id", "")
        if qid in seen:
            duplicate_ids.append(qid)
        seen.add(qid)

        if not str(q.get("explanation") or "").strip():
            missing_explanation += 1
        if not str(q.get("reference") or "").strip():
            missing_reference += 1

        cidx = int(q.get("correctIndex", 0))
        if cidx in dist_global:
            dist_global[cidx] += 1

        sid = q.get("subjectId")
        if sid in per_subject:
            entry = per_subject[sid]
            entry["count"] += 1
            if cidx in entry["dist"]:
                entry["dist"][cidx] += 1
            entry["topics"].add(q.get("topic") or "General")

    for entry in per_subject.values():
        entry["topicCount"] = len(entry["topics"])
        entry["topics"] = sorted(entry["topics"])

    return {
        "total": len(questions),
        "distGlobal": dist_global,
        "missingExplanation": missing_explanation,
        "missingReference": missing_reference,
        "duplicateIds": duplicate_ids,
        "perSubject": per_subject,
    }


def parse_uploaded_dataset(
    file_name: str,
    raw_bytes: bytes,
    default_subject_id: str | None = None,
) -> tuple[list[dict[str, Any]], int, str]:
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError("Uploaded file exceeds the 25 MB limit.")

    ext = Path(file_name).suffix.lower().lstrip(".")
    questions: list[dict[str, Any]] = []
    skipped = 0

    if ext == "json":
        parsed = json.loads(raw_bytes.decode("utf-8"))
        arr = parsed if isinstance(parsed, list) else parsed.get("questions") if isinstance(parsed, dict) else None
        if not isinstance(arr, list):
            raise ValueError("JSON must be an array of questions or an AMT Reviewer bank-sync / offline export object.")
        for item in arr:
            if not isinstance(item, dict):
                skipped += 1
                continue
            norm = normalize_question(item, default_subject_id=default_subject_id)
            if norm:
                questions.append(norm)
            else:
                skipped += 1
        fmt = "AMT Sync Pack (JSON)" if isinstance(parsed, dict) and parsed.get("bankVersion") else "JSON"
        return questions, skipped, fmt

    if ext == "csv":
        text = raw_bytes.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        rows = list(reader)
        fmt = "CSV"
    elif ext in ("xlsx", "xlsm"):
        wb = load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
        sheet_name = next((n for n in wb.sheetnames if "question" in n.lower()), wb.sheetnames[0])
        ws = wb[sheet_name]
        iter_rows = ws.iter_rows(values_only=True)
        header_row = next(iter_rows, None)
        if not header_row:
            wb.close()
            return [], 0, "XLSX"
        headers = [str(h or "").strip() for h in header_row]
        rows = []
        for vals in iter_rows:
            if not any(v is not None and str(v).strip() != "" for v in vals):
                continue
            row_dict = {headers[i]: (vals[i] if i < len(vals) else "") for i in range(len(headers)) if headers[i]}
            rows.append(row_dict)
        wb.close()
        fmt = "XLSX"
    else:
        raise ValueError(f"Unsupported file type '.{ext}'. Upload .xlsx, .csv, or .json.")

    for raw_row in rows:
        row = {_normalize_key(k): ("" if v is None else str(v).strip()) for k, v in raw_row.items()}

        def pick(*keys: str) -> str:
            for key in keys:
                if row.get(key):
                    return row[key]
            return ""

        q_text = pick("question", "questionstem", "stem", "item", "prompt")
        if not q_text:
            continue

        sid = resolve_subject_id(pick("subject", "subjectname", "subjectid", "category")) or default_subject_id
        choices = [
            c
            for c in (
                pick("choicea", "optiona", "a", "answera"),
                pick("choiceb", "optionb", "b", "answerb"),
                pick("choicec", "optionc", "c", "answerc"),
                pick("choiced", "optiond", "d", "answerd"),
            )
            if c
        ]
        raw_ans = pick("correctanswer", "answer", "correct", "key", "correctchoice", "correctletter")
        c_idx = _resolve_correct_index(raw_ans, choices)
        if not sid or len(choices) < 2 or c_idx < 0:
            skipped += 1
            continue

        questions.append(
            {
                "id": pick("id", "questionid", "code"),
                "subjectId": sid,
                "topic": pick("topic", "subtopic", "section", "module") or "General",
                "reference": pick("reference", "ref", "locator", "citation", "source"),
                "question": q_text,
                "choices": choices,
                "correctIndex": c_idx,
                "explanation": pick("explanation", "rationale", "notes", "note"),
            }
        )

    return questions, skipped, fmt


def export_questions_to_xlsx_bytes(questions: list[dict[str, Any]], template_only: bool = False) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Questions"
    header = [
        "Subject",
        "Topic",
        "Question",
        "Choice A",
        "Choice B",
        "Choice C",
        "Choice D",
        "Correct Answer",
        "Explanation",
        "Reference",
        "ID",
    ]
    ws.append(header)

    if template_only:
        ws.append(
            [
                "Airframe",
                "Hydraulic Systems",
                "Example Question: Which seal material is compatible with phosphate-ester (Skydrol) hydraulic fluid?",
                "Buna-N (nitrile) rubber",
                "Butyl or Ethylene Propylene Rubber (EPR)",
                "Natural rubber",
                "",
                "B",
                "Phosphate-ester fire-resistant fluids require butyl or EPR/EPDM seals.",
                "FAA-H-8083-31A",
                "AF-0001",
            ]
        )
    else:
        for q in questions:
            sub = SUBJECT_BY_ID.get(q.get("subjectId", ""))
            ch = q.get("choices") or []
            cidx = int(q.get("correctIndex", 0))
            ws.append(
                [
                    sub["name"] if sub else q.get("subjectId", ""),
                    q.get("topic", ""),
                    q.get("question", ""),
                    ch[0] if len(ch) > 0 else "",
                    ch[1] if len(ch) > 1 else "",
                    ch[2] if len(ch) > 2 else "",
                    ch[3] if len(ch) > 3 else "",
                    LETTERS[cidx] if 0 <= cidx < len(LETTERS) else "A",
                    q.get("explanation", ""),
                    q.get("reference", ""),
                    q.get("id", ""),
                ]
            )

    ws_sub = wb.create_sheet("Subjects")
    ws_sub.append(["Valid Subject Name", "Category", "Official Item Count", "Official Time Allocation", "Subject ID"])
    for s in SUBJECTS:
        ws_sub.append([s["name"], s["category"], s["officialItemCount"], s["timeAllocation"], s["id"]])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# --- OFFLINE PROGRESS BACKUP MERGE & DIAGNOSTICS ---

def _extract_progress_data(backup: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(backup, dict):
        return {}
    if isinstance(backup.get("data"), dict):
        return backup["data"]
    return backup


def merge_progress_backups(primary: dict[str, Any], secondary: dict[str, Any]) -> dict[str, Any]:
    """Merges two offline AMT Reviewer progress backups without losing mastery, notes, flags, or history."""
    p_data = _extract_progress_data(primary)
    s_data = _extract_progress_data(secondary)

    p_stats = p_data.get("questionStats") or {}
    s_stats = s_data.get("questionStats") or {}
    merged_stats: dict[str, dict[str, Any]] = {}

    for qid in set(p_stats.keys()) | set(s_stats.keys()):
        a = p_stats.get(qid)
        b = s_stats.get(qid)
        if a and not b:
            merged_stats[qid] = dict(a)
        elif b and not a:
            merged_stats[qid] = dict(b)
        else:
            a_seen = int(a.get("lastSeenAt") or 0)
            b_seen = int(b.get("lastSeenAt") or 0)
            newer, older = (a, b) if a_seen >= b_seen else (b, a)
            merged_stats[qid] = {
                **older,
                **newer,
                "attempts": max(int(a.get("attempts") or 0), int(b.get("attempts") or 0)),
                "correct": max(int(a.get("correct") or 0), int(b.get("correct") or 0)),
                "box": int(newer.get("box") or older.get("box") or 0),
                "lastSeenAt": max(a_seen, b_seen),
                "nextReviewAt": max(int(a.get("nextReviewAt") or 0), int(b.get("nextReviewAt") or 0)),
            }

    merged_notes: dict[str, str] = {}
    for src in (s_data.get("notesById") or {}, p_data.get("notesById") or {}):
        for qid, note in src.items():
            cleaned = str(note or "").strip()
            if cleaned:
                merged_notes[qid] = cleaned

    merged_flags = sorted(set(p_data.get("flaggedIds") or []) | set(s_data.get("flaggedIds") or []))

    merged_activity: dict[str, int] = {}
    for src in (p_data.get("studyActivity") or {}, s_data.get("studyActivity") or {}):
        for day, cnt in src.items():
            merged_activity[day] = max(int(merged_activity.get(day, 0)), int(cnt or 0))

    hist_by_id: dict[str, dict[str, Any]] = {}
    for h in (s_data.get("history") or []) + (p_data.get("history") or []):
        if isinstance(h, dict) and h.get("id"):
            hist_by_id[str(h["id"])] = h
    merged_history = sorted(
        hist_by_id.values(),
        key=lambda x: str(x.get("completedAt") or ""),
        reverse=True,
    )[:100]

    custom_by_id: dict[str, dict[str, Any]] = {}
    for cq in (s_data.get("customQuestions") or []) + (p_data.get("customQuestions") or []):
        if isinstance(cq, dict) and cq.get("id"):
            custom_by_id[str(cq["id"])] = cq

    merged_prefs = {
        **(s_data.get("preferences") or {}),
        **(p_data.get("preferences") or {}),
    }

    return {
        "schema": "amt-reviewer-progress-backup",
        "schemaVersion": 1,
        "version": "1.4.0",
        "exportedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "flaggedIds": merged_flags,
        "notesById": merged_notes,
        "questionStats": merged_stats,
        "history": merged_history,
        "studyActivity": merged_activity,
        "customQuestions": list(custom_by_id.values()),
        "preferences": merged_prefs,
    }


def summarize_progress_backup(backup: dict[str, Any], questions: list[dict[str, Any]]) -> dict[str, Any]:
    data = _extract_progress_data(backup)
    stats = data.get("questionStats") or {}
    history = data.get("history") or []
    activity = data.get("studyActivity") or {}

    per_subject = []
    mastered = 0
    learning = 0
    weak = 0
    attempted = 0
    correct_last = 0

    for sub in SUBJECTS:
        sub_qs = [q for q in questions if q.get("subjectId") == sub["id"]]
        sub_att = 0
        sub_corr = 0
        sub_mast = 0
        sub_weak = 0
        for q in sub_qs:
            st = stats.get(q["id"])
            if st and int(st.get("attempts") or 0) > 0:
                sub_att += 1
                attempted += 1
                if st.get("lastCorrect"):
                    sub_corr += 1
                    correct_last += 1
                box = int(st.get("box") or (2 if st.get("lastCorrect") else 1))
                if box >= 4:
                    mastered += 1
                    sub_mast += 1
                elif box <= 1:
                    weak += 1
                    sub_weak += 1
                else:
                    learning += 1
        acc = round((sub_corr / sub_att) * 100, 1) if sub_att > 0 else None
        per_subject.append(
            {
                "Category": sub["category"],
                "Subject": sub["name"],
                "Attempted": f"{sub_att}/{len(sub_qs)}",
                "Mastered": sub_mast,
                "Weak": sub_weak,
                "Accuracy (%)": acc if acc is not None else "—",
            }
        )

    overall_acc = round((correct_last / attempted) * 100, 1) if attempted > 0 else None
    return {
        "attempted": attempted,
        "mastered": mastered,
        "learning": learning,
        "weak": weak,
        "sessions": len(history),
        "notesCount": len(data.get("notesById") or {}),
        "flaggedCount": len(data.get("flaggedIds") or []),
        "activeDays": sum(1 for v in activity.values() if int(v or 0) > 0),
        "overallAccuracy": overall_acc,
        "perSubject": per_subject,
    }


def verify_admin_passcode(entered: str, expected: str) -> bool:
    if not entered or not expected:
        return False
    return hmac.compare_digest(entered.encode("utf-8"), expected.encode("utf-8"))


# --- OPTIONAL GITHUB ATOMIC COMMIT PUBLISHER (FOR STREAMLIT CLOUD) ---

def _gh_request(method: str, url: str, token: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "AMT-Reviewer-Hub",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def publish_bank_to_github(
    questions: list[dict[str, Any]],
    sync_payload: dict[str, Any],
    repo: str,
    branch: str,
    token: str,
    commit_message: str | None = None,
) -> dict[str, Any]:
    """Commits all 7 per-subject JSON files and database/bank-sync.json in one atomic GitHub commit."""
    api = f"https://api.github.com/repos/{repo}"
    ref = _gh_request("GET", f"{api}/git/ref/heads/{branch}", token)
    parent_sha = ref["object"]["sha"]
    parent_commit = _gh_request("GET", f"{api}/git/commits/{parent_sha}", token)
    base_tree_sha = parent_commit["tree"]["sha"]

    grouped: dict[str, list[dict[str, Any]]] = {sid: [] for sid in SUBJECT_ORDER}
    for q in questions:
        sid = q.get("subjectId")
        if sid in grouped:
            grouped[sid].append(q)

    files_to_commit: dict[str, str] = {
        "database/bank-sync.json": json.dumps(sync_payload, indent=2, ensure_ascii=False) + "\n"
    }
    for sid in SUBJECT_ORDER:
        files_to_commit[f"src/data/questions/{sid}.json"] = json.dumps(grouped[sid], indent=2, ensure_ascii=False) + "\n"

    tree_entries = []
    for rel_path, content in files_to_commit.items():
        blob = _gh_request(
            "POST",
            f"{api}/git/blobs",
            token,
            {"content": base64.b64encode(content.encode("utf-8")).decode("ascii"), "encoding": "base64"},
        )
        tree_entries.append({"path": rel_path, "mode": "100644", "type": "blob", "sha": blob["sha"]})

    new_tree = _gh_request("POST", f"{api}/git/trees", token, {"base_tree": base_tree_sha, "tree": tree_entries})
    msg = commit_message or f"Update AMT master bank to v{sync_payload['bankVersion']} ({sync_payload['totalQuestions']} items)"
    new_commit = _gh_request(
        "POST",
        f"{api}/git/commits",
        token,
        {"message": msg, "tree": new_tree["sha"], "parents": [parent_sha]},
    )
    _gh_request("PATCH", f"{api}/git/refs/heads/{branch}", token, {"sha": new_commit["sha"]})
    return {"commitSha": new_commit["sha"], "version": sync_payload["bankVersion"]}

"""Unit tests for AMT Reviewer Streamlit Master Database & Sync Hub (hub/bank_io.py)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "hub"))

import bank_io  # noqa: E402


class TestAmtHubBankIO(unittest.TestCase):
    def test_load_all_questions_and_sync_payload(self) -> None:
        qs = bank_io.load_all_questions()
        self.assertGreaterEqual(len(qs), 901)
        payload = bank_io.build_sync_payload(qs)
        self.assertEqual(payload["schemaVersion"], 1)
        self.assertEqual(payload["app"], "amt-reviewer")
        self.assertEqual(payload["totalQuestions"], len(qs))
        self.assertEqual(payload["subjectCounts"]["powerplant"], len(qs))
        self.assertEqual(len(payload["subjectCounts"]), 7)
        self.assertEqual(len(payload["sha256"]), 64)
        # SHA-256 must be deterministic
        self.assertEqual(payload["sha256"], bank_io.compute_bank_sha256(qs))

    def test_diff_and_merge_offline_upload_strategies(self) -> None:
        master = [
            {
                "id": "PP-0001",
                "subjectId": "powerplant",
                "topic": "Ignition",
                "reference": "FAA-H-8083-32",
                "question": "What component steps up voltage in a magneto?",
                "choices": ["Secondary coil", "Breaker points", "Condenser"],
                "correctIndex": 0,
                "explanation": "Secondary windings step up voltage.",
            },
            {
                "id": "AF-0001",
                "subjectId": "airframe",
                "topic": "Hydraulics",
                "reference": "",
                "question": "Which fluid uses EPR seals?",
                "choices": ["Skydrol", "MIL-H-5606", "Mineral oil"],
                "correctIndex": 0,
                "explanation": "",
            },
        ]

        offline_upload = [
            # Updated existing PP-0001 (improved explanation)
            {
                "id": "PP-0001",
                "subjectId": "powerplant",
                "topic": "Ignition",
                "reference": "FAA-H-8083-32A",
                "question": "What component steps up voltage in a magneto?",
                "choices": ["Secondary coil", "Breaker points", "Condenser"],
                "correctIndex": 0,
                "explanation": "High-turn secondary windings step up voltage to fire spark plugs.",
            },
            # Brand new Air Law item created offline
            {
                "id": "AL-0001",
                "subjectId": "air-law",
                "topic": "PCAR Part 2",
                "reference": "PCAR Part 2",
                "question": "Which authority issues Philippine AMT licenses?",
                "choices": ["CAAP", "DOTr", "ICAO"],
                "correctIndex": 0,
                "explanation": "Civil Aviation Authority of the Philippines.",
            },
        ]

        diff = bank_io.diff_uploaded_bank(master, offline_upload)
        self.assertEqual(diff["newItems"], 1)
        self.assertEqual(diff["updatedItems"], 1)
        self.assertEqual(diff["unchangedItems"], 0)
        self.assertEqual(diff["affectedSubjects"], ["air-law", "powerplant"])

        # Upsert: updates PP-0001, adds AL-0001, keeps untouched AF-0001
        upserted = bank_io.merge_uploaded_bank(master, offline_upload, mode="upsert")
        self.assertEqual(len(upserted), 3)
        pp1 = next(q for q in upserted if q["id"] == "PP-0001")
        self.assertIn("High-turn", pp1["explanation"])
        self.assertTrue(any(q["id"] == "AF-0001" for q in upserted))
        self.assertTrue(any(q["id"] == "AL-0001" for q in upserted))

        # Replace affected: replaces powerplant & air-law, keeps airframe
        replaced_aff = bank_io.merge_uploaded_bank(master, offline_upload, mode="replace_affected")
        self.assertEqual(len(replaced_aff), 3)
        self.assertTrue(any(q["subjectId"] == "airframe" for q in replaced_aff))

        # Replace all: only uploaded items remain
        replaced_all = bank_io.merge_uploaded_bank(master, offline_upload, mode="replace_all")
        self.assertEqual(len(replaced_all), 2)
        self.assertFalse(any(q["subjectId"] == "airframe" for q in replaced_all))

    def test_xlsx_csv_json_roundtrip_and_atomic_save(self) -> None:
        sample = [
            {
                "id": "AL-0001",
                "subjectId": "air-law",
                "topic": "Airworthiness",
                "reference": "PCAR Part 5",
                "question": "When must an Airworthiness Directive be complied with?",
                "choices": ["Within the compliance time specified in the AD", "Only at annual inspection", "Optional"],
                "correctIndex": 0,
                "explanation": "ADs are mandatory.",
            }
        ]
        xlsx_bytes = bank_io.export_questions_to_xlsx_bytes(sample)
        parsed_xlsx, skipped, fmt = bank_io.parse_uploaded_dataset("offline-export.xlsx", xlsx_bytes)
        self.assertEqual(fmt, "XLSX")
        self.assertEqual(skipped, 0)
        self.assertEqual(len(parsed_xlsx), 1)
        self.assertEqual(parsed_xlsx[0]["subjectId"], "air-law")
        self.assertEqual(parsed_xlsx[0]["correctIndex"], 0)

        # Offline JSON sync pack parse
        pack = bank_io.build_sync_payload(sample, bank_version="2026.12.11-offline")
        parsed_json, skipped_j, fmt_j = bank_io.parse_uploaded_dataset(
            "AMT-Offline-DB.json",
            json.dumps(pack).encode("utf-8"),
        )
        self.assertEqual(fmt_j, "AMT Sync Pack (JSON)")
        self.assertEqual(skipped_j, 0)
        self.assertEqual(len(parsed_json), 1)

        # Atomic save into isolated temp directory
        with tempfile.TemporaryDirectory() as tmpdir:
            qdir = Path(tmpdir) / "questions"
            mpath = Path(tmpdir) / "bank-sync.json"
            saved = bank_io.save_bank_files(parsed_json, questions_dir=qdir, manifest_path=mpath)
            self.assertEqual(saved["totalQuestions"], 1)
            self.assertTrue((qdir / "air-law.json").exists())
            self.assertTrue((qdir / "powerplant.json").exists())
            self.assertTrue(mpath.exists())
            reloaded = bank_io.load_all_questions(questions_dir=qdir)
            self.assertEqual(len(reloaded), 1)

    def test_choice_balance_preserves_correct_text(self) -> None:
        q = {
            "id": "AF-0010",
            "subjectId": "airframe",
            "topic": "Rigging",
            "question": "How is cable tension measured?",
            "choices": ["Tensiometer", "Micrometer", "Vernier caliper", "Torque wrench"],
            "correctIndex": 0,
        }
        balanced = bank_io.balance_subject_choices([q])[0]
        self.assertEqual(balanced["choices"][balanced["correctIndex"]], "Tensiometer")

    def test_progress_merge_and_summary(self) -> None:
        qs = bank_io.load_all_questions()[:2]
        id0, id1 = qs[0]["id"], qs[1]["id"]
        dev_a = {
            "schema": "amt-reviewer-progress-backup",
            "questionStats": {id0: {"attempts": 2, "correct": 2, "lastCorrect": True, "box": 4, "lastSeenAt": 200}},
            "notesById": {id0: "Device A note"},
            "flaggedIds": [id0],
            "studyActivity": {"2026-12-10": 10},
            "history": [{"id": "S1", "completedAt": "2026-12-10T10:00:00Z", "percentage": 80}],
        }
        dev_b = {
            "schema": "amt-reviewer-progress-backup",
            "questionStats": {
                id0: {"attempts": 1, "correct": 0, "lastCorrect": False, "box": 1, "lastSeenAt": 100},
                id1: {"attempts": 1, "correct": 1, "lastCorrect": True, "box": 2, "lastSeenAt": 300},
            },
            "notesById": {id1: "Device B note"},
            "flaggedIds": [id1],
            "studyActivity": {"2026-12-10": 15, "2026-12-11": 5},
            "history": [{"id": "S2", "completedAt": "2026-12-11T10:00:00Z", "percentage": 90}],
        }
        merged = bank_io.merge_progress_backups(dev_a, dev_b)
        self.assertEqual(merged["schema"], "amt-reviewer-progress-backup")
        self.assertEqual(merged["questionStats"][id0]["box"], 4)  # Newer lastSeenAt wins
        self.assertEqual(merged["questionStats"][id1]["box"], 2)
        self.assertEqual(merged["studyActivity"]["2026-12-10"], 15)
        self.assertEqual(len(merged["history"]), 2)
        self.assertEqual(set(merged["flaggedIds"]), {id0, id1})

        summary = bank_io.summarize_progress_backup(merged, qs)
        self.assertEqual(summary["attempted"], 2)
        self.assertEqual(summary["mastered"], 1)
        self.assertEqual(summary["activeDays"], 2)

    def test_admin_passcode_verification(self) -> None:
        self.assertTrue(bank_io.verify_admin_passcode("secret-123", "secret-123"))
        self.assertFalse(bank_io.verify_admin_passcode("wrong", "secret-123"))
        self.assertFalse(bank_io.verify_admin_passcode("", "secret-123"))


if __name__ == "__main__":
    unittest.main()

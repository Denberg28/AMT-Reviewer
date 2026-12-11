import * as XLSX from 'xlsx';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { SUBJECTS, getSubjectById, resolveSubjectId } from '../../data/subjects.js';
import { isElectronDesktop, isNativeMobile } from '../storage.js';

const LETTERS = ['A', 'B', 'C', 'D'];

function normalizeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickField(rowObj, candidateKeys) {
  for (const key of candidateKeys) {
    if (rowObj[key] !== undefined && rowObj[key] !== null && String(rowObj[key]).trim() !== '') {
      return String(rowObj[key]).trim();
    }
  }
  return '';
}

function resolveCorrectIndex(rawAnswer, choices) {
  const cleaned = String(rawAnswer || '').trim();
  if (!cleaned) return -1;

  // Match letter A/B/C/D (e.g. "A", "b.", "Choice B", "Option C")
  const letterMatch = cleaned.match(/^(?:choice\s*|option\s*)?([a-dA-D])\.?$/);
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < choices.length) return idx;
  }

  // Match 1-based number (1..4)
  if (/^[1-4]$/.test(cleaned)) {
    const idx = Number(cleaned) - 1;
    if (idx >= 0 && idx < choices.length) return idx;
  }

  // Match exact choice text (case-insensitive)
  const lower = cleaned.toLowerCase();
  const exactIdx = choices.findIndex((c) => c.trim().toLowerCase() === lower);
  if (exactIdx >= 0) return exactIdx;

  return -1;
}

export function base64ToUint8Array(base64) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

/**
 * Parses an imported Excel (.xlsx/.xls), CSV (.csv), or JSON (.json) dataset
 * into normalized AMT Reviewer question objects.
 */
export function parseDatasetBuffer({ fileName = '', bytes, defaultSubjectId = null }) {
  const ext = (fileName.split('.').pop() || '').toLowerCase();

  if (ext === 'json') {
    const text = new TextDecoder('utf-8').decode(bytes);
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : parsed?.questions;
    if (!Array.isArray(arr)) {
      throw new Error('JSON file must contain an array of question objects.');
    }

    const questions = [];
    let skipped = 0;

    for (const item of arr) {
      if (!item || !item.question) {
        skipped += 1;
        continue;
      }
      const subjectId = resolveSubjectId(item.subjectId || item.subject) || defaultSubjectId;
      if (!subjectId) {
        skipped += 1;
        continue;
      }
      const choices = Array.isArray(item.choices)
        ? item.choices.map((c) => String(c ?? '').trim()).filter(Boolean)
        : [item.choiceA, item.choiceB, item.choiceC, item.choiceD]
            .map((c) => String(c ?? '').trim())
            .filter(Boolean);

      if (choices.length < 2) {
        skipped += 1;
        continue;
      }

      let correctIndex = typeof item.correctIndex === 'number'
        ? item.correctIndex
        : resolveCorrectIndex(item.correctAnswer ?? item.answer, choices);

      if (correctIndex < 0 || correctIndex >= choices.length) {
        skipped += 1;
        continue;
      }

      questions.push({
        id: item.id ? String(item.id).trim() : '',
        subjectId,
        topic: String(item.topic || 'General').trim(),
        reference: String(item.reference || '').trim(),
        question: String(item.question).trim(),
        choices,
        correctIndex,
        explanation: String(item.explanation || '').trim(),
      });
    }

    return { questions, skipped, format: 'JSON' };
  }

  // Excel (.xlsx, .xls) or CSV (.csv)
  const workbook = XLSX.read(bytes, { type: 'array' });
  const preferredSheet =
    workbook.SheetNames.find((n) => n.toLowerCase().includes('question')) ||
    workbook.SheetNames[0];

  if (!preferredSheet) {
    throw new Error('No worksheets found in the uploaded spreadsheet.');
  }

  const sheet = workbook.Sheets[preferredSheet];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  const questions = [];
  let skipped = 0;

  for (const rawRow of rawRows) {
    // Build normalized lookup dictionary for flexible column names
    const row = {};
    for (const [k, v] of Object.entries(rawRow)) {
      row[normalizeKey(k)] = v;
    }

    const qText = pickField(row, ['question', 'questionstem', 'stem', 'item', 'prompt']);
    if (!qText) continue; // Ignore blank rows silently

    const rawSub = pickField(row, ['subject', 'subjectname', 'subjectid', 'category']);
    const subjectId = resolveSubjectId(rawSub) || defaultSubjectId;
    if (!subjectId) {
      skipped += 1;
      continue;
    }

    const cA = pickField(row, ['choicea', 'optiona', 'a', 'answera']);
    const cB = pickField(row, ['choiceb', 'optionb', 'b', 'answerb']);
    const cC = pickField(row, ['choicec', 'optionc', 'c', 'answerc']);
    const cD = pickField(row, ['choiced', 'optiond', 'd', 'answerd']);
    const choices = [cA, cB, cC, cD].filter(Boolean);

    if (choices.length < 2) {
      skipped += 1;
      continue;
    }

    const rawAns = pickField(row, ['correctanswer', 'answer', 'correct', 'key', 'correctchoice', 'correctletter']);
    const correctIndex = resolveCorrectIndex(rawAns, choices);
    if (correctIndex < 0) {
      skipped += 1;
      continue;
    }

    questions.push({
      id: pickField(row, ['id', 'questionid', 'code']),
      subjectId,
      topic: pickField(row, ['topic', 'subtopic', 'section', 'module']) || 'General',
      reference: pickField(row, ['reference', 'ref', 'source']),
      question: qText,
      choices,
      correctIndex,
      explanation: pickField(row, ['explanation', 'rationale', 'notes', 'note']),
    });
  }

  return { questions, skipped, format: ext.toUpperCase() || 'EXCEL' };
}

function buildWorkbookObject(questions, { isTemplate = false } = {}) {
  const wb = XLSX.utils.book_new();

  const header = [
    'Subject',
    'Topic',
    'Question',
    'Choice A',
    'Choice B',
    'Choice C',
    'Choice D',
    'Correct Answer',
    'Explanation',
    'Reference',
    'ID',
  ];

  const rows = [header];

  if (isTemplate) {
    rows.push([
      'Airframe',
      'Hydraulic Systems',
      'Example Question: Which seal material is compatible with phosphate-ester (Skydrol) hydraulic fluid? (Replace or delete this example row)',
      'Buna-N (nitrile) rubber',
      'Butyl or Ethylene Propylene Rubber (EPR)',
      'Natural rubber',
      '',
      'B',
      'Phosphate-ester fire-resistant fluids require butyl or EPR/EPDM seals.',
      'FAA-H-8083-31A',
      'AF-0001',
    ]);
  } else {
    for (const q of questions) {
      const sub = getSubjectById(q.subjectId);
      const ch = q.choices || [];
      rows.push([
        sub ? sub.name : q.subjectId,
        q.topic || '',
        q.question || '',
        ch[0] || '',
        ch[1] || '',
        ch[2] || '',
        ch[3] || '',
        LETTERS[q.correctIndex] || 'A',
        q.explanation || '',
        q.reference || '',
        q.id || '',
      ]);
    }
  }

  const wsQuestions = XLSX.utils.aoa_to_sheet(rows);
  wsQuestions['!cols'] = [
    { wch: 36 },
    { wch: 26 },
    { wch: 56 },
    { wch: 30 },
    { wch: 30 },
    { wch: 30 },
    { wch: 30 },
    { wch: 16 },
    { wch: 40 },
    { wch: 24 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsQuestions, 'Questions');

  const metaRows = [
    ['Valid Subject Name', 'Category', 'Official Item Count', 'Official Time Allocation', 'Subject ID'],
    ...SUBJECTS.map((s) => [
      s.name,
      s.category === 'core' ? 'Core Subjects' : 'Rating Subjects',
      s.officialItemCount,
      s.timeAllocationLabel,
      s.id,
    ]),
    [],
    ['INSTRUCTIONS FOR UPLOADING DATASETS'],
    ['1. Add questions on the "Questions" tab starting at row 2 (delete or replace any example row).'],
    ['2. Subject: Enter any Valid Subject Name above (or leave blank to import into the selected subject in AMT Reviewer).'],
    ['3. Choice A and Choice B are required. Choice C and Choice D are optional (leave Choice D blank for 3-choice exams).'],
    ['4. Correct Answer: Enter A, B, C, or D (also accepts 1-4 or exact text of the correct choice).'],
    ['5. Save as .xlsx or .csv and import via AMT Reviewer -> Question Bank -> Import Excel / JSON.'],
  ];
  const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
  wsMeta['!cols'] = [{ wch: 44 }, { wch: 18 }, { wch: 20 }, { wch: 22 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsMeta, 'Subjects');

  return wb;
}

async function exportViaNativeShare({ fileName, data, isBase64 = false }) {
  const safeName = String(fileName || 'amt-export.json').replace(/[^a-zA-Z0-9._-]+/g, '_');
  const writeOpts = isBase64
    ? { path: safeName, data, directory: Directory.Cache }
    : { path: safeName, data, directory: Directory.Cache, encoding: Encoding.UTF8 };
  const written = await Filesystem.writeFile(writeOpts);
  await Share.share({
    title: safeName,
    text: `AMT Reviewer export: ${safeName}`,
    url: written.uri,
    dialogTitle: `Save or Share ${safeName}`,
  });
  return true;
}

export async function exportQuestionsToExcel(questions, defaultName = 'AMT-Question-Bank.xlsx', options = {}) {
  const wb = buildWorkbookObject(questions, options);
  const outArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const bytes = new Uint8Array(outArray);

  if (isElectronDesktop() && window.electronAPI.exportFile) {
    const res = await window.electronAPI.exportFile({
      defaultName,
      content: uint8ArrayToBase64(bytes),
      encoding: 'base64',
      filters: [{ name: 'Excel Workbook (*.xlsx)', extensions: ['xlsx'] }],
    });
    return !res.canceled;
  }

  if (isNativeMobile()) {
    return exportViaNativeShare({
      fileName: defaultName,
      data: uint8ArrayToBase64(bytes),
      isBase64: true,
    });
  }

  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function exportQuestionsToJson(questions, defaultName = 'AMT-Question-Bank.json') {
  const content = JSON.stringify(questions, null, 2);

  if (isElectronDesktop() && window.electronAPI.exportFile) {
    const res = await window.electronAPI.exportFile({
      defaultName,
      content,
      encoding: 'utf8',
      filters: [{ name: 'JSON Files (*.json)', extensions: ['json'] }],
    });
    return !res.canceled;
  }

  if (isNativeMobile()) {
    return exportViaNativeShare({
      fileName: defaultName,
      data: content,
      isBase64: false,
    });
  }

  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function downloadExcelTemplate() {
  return exportQuestionsToExcel([], 'AMT-Reviewer-Template.xlsx', { isTemplate: true });
}

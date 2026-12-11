#!/usr/bin/env python3
"""
Parses database/POWERPLANT REVIEWER-.2.pdf into structured AMT Reviewer JSON
and generates both:
  1. src/data/questions/powerplant.json
  2. database/AMT-Reviewer-Template.xlsx (styled compatible Excel upload template)
  3. database/Powerplant-Dataset.xlsx (parsed Powerplant bank in template format)
"""

import json
import os
import re
from collections import Counter
import pymupdf
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF_PATH = os.path.join(ROOT, 'database', 'POWERPLANT REVIEWER-.2.pdf')
OUT_JSON = os.path.join(ROOT, 'src', 'data', 'questions', 'powerplant.json')
OUT_TEMPLATE = os.path.join(ROOT, 'database', 'AMT-Reviewer-Template.xlsx')
OUT_POWERPLANT_XLSX = os.path.join(ROOT, 'database', 'Powerplant-Dataset.xlsx')

HEADERS = {
    'POWERPLANT RATING REVIEWER',
    'RECIPROCATING ENGINES',
    'TURBINE ENGINES',
    'ENGINE INSTRUMENT SYSTEM',
    'IGNITION & STARTING SYSTEM',
    'FUEL METERING SYSTEMS',
    'PROPELLERS',
    'AUXILIARY POWER UNIT',
    'INDUCTION AND ENGINE AIRFLOW SYSTEM',
    'ENGINE INSPECTION',
    'ENGINE FUEL SYSTEM',
    'LUBRICATION SYSTEM',
    'ENGINE ELECTRICAL SYSTEM',
    'ENGINE FIRE PROTECTION',
    'ENGINE COOLING SYSTEM',
    'ENGINE EXHAUST SYSTEM',
}

# Verified FAA/CAAP answers for the 10 items where bold formatting was omitted in the source PDF
UNBOLDED_FALLBACK_ANSWERS = {
    'anadvantageoftheaxialflowcompressorisits': 2,
    'whatistheradiallocationofthetwonorthpolesofafourpolerotatingmagnetinahightensionmagneto': 0,
    'whentimingamagnetointernallythealignmentofthetimingmarksindicatesthatthe': 2,
    'whenusingatiminglighttotimeamagnetotoanaircraftenginethemagnetoswitchshouldbeplacedinthe': 0,
    'oneofthethingsameteringorificeinamainairbleedhelpstoaccomplishatagivenaltitudeinacarburetoris': 2,
    'idlecutoffisaccomplishedonacarburetorequippedwithabacksuctionmixturecontrolby': 0,
    'whichofthefollowingdefectsiscauseforrejectionofwoodpropellers': 1,
    'asmanifoldpressureincreasesinareciprocatingenginethe': 2,
    'iftheturbochargerwastegateiscompletelyclosed': 2,
    'whatisthepurposeoftherateofchangecontrollerinaturbochargersystem': 1,
}

SUBJECT_NAMES = [
    'Air Law & Airworthiness',
    'Natural Science & Aircraft General Knowledge',
    'Aircraft Engineering',
    'Aircraft Maintenance',
    'Human Performance',
    'Airframe',
    'Powerplant',
]


def clean_text(text):
    text = text.replace('\u00a0', ' ')
    text = re.sub(r'[ \t]+', ' ', text)
    # Clean common spacing around punctuation without breaking intentional newlines
    lines = [re.sub(r'\s+', ' ', ln).strip() for ln in text.split('\n')]
    return '\n'.join(ln for ln in lines if ln)


def extract_lines(doc):
    all_lines = []
    for pno, page in enumerate(doc):
        mid = page.rect.width / 2.0
        col_raw = [[], []]
        d = page.get_text('dict')
        for b in d['blocks']:
            if b.get('type') != 0:
                continue
            for l in b['lines']:
                text = ''.join(s['text'] for s in l['spans']).strip()
                if not text:
                    continue
                x0, y0 = l['bbox'][0], l['bbox'][1]
                col = 0 if x0 < mid - 5 else 1
                col_raw[col].append({
                    'page': pno + 1,
                    'col': col,
                    'x0': x0,
                    'y0': y0,
                    'spans': l['spans'],
                    'text': text,
                })
        for col in (0, 1):
            col_raw[col].sort(key=lambda r: (r['y0'], r['x0']))
            clusters = []
            for item in col_raw[col]:
                if clusters and abs(item['y0'] - clusters[-1][0]['y0']) <= 3.5:
                    clusters[-1].append(item)
                else:
                    clusters.append([item])
            for cl in clusters:
                cl.sort(key=lambda r: r['x0'])
                spans, parts = [], []
                for item in cl:
                    spans.extend(item['spans'])
                    parts.append(item['text'])
                all_lines.append({
                    'page': pno + 1,
                    'col': col,
                    'x0': cl[0]['x0'],
                    'y0': cl[0]['y0'],
                    'text': ' '.join(parts),
                    'spans': spans,
                })
    return all_lines


def span_bold_stats(spans, skip_prefix_chars=0):
    bold = total = skipped = 0
    for s in spans:
        is_b = bool(s['flags'] & 16) or ('bold' in s['font'].lower())
        for ch in s['text']:
            if ch.isspace():
                continue
            if skipped < skip_prefix_chars:
                skipped += 1
                continue
            total += 1
            if is_b:
                bold += 1
    return bold, total


def format_topic(header_text):
    mapping = {
        'RECIPROCATING ENGINES': 'Reciprocating Engines',
        'TURBINE ENGINES': 'Turbine Engines',
        'ENGINE INSTRUMENT SYSTEM': 'Engine Instrument System',
        'IGNITION & STARTING SYSTEM': 'Ignition & Starting System',
        'FUEL METERING SYSTEMS': 'Fuel Metering Systems',
        'PROPELLERS': 'Propellers',
        'AUXILIARY POWER UNIT': 'Auxiliary Power Unit (APU)',
        'INDUCTION AND ENGINE AIRFLOW SYSTEM': 'Induction & Engine Airflow System',
        'ENGINE INSPECTION': 'Engine Inspection',
        'ENGINE FUEL SYSTEM': 'Engine Fuel System',
        'LUBRICATION SYSTEM': 'Lubrication System',
        'ENGINE ELECTRICAL SYSTEM': 'Engine Electrical System',
    }
    return mapping.get(header_text, header_text.title())


def parse_pdf():
    doc = pymupdf.open(PDF_PATH)
    lines = extract_lines(doc)

    raw_questions = []
    topic = 'Powerplant'
    cur = None
    cur_choice_idx = None

    def finish():
        nonlocal cur, cur_choice_idx
        if cur is not None:
            raw_questions.append(cur)
        cur = None
        cur_choice_idx = None

    for ln in lines:
        t = re.sub(r'\s+', ' ', ln['text']).strip()
        b_all, t_all = span_bold_stats(ln['spans'], 0)
        is_line_bold = t_all > 0 and (b_all / t_all) >= 0.8

        # Strict header check: ALL CAPS + bold + matches known topic header
        if t.isupper() and is_line_bold and t in HEADERS:
            finish()
            if t != 'POWERPLANT RATING REVIEWER':
                topic = format_topic(t)
            continue

        # Choice marker: a./b./c. or d./e./f. (some repeated pages in source PDF used d/e/f)
        m_choice = re.match(r'^([a-fA-F])\.\s*(.*)$', t)
        if cur is not None and m_choice:
            letter = m_choice.group(1).lower()
            n = len(cur['choices'])
            valid = False
            if n == 0 and letter in ('a', 'd'):
                valid = True
            elif n > 0:
                prev_letter = cur['choices'][-1]['letter']
                if ord(letter) == ord(prev_letter) + 1:
                    valid = True
            if valid:
                rest = m_choice.group(2).strip()
                b_c, t_c = span_bold_stats(ln['spans'], skip_prefix_chars=2)
                cur['choices'].append({'letter': letter, 'text': rest, 'bold': b_c, 'total': t_c})
                cur_choice_idx = len(cur['choices']) - 1
                continue

        # Question number: e.g. '1.' or '42. Text...'
        m_q = re.match(r'^(\d{1,3})\.\s*(.*)$', t)
        if m_q:
            num = int(m_q.group(1))
            rest = m_q.group(2).strip()
            if cur is None or len(cur['choices']) >= 2:
                finish()
                cur = {
                    'page': ln['page'],
                    'num': num,
                    'topic': topic,
                    'text': rest,
                    'choices': [],
                }
                cur_choice_idx = None
                continue

        if cur is None:
            continue

        b_c, t_c = span_bold_stats(ln['spans'], 0)
        if cur_choice_idx is not None:
            ch = cur['choices'][cur_choice_idx]
            # Special fix for PDF line where 'c.' label was omitted before a bold third choice (p45 #5)
            if (
                len(cur['choices']) == 2
                and cur_choice_idx == 1
                and ch['bold'] == 0
                and ch['total'] > 10
                and t_c > 10
                and (b_c / t_c) >= 0.8
            ):
                cur['choices'].append({'letter': 'c', 'text': t, 'bold': b_c, 'total': t_c})
                cur_choice_idx = 2
            else:
                ch['text'] = (ch['text'] + ' ' + t).strip() if ch['text'] else t
                ch['bold'] += b_c
                ch['total'] += t_c
        else:
            if re.match(r'^\d+\.\s', t) or re.match(r'^\(\d+\)\s', t):
                cur['text'] = (cur['text'] + '\n' + t).strip()
            else:
                cur['text'] = (cur['text'] + ' ' + t).strip() if cur['text'] else t

    finish()

    # Deduplicate (source PDF repeats Electrical, Lubrication, and Inspection at the end)
    unique = []
    seen = {}
    for q in raw_questions:
        stem_clean = clean_text(q['text'])
        key = re.sub(r'\W+', '', stem_clean.lower())
        if not key or len(q['choices']) < 2:
            continue

        bold_idxs = [i for i, c in enumerate(q['choices']) if c['total'] > 0 and (c['bold'] / c['total']) >= 0.4]

        if key in seen:
            orig = seen[key]
            if orig['correctIndex'] is None and len(bold_idxs) == 1 and len(q['choices']) == len(orig['choices']):
                orig['correctIndex'] = bold_idxs[0]
            continue

        correct_idx = bold_idxs[0] if len(bold_idxs) == 1 else None
        if correct_idx is None and key in UNBOLDED_FALLBACK_ANSWERS:
            correct_idx = UNBOLDED_FALLBACK_ANSWERS[key]

        entry = {
            'subjectId': 'powerplant',
            'topic': q['topic'],
            'reference': 'Powerplant Rating Reviewer',
            'question': stem_clean,
            'choices': [clean_text(c['text']) for c in q['choices']],
            'correctIndex': correct_idx,
            'explanation': '',
        }
        seen[key] = entry
        unique.append(entry)

    # Validate & assign clean sequential IDs
    final_items = []
    missing_answers = []
    for idx, item in enumerate(unique, start=1):
        if item['correctIndex'] is None:
            missing_answers.append((idx, item['question'][:80]))
            continue
        final_items.append({
            'id': f'PP-{idx:04d}',
            'subjectId': 'powerplant',
            'topic': item['topic'],
            'reference': item['reference'],
            'question': item['question'],
            'choices': item['choices'],
            'correctIndex': item['correctIndex'],
            'explanation': item['explanation'],
        })

    print(f'Raw parsed: {len(raw_questions)}')
    print(f'Unique valid questions: {len(final_items)}')
    print(f'Missing answers skipped: {len(missing_answers)}')
    for m in missing_answers:
        print('  MISSING:', m)
    print('Topic distribution:')
    for t_name, cnt in Counter(x['topic'] for x in final_items).most_common():
        print(f'  {t_name}: {cnt}')

    return final_items


def style_workbook_sheet(ws):
    navy_fill = PatternFill('solid', fgColor='0B1F44')
    gold_fill = PatternFill('solid', fgColor='FFF5D1')
    header_font = Font(name='Segoe UI', size=11, bold=True, color='FFFFFF')
    thin = Side(style='thin', color='DCE3F0')
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for cell in ws[1]:
        cell.fill = navy_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        cell.border = border
    ws.row_dimensions[1].height = 28

    col_widths = {
        'A': 34,  # Subject
        'B': 26,  # Topic
        'C': 56,  # Question
        'D': 32,  # Choice A
        'E': 32,  # Choice B
        'F': 32,  # Choice C
        'G': 32,  # Choice D (Optional)
        'H': 16,  # Correct Answer
        'I': 42,  # Explanation (Optional)
        'J': 26,  # Reference (Optional)
        'K': 14,  # ID (Optional)
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width

    ws.freeze_panes = 'A2'
    return gold_fill, border


def build_excel_workbook(path, rows, is_template=False):
    wb = Workbook()
    ws = wb.active
    ws.title = 'Questions'

    headers = [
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
    ]
    ws.append(headers)
    gold_fill, border = style_workbook_sheet(ws)

    letters = ['A', 'B', 'C', 'D']
    body_font = Font(name='Segoe UI', size=10, color='0D1E3D')

    for r_idx, row in enumerate(rows, start=2):
        ws.append(row)
        for c_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=r_idx, column=c_idx)
            cell.font = body_font
            cell.alignment = Alignment(vertical='top', wrap_text=True)
            cell.border = border
            if is_template and r_idx == 2:
                cell.fill = gold_fill

    # Add Subject and Correct Answer dropdown data validations
    dv_subject = DataValidation(
        type='list',
        formula1='=Subjects!$A$2:$A$8',
        allow_blank=True,
    )
    dv_answer = DataValidation(
        type='list',
        formula1='"A,B,C,D"',
        allow_blank=True,
    )
    ws.add_data_validation(dv_subject)
    ws.add_data_validation(dv_answer)
    max_val_row = max(500, len(rows) + 200)
    dv_subject.add(f'A2:A{max_val_row}')
    dv_answer.add(f'H2:H{max_val_row}')

    # Sheet 2: Subjects & Instructions
    ws2 = wb.create_sheet(title='Subjects')
    ws2.append(['Valid Subject Name', 'Category', 'Official Item Count', 'Official Time Allocation', 'Subject ID'])
    navy_fill = PatternFill('solid', fgColor='0B1F44')
    header_font = Font(name='Segoe UI', size=11, bold=True, color='FFFFFF')
    for cell in ws2[1]:
        cell.fill = navy_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal='center', vertical='center')

    subject_meta = [
        ['Air Law & Airworthiness', 'Core Subjects', 30, '~1 hour (60 min)', 'air-law'],
        ['Natural Science & Aircraft General Knowledge', 'Core Subjects', 30, '~1 hour (60 min)', 'natural-science'],
        ['Aircraft Engineering', 'Core Subjects', 30, '~1 hour (60 min)', 'aircraft-engineering'],
        ['Aircraft Maintenance', 'Core Subjects', 30, '~1 hour (60 min)', 'aircraft-maintenance'],
        ['Human Performance', 'Core Subjects', 30, '~1 hour (60 min)', 'human-performance'],
        ['Airframe', 'Rating Subjects', 50, '~1 to 1.5 hours (90 min)', 'airframe'],
        ['Powerplant', 'Rating Subjects', 50, '~1 to 1.5 hours (90 min)', 'powerplant'],
    ]
    for sm in subject_meta:
        ws2.append(sm)

    ws2.append([])
    ws2.append(['HOW TO USE THIS TEMPLATE'])
    ws2['A10'].font = Font(name='Segoe UI', size=12, bold=True, color='0B1F44')
    instructions = [
        ['1. Fill in your questions on the "Questions" tab starting at row 2 (delete or replace the example row first).'],
        ['2. "Subject": Pick from the dropdown (or leave blank to import into whichever subject you select inside AMT Reviewer).'],
        ['3. "Choice A" and "Choice B" are required. "Choice C" and "Choice D" are optional (leave Choice D blank for 3-choice FAA/CAAP questions).'],
        ['4. "Correct Answer": Enter A, B, C, or D (case-insensitive). You may also enter 1-4 or the exact text of the correct choice.'],
        ['5. "Topic", "Explanation", "Reference", and "ID" are optional. Missing IDs are generated automatically on import.'],
        ['6. Save as .xlsx (or .csv) and upload in AMT Reviewer -> Question Bank -> Import Excel / JSON.'],
    ]
    for inst in instructions:
        ws2.append(inst)

    ws2.column_dimensions['A'].width = 46
    ws2.column_dimensions['B'].width = 18
    ws2.column_dimensions['C'].width = 20
    ws2.column_dimensions['D'].width = 26
    ws2.column_dimensions['E'].width = 24

    wb.save(path)


def main():
    items = parse_pdf()

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8') as f:
        json.dump(items, f, indent=2, ensure_ascii=False)
    print(f'Saved {len(items)} questions to {OUT_JSON}')

    # 1. Generate clean reusable Excel template with 1 clearly marked sample row
    template_rows = [
        [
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
        ]
    ]
    build_excel_workbook(OUT_TEMPLATE, template_rows, is_template=True)
    print(f'Saved Excel template to {OUT_TEMPLATE}')

    # 2. Export full Powerplant dataset in the exact same compatible Excel format
    letters = ['A', 'B', 'C', 'D']
    pp_rows = []
    for item in items:
        ch = item['choices']
        pp_rows.append([
            'Powerplant',
            item['topic'],
            item['question'],
            ch[0] if len(ch) > 0 else '',
            ch[1] if len(ch) > 1 else '',
            ch[2] if len(ch) > 2 else '',
            ch[3] if len(ch) > 3 else '',
            letters[item['correctIndex']],
            item['explanation'],
            item['reference'],
            item['id'],
        ])
    build_excel_workbook(OUT_POWERPLANT_XLSX, pp_rows, is_template=False)
    print(f'Saved Powerplant Excel dataset to {OUT_POWERPLANT_XLSX}')


if __name__ == '__main__':
    main()

# Deutsch Trainer: vocabulary audit

Status: complete, generated 2026-12-02, dataset version 1.0.0.

## 1. Source

1. Original PDF: `Scanned Documents.pdf`
2. Processed pages: 9 of 9
3. The PDF has no text layer. Every page was transcribed visually from 2000 px renders and cross-checked cell by cell against macOS Vision OCR. All OCR mismatches were OCR misreads (dropped umlauts, missed short cells); none required a change to the transcription.
4. Page 7 is printed rotated by 90°; it was rotated before reading.

## 2. Raw entries per page

| Page | Raw rows | Content |
|---|---|---|
| 1 | 25 | main verb table, A1 |
| 2 | 32 | main verb table, A1-A2 |
| 3 | 33 | main verb table, A2-B1 |
| 4 | 32 | main verb table, B1-B2 |
| 5 | 32 | main verb table, B2-C1 |
| 6 | 16 | main verb table, C1-C2, plus grammar notes (Anmerkungen) |
| 7 | 14 | footnote: verbs with strong and weak forms (* marks) |
| 8 | 36 | separate table without CEFR level (Infinitiv, Präteritum, Partizip II, Переклад) |
| 9 | 21 | Perfekt phrase list 'Ich habe ...' |

Total raw rows: 241. Page 6 notes are stored verbatim in `vocabulary.raw.json` (`pages[5].notesText`).

## 3. Normalized entries per CEFR level

| File | Entries | Examples |
|---|---|---|
| A1.json | 35 | 5 |
| A2.json | 26 | 0 |
| B1.json | 55 | 0 |
| B2.json | 20 | 0 |
| C1.json | 22 | 0 |
| C2.json | 12 | 0 |
| unclassified.json | 19 | 18 |

1. Total unique entries: 189
2. Entries by part of speech: verb: 189
3. Entries flagged `needsReview`: 2
4. Entries with reverse-translation warnings: 16

Levels are taken only from the `Sprachniveau` column. Entries without a printed level are in `unclassified.json`:

1. `aufräumen`: pages [9]
2. `frühstücken`: pages [9]
3. `fernsehen`: pages [9]
4. `einkaufen`: pages [9]
5. `telefonieren`: pages [9]
6. `arbeiten`: pages [9]
7. `machen`: pages [9]
8. `lernen`: pages [9]
9. `kochen`: pages [9]
10. `anrufen`: pages [9]
11. `einladen`: pages [9]
12. `surfen`: pages [9]
13. `hören`: pages [9]
14. `spielen`: pages [9]
15. `malen`: pages [9]
16. `fotografieren`: pages [9]
17. `tanzen`: pages [9]
18. `dürfen`: pages [6]
19. `sollen`: pages [6]

## 4. Original content and generated enrichment

| Item | Original (PDF) | Generated |
|---|---|---|
| Ukrainian translations | 213 | 70 |
| Example sentences | 23 | 0 |
| Grammatical forms | main-table forms of 170 verbs | forms of 19 verbs not in the main table |
| Senses | none | 0 senses in 0 entries |
| Form variants | 28 | 0 |

1. Original translations: every item of `Meine Sprache` (page 1-6), `Переклад` (page 8) and the Ukrainian on page 9, split at `;` and `,` outside parentheses, stored verbatim in `translations.source`.
2. Generated translations: `primary` and `alternatives` items and sense translations that are not in `translations.source`.
3. Original examples: page 9 lines completed with the heading `Ich habe ...`, e.g. `... gelesen` becomes `Ich habe gelesen.`; the line with `getroffen/eingeladen` and `Fußball/Tennis` gives two examples each. Their Ukrainian translations are generated, because the PDF gives only the infinitive translation.
4. Generated examples carry `origin: "generated"`.

## 5. Duplicate handling

1. Page 8 table: all 36 rows duplicate verbs from the main table (pages 1-4). Merged into the existing canonical entries; page 8 translations appended to `translations.source` (duplicates removed); level kept from the main table because page 8 has no level.
2. Page 9 `schlafen` (line 4) merged into the main-table entry (level A1).
3. Page 9 `lesen` (line 10) merged into the main-table entry (level A1).
4. Page 9 `essen` (line 12) merged into the main-table entry (level A1).
5. Page 9 `treffen` (line 14) merged into the main-table entry (level A1).
6. Page 9 `singen` (line 18) merged into the main-table entry (level A1).
7. No verb occurs twice inside the main table (pages 1-6), so there are no cross-level duplicates and no level had to be chosen.
8. Page 7 footnote rows are attached to their main-table entries as `formVariants` with `origin: "source"`; `wenden` is attached to `sich wenden`.
9. `dürfen` and `sollen` appear only in the page 6 notes. They got their own entries in `unclassified.json` with an empty `translations.source`.

## 6. Conflicts between source tables

1. None.

The main-table value is kept in `forms`; the page 8 value stays in `vocabulary.raw.json` and in `source.originalText`.

## 7. Potential errors in the source

The source is never changed. Each point is stored in the entry's `corrections` array.

| # | Entry | Field | Source value | Issue | Suggestion | Status |
|---|---|---|---|---|---|---|
| 1 | `backen` (A2) | praeteritum | buk | Table and page 8 give only 'buk'; page 7 footnote marks 'backte' as the usual form, 'buk' as dated. | backte (buk) | verified |
| 2 | `nennen` (A2) | translation | називати(ся) | nennen is 'називати'; 'називатися' is sich nennen / heißen. | називати | verified |
| 3 | `sinken` (B1) | translation | опускати | sinken is intransitive (to sink, go down); 'опускати' is transitive. | опускатися; тонути | unresolved, needs review |
| 4 | `rinnen` (C1) | translation | струминитися | Non-standard Ukrainian word; standard form is 'струменіти'. | струменіти; текти | unresolved, needs review |

## 8. Verified corrections

1. `backen`: praeteritum `buk` -> backte (buk)
2. `nennen`: translation `називати(ся)` -> називати

## 9. Unresolved ambiguities (manual review)

1. `sinken` (B1): Source translation 'опускати' does not match the intransitive verb.
2. `rinnen` (C1): Source word 'струминитися' is non-standard.

### 9.1 Reverse-translation ambiguity (Ukrainian -> German)

A Ukrainian prompt that matches more than one German entry. Stored per entry in `reverseTranslationWarnings`.

1. `бігти`: `laufen`, `rennen`
2. `змушувати`: `bewegen`, `zwingen`
3. `знати`: `kennen`, `wissen`
4. `зробити`: `machen`, `tun`
5. `кидати`: `schmeißen`, `werfen`
6. `мусити`: `müssen`, `sollen`
7. `подобатися`: `gefallen`, `mögen`
8. `робити`: `machen`, `tun`
9. `текти`: `fließen`, `rinnen`

## 10. JSON validation

Result: PASS

1. A1.json: valid JSON
2. A2.json: valid JSON
3. B1.json: valid JSON
4. B2.json: valid JSON
5. C1.json: valid JSON
6. C2.json: valid JSON
7. index.json: valid JSON
8. unclassified.json: valid JSON
9. vocabulary.raw.json: valid JSON
10. entry ids unique (189)
11. example ids unique (23)
12. sense/variant ids unique (28)
13. raw rows mapped: 241 rows, all present in entries
14. main-table rows checked for level/forms/translations: 170
15. index.json counts match level files

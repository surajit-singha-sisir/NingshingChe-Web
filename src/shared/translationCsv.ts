/**
 * CSV and matrix helpers shared by the Studio API and its browser client.
 *
 * The database stores one RFC4180 `key,value` document per language. The
 * dashboard sheet is a matrix with an explicit key column so a translated
 * Bangla value can never be confused with the app's original lookup key.
 */

export const TRANSLATION_LANGUAGES = ['bpy', 'bn', 'en'] as const;
export type TranslationLanguage = (typeof TRANSLATION_LANGUAGES)[number];

export interface LanguageFileRecord {
  lang: string;
  label?: string;
  csv: string;
  row_count?: number;
  updated_at?: string;
}

export interface TranslationRow {
  key: string;
  bpy: string;
  bn: string;
  en: string;
}

/** Optional language properties distinguish an omitted column from a blank cell. */
export interface TranslationInputRow {
  key: string;
  bpy?: string;
  bn?: string;
  en?: string;
}

function csvError(message: string): Error {
  return new Error(`Invalid translation CSV: ${message}`);
}

/** Parse RFC4180 CSV, including escaped quotes and embedded newlines. */
export function parseCsv(text: string): string[][] {
  if (typeof text !== 'string') throw csvError('the document must be text.');
  const clean = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  let afterQuote = false;

  const endRecord = (): void => {
    record.push(field);
    records.push(record);
    record = [];
    field = '';
    afterQuote = false;
  };

  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (quoted) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          afterQuote = true;
        }
      } else field += char;
      continue;
    }

    if (afterQuote) {
      if (char === ',') {
        record.push(field);
        field = '';
        afterQuote = false;
        continue;
      }
      if (char === '\n' || char === '\r') {
        if (char === '\r' && clean[index + 1] === '\n') index += 1;
        endRecord();
        continue;
      }
      // Excel and other spreadsheet programs sometimes leave whitespace after
      // a closing quote. It is not part of the quoted value.
      if (char === ' ' || char === '\t') continue;
      throw csvError(`unexpected character after a closing quote at character ${index + 1}.`);
    }

    if (char === '"') {
      if (field.length) throw csvError(`unexpected quote at character ${index + 1}.`);
      quoted = true;
      continue;
    }
    if (char === ',') {
      record.push(field);
      field = '';
      continue;
    }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[index + 1] === '\n') index += 1;
      endRecord();
      continue;
    }
    field += char;
  }

  if (quoted) throw csvError('a quoted field is not closed.');
  if (afterQuote || field.length || record.length) endRecord();

  // A final newline, or a few blank lines, does not create translation rows.
  while (records.length && records[records.length - 1].every((cell) => !cell.trim())) records.pop();
  return records;
}

export function serializeCsv(records: string[][]): string {
  const cell = (value: unknown): string => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `${records.map((record) => record.map(cell).join(',')).join('\n')}\n`;
}

/** Read the database's key,value representation without losing blank values. */
export function parseLanguagePairs(text: string): [string, string][] {
  if (!text.trim()) return [];
  const records = parseCsv(text);
  if (!records.length) return [];
  const header = records[0].map((cell) => cell.trim().toLowerCase());
  if (header[0] !== 'key' || header[1] !== 'value') {
    throw csvError('each stored language file must start with a key,value header.');
  }
  const pairs: [string, string][] = [];
  const seen = new Set<string>();
  for (let index = 1; index < records.length; index += 1) {
    const cells = records[index];
    if (cells.every((cell) => !cell.trim())) continue;
    if (cells.length !== 2) throw csvError(`row ${index + 1} must contain exactly two fields.`);
    const key = cells[0].trim();
    if (!key) throw csvError(`row ${index + 1} has an empty key.`);
    if (seen.has(key)) throw csvError(`row ${index + 1} repeats the key “${key}”.`);
    seen.add(key);
    pairs.push([key, cells[1]]);
  }
  return pairs;
}

export function writeLanguageCsv(pairs: [string, string][]): string {
  return serializeCsv([['key', 'value'], ...pairs.map(([key, value]) => [key, value])]);
}

/**
 * Build the union of all stored keys. Bishnupriya Manipuri supplies the initial
 * order; Bangla and English keys not present there are appended, never dropped.
 */
export function buildTranslationRows(files: LanguageFileRecord[]): TranslationRow[] {
  const maps = new Map<TranslationLanguage, Map<string, string>>();
  for (const lang of TRANSLATION_LANGUAGES) {
    const file = files.find((candidate) => candidate.lang === lang);
    const pairs = file ? parseLanguagePairs(file.csv || '') : [];
    maps.set(lang, new Map(pairs));
  }

  const keys: string[] = [];
  const seen = new Set<string>();
  for (const lang of TRANSLATION_LANGUAGES) {
    for (const key of maps.get(lang)?.keys() ?? []) {
      if (seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys.map((key) => ({
    key,
    bpy: maps.get('bpy')?.get(key) ?? '',
    bn: maps.get('bn')?.get(key) ?? '',
    en: maps.get('en')?.get(key) ?? '',
  }));
}

/** The spreadsheet shape used by the previous dashboard and by Excel users. */
export function translationMatrixCsv(rows: TranslationRow[]): string {
  return serializeCsv([
    ['#', 'bpy', 'bn', 'en', 'key'],
    ...rows.map((row, index) => [String(index + 1), row.bpy, row.bn, row.en, row.key]),
  ]);
}

function isLanguage(value: string | undefined): value is TranslationLanguage {
  return value === 'bpy' || value === 'bn' || value === 'en';
}

/**
 * Read either the exported matrix or a single key,value/key,lang document.
 * Omitted language columns stay omitted; a present blank cell stays blank.
 */
export function parseTranslationInputCsv(text: string, defaultLanguage: TranslationLanguage = 'bpy'): TranslationInputRow[] {
  const records = parseCsv(text);
  if (!records.length) throw csvError('the file is empty.');
  const header = records[0].map((cell) => cell.trim().toLowerCase());
  const keyAt = header.indexOf('key');
  const languageAt = new Map<TranslationLanguage, number>();
  for (const lang of TRANSLATION_LANGUAGES) {
    const at = header.indexOf(lang);
    if (at >= 0) languageAt.set(lang, at);
  }

  // A plain key,value file is accepted as an import into the editable language.
  // key,bpy/key,bn/key,en are unambiguous single-language variants too.
  if (keyAt === 0 && header.length >= 2 && (header[1] === 'value' || isLanguage(header[1])) && languageAt.size <= 1) {
    const lang = isLanguage(header[1]) ? header[1] : defaultLanguage;
    const rows: TranslationInputRow[] = [];
    const seen = new Set<string>();
    for (let index = 1; index < records.length; index += 1) {
      const cells = records[index];
      if (cells.every((cell) => !cell.trim())) continue;
      const key = (cells[0] ?? '').trim();
      if (!key) throw csvError(`row ${index + 1} has an empty key.`);
      if (seen.has(key)) throw csvError(`row ${index + 1} repeats the key “${key}”.`);
      seen.add(key);
      rows.push({ key, [lang]: cells[1] ?? '' });
    }
    return rows;
  }

  if (!languageAt.size) throw csvError('expected a bpy, bn, or en column.');
  if (keyAt < 0 && !languageAt.has('bn')) throw csvError('expected a key column or a bn column for row matching.');

  const rows: TranslationInputRow[] = [];
  const seen = new Set<string>();
  for (let index = 1; index < records.length; index += 1) {
    const cells = records[index];
    if (cells.every((cell) => !cell.trim())) continue;
    const explicitKey = keyAt >= 0 ? (cells[keyAt] ?? '').trim() : '';
    const bengali = languageAt.has('bn') ? (cells[languageAt.get('bn') as number] ?? '') : '';
    const key = explicitKey || bengali.trim();
    if (!key) throw csvError(`row ${index + 1} has neither a key nor a Bangla value.`);
    if (seen.has(key)) throw csvError(`row ${index + 1} repeats the key “${key}”.`);
    seen.add(key);
    const row: TranslationInputRow = { key };
    for (const lang of TRANSLATION_LANGUAGES) {
      const at = languageAt.get(lang);
      if (at !== undefined) row[lang] = cells[at] ?? '';
    }
    rows.push(row);
  }
  if (!rows.length) throw csvError('the file contains no translation rows.');
  return rows;
}

/** Only whitespace is ignored; punctuation and wording remain significant. */
export function spaceInsensitive(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function sameTranslationValue(left: unknown, right: unknown): boolean {
  return spaceInsensitive(left) === spaceInsensitive(right);
}

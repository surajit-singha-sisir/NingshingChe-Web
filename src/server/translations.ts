import type { Db } from './db.js';
import { ApiError, badRequest, notFound } from './errors.js';
import { hasDashboardPermission, type StudioSession } from './studio.js';
import {
  TRANSLATION_LANGUAGES,
  buildTranslationRows,
  parseTranslationInputCsv,
  sameTranslationValue,
  spaceInsensitive,
  translationMatrixCsv,
  writeLanguageCsv,
  type LanguageFileRecord,
  type TranslationInputRow,
  type TranslationLanguage,
  type TranslationRow,
} from '../shared/translationCsv.js';

export interface StudioTranslationFile {
  lang: TranslationLanguage;
  label: string;
  rowCount: number;
  updatedAt: string;
}

export interface StudioTranslationPayload {
  files: StudioTranslationFile[];
  rows: TranslationRow[];
  total: number;
  editable: ['bpy'];
  readOnly: ['bn', 'en'];
}

export interface StudioTranslationWriteResult {
  ok: true;
  changed: boolean;
  rowCount: number;
  updatedAt: string;
}

interface TranslationState {
  files: LanguageFileRecord[];
  rows: TranslationRow[];
  byKey: Map<string, TranslationRow>;
}

const hasOwn = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);
const languageLabel = (lang: TranslationLanguage): string => lang === 'bpy' ? 'Bishnupriya Manipuri' : lang === 'bn' ? 'Bangla' : 'English';

function assertSettings(session: StudioSession): void {
  if (!hasDashboardPermission(session, 'settings')) {
    throw new ApiError(403, 'forbidden', 'This needs the settings permission.');
  }
}

/** Always read the table at request time; never use a browser grid as a source. */
export async function listStudioTranslationFiles(db: Db, session: StudioSession): Promise<LanguageFileRecord[]> {
  assertSettings(session);
  const result = await db.select<LanguageFileRecord>('app_language_files', {
    select: 'lang,label,csv,row_count,updated_at',
    order: 'lang.asc',
    session: session.sid,
  });
  return result.rows
    .filter((row) => TRANSLATION_LANGUAGES.includes(row.lang as TranslationLanguage))
    .map((row) => ({
      lang: row.lang,
      label: typeof row.label === 'string' ? row.label : '',
      csv: typeof row.csv === 'string' ? row.csv : '',
      row_count: Number(row.row_count) || 0,
      updated_at: typeof row.updated_at === 'string' ? row.updated_at : '',
    }))
    .sort((left, right) => TRANSLATION_LANGUAGES.indexOf(left.lang as TranslationLanguage) - TRANSLATION_LANGUAGES.indexOf(right.lang as TranslationLanguage));
}

function stateFromFiles(files: LanguageFileRecord[]): TranslationState {
  try {
    const rows = buildTranslationRows(files);
    return { files, rows, byKey: new Map(rows.map((row) => [row.key, row])) };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'The stored language file is invalid.';
    throw badRequest(message);
  }
}

function fileSummary(file: LanguageFileRecord): StudioTranslationFile {
  return {
    lang: file.lang as TranslationLanguage,
    label: file.label || languageLabel(file.lang as TranslationLanguage),
    rowCount: Number(file.row_count) || 0,
    updatedAt: file.updated_at || '',
  };
}

export async function getStudioTranslationPayload(db: Db, session: StudioSession): Promise<StudioTranslationPayload> {
  const files = await listStudioTranslationFiles(db, session);
  const state = stateFromFiles(files);
  return {
    files: files.map(fileSummary),
    rows: state.rows,
    total: state.rows.length,
    editable: ['bpy'],
    readOnly: ['bn', 'en'],
  };
}

/** Export is deliberately a fresh database read, not a serialization of the grid. */
export async function getStudioTranslationExport(db: Db, session: StudioSession): Promise<{ csv: string; filename: string; generatedAt: string }> {
  const files = await listStudioTranslationFiles(db, session);
  const state = stateFromFiles(files);
  return {
    csv: translationMatrixCsv(state.rows),
    filename: 'ningshingche-translations.csv',
    generatedAt: new Date().toISOString(),
  };
}

function inputRows(body: unknown): TranslationInputRow[] {
  try {
    if (typeof body === 'string') return parseTranslationInputCsv(body);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('Send a CSV document or an array of translation rows.');
    }
    const input = body as Record<string, unknown>;
    if (typeof input.csv === 'string') {
      if (input.csv.length > 2_000_000) throw badRequest('The translation CSV is too large.');
      return parseTranslationInputCsv(input.csv);
    }
  } catch (cause) {
    if (cause instanceof ApiError) throw cause;
    throw badRequest(cause instanceof Error ? cause.message : 'The translation CSV could not be parsed.');
  }
  const input = body as Record<string, unknown>;
  if (!Array.isArray(input.rows)) throw badRequest('Send a CSV document or an array of translation rows.');
  if (!input.rows.length) throw badRequest('The translation import contains no rows.');
  if (input.rows.length > 10_000) throw badRequest('The translation import contains too many rows.');

  return input.rows.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw badRequest(`Translation row ${index + 1} must be an object.`);
    }
    const record = raw as Record<string, unknown>;
    if (typeof record.key !== 'string' || !record.key.trim()) {
      throw badRequest(`Translation row ${index + 1} needs a key.`);
    }
    const row: TranslationInputRow = { key: record.key.trim() };
    for (const lang of TRANSLATION_LANGUAGES) {
      if (!hasOwn(record, lang)) continue;
      const value = record[lang];
      if (value !== undefined && value !== null && typeof value !== 'string') {
        throw badRequest(`Translation row ${index + 1} has a non-text ${lang} value.`);
      }
      row[lang] = value == null ? '' : value as string;
    }
    return row;
  });
}

function readOnlyMismatch(rowNumber: number, lang: 'bn' | 'en'): ApiError {
  return new ApiError(
    400,
    'read_only_language_changed',
    `Row ${rowNumber}: ${languageLabel(lang)} is read-only. Restore the latest ${lang} value before importing; only spacing differences are ignored.`,
  );
}

/**
 * Merge an imported sheet into the editable Bishnupriya Manipuri file. Bangla
 * and English are checked against this request's fresh database snapshot and
 * are never included in the update payload.
 */
export async function writeStudioTranslation(
  db: Db,
  body: unknown,
  session: StudioSession,
): Promise<StudioTranslationWriteResult> {
  assertSettings(session);
  const incoming = inputRows(body);
  const files = await listStudioTranslationFiles(db, session);
  const state = stateFromFiles(files);
  const bpyFile = files.find((file) => file.lang === 'bpy');
  if (!bpyFile) throw notFound('The Bishnupriya Manipuri language file is missing.');

  const nextBpy = new Map(state.rows.map((row) => [row.key, row.bpy]));
  const seen = new Set<string>();
  let hasBpyInput = false;

  for (let index = 0; index < incoming.length; index += 1) {
    const input = incoming[index];
    const rowNumber = index + 2;
    let key = input.key.trim();
    if (!key) throw badRequest(`Row ${rowNumber} has an empty key.`);
    if (seen.has(key)) throw badRequest(`Row ${rowNumber} repeats the key “${key}”.`);

    let current = state.byKey.get(key);
    // Older sheets omitted the explicit key and used the Bangla cell as the
    // identity. Resolve that legacy shape only when it identifies one row.
    if (!current) {
      const matches = state.rows.filter((row) =>
        spaceInsensitive(row.key) === spaceInsensitive(key)
        || (row.bn.trim() && spaceInsensitive(row.bn) === spaceInsensitive(key)),
      );
      if (matches.length === 1) {
        current = matches[0];
        key = current.key;
      }
    }
    if (!current) throw badRequest(`Row ${rowNumber}: the key “${key}” is not present in the latest language files.`);
    if (seen.has(key)) throw badRequest(`Row ${rowNumber} repeats the key “${key}”.`);
    seen.add(key);

    for (const lang of ['bn', 'en'] as const) {
      if (!hasOwn(input, lang)) continue;
      const imported = input[lang] ?? '';
      const stored = current[lang] ?? '';
      // Compare with the stored value, not with the displayed fallback. In
      // particular, repeating a key cannot populate a blank read-only cell.
      if (!sameTranslationValue(imported, stored)) throw readOnlyMismatch(rowNumber, lang);
    }

    if (hasOwn(input, 'bpy')) {
      hasBpyInput = true;
      nextBpy.set(key, input.bpy ?? '');
    }
  }

  if (!hasBpyInput) throw badRequest('The import must include a bpy column or bpy row values.');

  // Keep every known key, preserve omitted values, and omit blank translations
  // just as the app's language-file writer does.
  const pairs: [string, string][] = state.rows
    .map((row) => [row.key, nextBpy.get(row.key) ?? ''] as [string, string])
    .filter(([, value]) => value.trim().length > 0);
  const csv = writeLanguageCsv(pairs);
  if (csv === bpyFile.csv) {
    return { ok: true, changed: false, rowCount: pairs.length, updatedAt: bpyFile.updated_at || '' };
  }

  const updatedAt = new Date().toISOString();
  let updated: Record<string, unknown>[];
  try {
    updated = await db.patch(
      'app_language_files',
      { lang: 'eq.bpy' },
      { csv, row_count: pairs.length, updated_at: updatedAt },
      session.sid,
      true,
    );
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 403) {
      throw new ApiError(403, 'forbidden', 'This needs the settings permission to update Bishnupriya Manipuri.');
    }
    throw cause;
  }
  if (!updated.length) throw notFound('The Bishnupriya Manipuri language file could not be updated.');
  const saved = updated[0];
  return {
    ok: true,
    changed: true,
    rowCount: pairs.length,
    updatedAt: typeof saved.updated_at === 'string' ? saved.updated_at : updatedAt,
  };
}

/** Explicitly reject attempts to target a read-only language at the route. */
export function assertEditableTranslationLanguage(value: string): TranslationLanguage {
  let lang = value;
  try { lang = decodeURIComponent(value); } catch { throw notFound('Language not found.'); }
  if (lang === 'bn' || lang === 'en') {
    throw new ApiError(403, 'read_only_language', `${languageLabel(lang)} is read-only. Only Bishnupriya Manipuri can be updated.`);
  }
  if (lang !== 'bpy') throw notFound('Language not found.');
  return lang;
}

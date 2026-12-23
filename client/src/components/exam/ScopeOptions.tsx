import React from 'react';
import { NATIONAL_EXAMS } from '@shared/curriculum';
import { t as tr } from '../../i18n';

/** What of the official paper we have questions for. */
interface Row { id: string; parts: string[] }
const formOf = (id: string) => NATIONAL_EXAMS.subjects.find((s) => s.subjects.includes(id));
export const partMarks = (id: string, part: string): number => formOf(id)?.parts.find((p) => p.id === part)?.marks ?? 25;
export const hasWhole = (row: Row | undefined): boolean => Boolean(row && row.parts.length === formOf(row.id)?.parts.length);
export const firstScope = (row: Row | undefined): string => (!row || hasWhole(row) ? 'full' : row.parts[0]);

export const ScopeOptions: React.FC<{ row: Row | undefined }> = ({ row }) => (
  <>
    {hasWhole(row) && <option value="full">{tr('Whole paper')} (100)</option>}
    {row?.parts.map((p) => <option key={p} value={p}>{tr('Part {id}', { id: p })} ({partMarks(row.id, p)})</option>)}
  </>
);

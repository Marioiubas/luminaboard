import React from 'react';
import { examPaperOf } from '@shared/curriculum';
import { t as tr } from '../../i18n';

/** What of the official paper we have questions for. */
interface Row { id: string; parts: string[] }
export const partMarks = (id: string, part: string): number => examPaperOf(id)?.parts.find((p) => p.id === part)?.marks ?? 25;
export const hasWhole = (row: Row | undefined): boolean => Boolean(row && row.parts.length === examPaperOf(row.id)?.parts.length);
export const firstScope = (row: Row | undefined): string => (!row || hasWhole(row) ? 'full' : row.parts[0]);

export const ScopeOptions: React.FC<{ row: Row | undefined }> = ({ row }) => (
  <>
    {hasWhole(row) && <option value="full">{tr('Whole paper')} (100)</option>}
    {row?.parts.map((p) => <option key={p} value={p}>{tr('Part {id}', { id: p })} ({partMarks(row.id, p)})</option>)}
  </>
);

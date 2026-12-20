/**
 * Texts that reach t() through a variable (category names, filter values), listed here so
 * `npm run i18n:check` sees them. Nothing imports this file.
 */
import { t } from './index';

export const dynamicTexts = (): string[] => [
  // Filter chips
  t('All'),
  // Template categories (server/templates.ts)
  t('Physics'),
  t('Math'),
  t('Biology'),
  t('Chemistry'),
  t('Computer Science'),
  t('Data & Climate'),
  t('Humanities'),
  // Toolkit categories (toolkits/toolkitRegistry.tsx)
  t('Science'),
  t('Computing'),
];

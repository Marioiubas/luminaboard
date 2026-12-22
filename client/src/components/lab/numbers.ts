import { getLang } from '../../i18n';

const LOCALE = getLang() === 'el' ? 'el-GR' : 'en-GB';
/** A number the way it is written in the site's language; very large and small ones as powers of ten. */
export function formatNumber(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  const big = Math.abs(n) >= 1e6 || (n !== 0 && Math.abs(n) < 10 ** -digits / 2);
  if (big && n !== 0) {
    const e = Math.floor(Math.log10(Math.abs(n)));
    return `${(n / 10 ** e).toLocaleString(LOCALE, { maximumFractionDigits: 2 })}·10${sup(e)}`;
  }
  return (Object.is(n, -0) ? 0 : n).toLocaleString(LOCALE, { maximumFractionDigits: digits, useGrouping: Math.abs(n) >= 10000 });
}
export const sup = (n: number): string => [...String(n)].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join('');

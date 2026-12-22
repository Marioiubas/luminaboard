import { t } from '../i18n';

/** The grader's reasons, in the reader's language. */
export function markReason(reason: string): string {
  const known: Record<string, string> = {
    'Right number, but the unit is missing.': t('Right number, but the unit is missing.'),
    'The unit is not the right kind of quantity.': t('The unit is not the right kind of quantity.'),
    'The value is not right.': t('The value is not right.'),
    'No number was given.': t('No number was given.'),
    'The answer gives different values. The teacher decides.': t('The answer gives different values. The teacher decides.'),
    'Not equivalent to the expected expression.': t('Not equivalent to the expected expression.'),
    'Right only where both are defined: check the domain.': t('Right only where both are defined: check the domain.'),
    'Correct. Mind the values where the original is not defined.': t('Correct. Mind the values where the original is not defined.'),
    'Could not be checked automatically. The teacher decides.': t('Could not be checked automatically. The teacher decides.'),
  };
  return known[reason] || reason;
}

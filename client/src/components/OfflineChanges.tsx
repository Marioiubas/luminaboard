import React from 'react';
import { t, tn } from '../i18n';

/** Board changes waiting for the connection, and any that could not be made when it came back. */
export const OfflineChanges: React.FC<{ waiting: number; refused: number }> = ({ waiting, refused }) => (
  <>
    {waiting > 0 && (
      <span
        className="inline-flex h-6 flex-shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2 text-xs font-medium text-amber-800"
        title={t('Your changes are saved on this device and will be sent when the connection is back.')}
        data-testid="offline-changes"
      >
        {tn(waiting, '1 change waiting', '{n} changes waiting')}
      </span>
    )}
    {refused > 0 && (
      <span
        role="status"
        className="inline-flex h-6 flex-shrink-0 items-center rounded-full border border-rose-200 bg-rose-50 px-2 text-xs font-medium text-rose-800"
        title={t('The slide was deleted, or drawing was closed, before the change arrived.')}
        data-testid="refused-changes"
      >
        {tn(refused, '1 change was not made', '{n} changes were not made')}
      </span>
    )}
  </>
);

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The one set of labels every enquiry-only service shows: the price slot reads
 * "Quote on Request", the action stays "Enquire Now", the hint "No upfront payment".
 */
export function useEnquiryLabels() {
  const { t } = useTranslation('common');
  return useMemo(
    () => ({
      quoteOnRequest: t('common:services.quoteOnRequest'),
      enquireNow: t('common:services.enquireNow'),
      noUpfrontPayment: t('common:services.noUpfrontPayment'),
    }),
    [t],
  );
}

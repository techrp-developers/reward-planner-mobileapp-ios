jest.mock('../src/modules/services/api/ServiceAPI', () => ({ getAllServicesCatalog: jest.fn() }));

import { parseCustomerPricing, withLegacyShowEnquiry } from '../src/modules/services/utils/customerPricing';
import { normalizeServiceData } from '../src/modules/services/utils/normalizeServiceData';
import { legacyServiceToCardItem, serviceCardAction } from '../src/modules/services/utils/legacyHomeItems';
import { legacyShowEnquiryIds } from '../src/modules/services/hooks/useLegacyShowEnquiry';

// Live shape of MSEB Name Change: legacy price object that still reads "book".
const legacyBook = {
  contract: 'customer_pricing.v1', variant_id: 7, pricing_mode: 'legacy', enquiry_only: false,
  purchasable: true, cta: 'book', payable: '750.00', regular_payable: '750.00',
};
const fixedBook = { ...legacyBook, pricing_mode: 'fixed_price' };

describe('dashboard "Show Enquiry" on legacy-priced services', () => {
  test('legacy price + Show Enquiry on becomes enquiry-only (no price, Enquire Now)', () => {
    const pricing = parseCustomerPricing(legacyBook, { legacyShowEnquiry: true });
    expect(pricing).toMatchObject({ enquiry_only: true, cta: 'enquire', purchasable: false, payable: null, can_earn: false });
  });

  test('without the toggle, or under a Service Master mode, server pricing stands', () => {
    expect(parseCustomerPricing(legacyBook)).toMatchObject({ enquiry_only: false, payable: '750.00' });
    expect(parseCustomerPricing(legacyBook, { legacyShowEnquiry: false })).toMatchObject({ payable: '750.00' });
    expect(parseCustomerPricing(fixedBook, { legacyShowEnquiry: true })).toMatchObject({ enquiry_only: false, payable: '750.00' });
  });

  test('service details: the service toggle turns every legacy variant into an enquiry', () => {
    const data = normalizeServiceData({
      data: { service: { id: 16, name: 'MSEB Name Change', show_enquiry: 1 }, variants: [{ id: 7, customer_pricing: legacyBook }] },
    });
    expect(data?.variants[0].pricing?.enquiry_only).toBe(true);
    const off = normalizeServiceData({
      data: { service: { id: 13, name: 'ITR', show_enquiry: 0 }, variants: [{ id: 9, customer_pricing: legacyBook }] },
    });
    expect(off?.variants[0].pricing?.payable).toBe('750.00');
  });

  test('legacy Home rows (enquiry: true) show Enquire Now', () => {
    const card = legacyServiceToCardItem({ service_id: 10, variant_id: 3, name: 'Car Insurance', enquiry: true, customer_pricing: legacyBook } as any);
    expect(card.pricing?.enquiry_only).toBe(true);
    expect(serviceCardAction(card)).toBe('Enquire Now');
  });

  test('catalogue ids cover rows that lack the toggle (category lists)', () => {
    const ids = legacyShowEnquiryIds([
      { id: 16, show_enquiry: 1, customer_pricing: { pricing_mode: 'legacy' } },
      { id: 18, show_enquiry: 1, customer_pricing: { pricing_mode: 'enquiry_only' } },
      { id: 13, show_enquiry: 0, customer_pricing: { pricing_mode: 'legacy' } },
    ]);
    expect([...ids]).toEqual([16]);
    const listed = parseCustomerPricing(legacyBook);
    expect(withLegacyShowEnquiry(listed, ids.has(16))?.enquiry_only).toBe(true);
    expect(withLegacyShowEnquiry(listed, ids.has(13))).toBe(listed);
  });
});

describe('enquiry-only labels', () => {
  test.each(['en', 'hi', 'mr'])('%s has Quote on Request, Enquire Now and No upfront payment', lang => {
    const services = require(`../src/i18n/locales/${lang}/common.json`).services;
    for (const key of ['quoteOnRequest', 'enquireNow', 'noUpfrontPayment']) expect(services[key]).toEqual(expect.any(String));
  });

  test('English copy', () => {
    const services = require('../src/i18n/locales/en/common.json').services;
    expect(services.quoteOnRequest).toBe('Quote on Request');
    expect(services.enquireNow).toBe('Enquire Now');
    expect(services.noUpfrontPayment).toBe('No upfront payment');
  });
});

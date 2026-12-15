import { shouldShowBottomTabs } from '../src/navigation/shoppingChrome';
import { bookingLoadState, validBookingRoute } from '../src/modules/services/utils/bookingForm';
import { parseCustomerPricing } from '../src/modules/services/utils/customerPricing';
import { serviceCardAction } from '../src/modules/services/utils/legacyHomeItems';
import { resolveServiceDetails, selectServiceVariant } from '../src/modules/services/utils/serviceDetailsContent';
import { getBookingForm } from '../src/modules/services/api/ServiceBookingAPI';
import api from '../src/modules/common/auth/api/axios';

jest.mock('../src/modules/common/auth/api/axios', () => ({ get: jest.fn() }));

const tabs = (route: string) => shouldShowBottomTabs('Services', ['ServicesModule', route]);

test.each([
  'BookingDetails', 'ServiceDescription', 'ServiceCheckoutScreen', 'PackScreen',
  'PackEnquiryForm', 'DocumentUpload', 'BookingSuccess', 'ServiceOrderDetail',
  'ServiceCancellationRequest', 'ServiceCancellationDetails', 'CartScreen',
])('%s owns its action area and popping restores tabs', route => {
  expect(tabs(route)).toBe(false);
  expect(tabs('Home')).toBe(true);
});

test('main navigation stays visible outside transactions', () => {
  expect(tabs('ServiceSearch')).toBe(true);
  expect(tabs('Profile')).toBe(true);
  expect(shouldShowBottomTabs('Product', ['ProductModule', 'Home'])).toBe(true);
});

test('invalid booking routes cannot start a form request', () => {
  expect(validBookingRoute()).toBe(false);
  expect(validBookingRoute({ mode: 'buy_now', serviceId: 1, variantId: 0 })).toBe(false);
  expect(validBookingRoute({ mode: 'bundle', bundleId: 1, selectedItems: [] })).toBe(false);
  expect(validBookingRoute({ mode: 'cart' })).toBe(true);
  expect(validBookingRoute({ mode: 'buy_now', serviceId: 11, variantId: 9 })).toBe(true);
});

test('a disabled or failed query does not spin', () => {
  expect(bookingLoadState(undefined, true, false, 0)).toBe('session');
  expect(bookingLoadState(1, true, false, 0)).toBe('loading');
  expect(bookingLoadState(1, false, true, 0)).toBe('error');
  expect(bookingLoadState(1, false, false, 0)).toBe('empty');
  expect(bookingLoadState(1, false, false, 1)).toBe('ready');
});

test('form request uses the selected variant and rejects mismatched data and HTTP failures', async () => {
  const get = api.get as jest.Mock;
  get.mockResolvedValueOnce({ data: { data: { service_id: 11, variant_id: 8 } } });
  await expect(getBookingForm(11, 9)).rejects.toThrow('Unable to load');
  expect(get).toHaveBeenCalledWith('/v1/service-booking/form', { params: { service_id: 11, variant_id: 9 } });
  get.mockRejectedValueOnce({ response: { status: 401 } });
  await expect(getBookingForm(11, 9)).rejects.toMatchObject({ status: 401 });
});

test.each([true, false])('customer pricing overrides stale flags for enquiry=%s', enquiry => {
  const pricing = parseCustomerPricing({ enquiry_only: enquiry, payable: '3000', purchasable: !enquiry });
  expect(pricing).toBeTruthy();
  const data = { service: { show_enquiry: Number(!enquiry) }, faqData: [] };
  const detail = resolveServiceDetails(data as Parameters<typeof resolveServiceDetails>[0],
    { pricing } as Parameters<typeof resolveServiceDetails>[1]);
  expect(detail.isEnquiryOnly).toBe(enquiry);
  expect(serviceCardAction({ pricing, cta_label: enquiry ? 'Book Now' : 'Enquire Now' }))
    .toBe(enquiry ? 'Enquire Now' : 'Book Now');
});

test('refresh preserves the selected variant while it exists', () => {
  expect(selectServiceVariant([{ id: 2 }, { id: 1 }], 1, 2)?.id).toBe(1);
  expect(selectServiceVariant([{ id: 2 }], 1, 2)?.id).toBe(2);
});

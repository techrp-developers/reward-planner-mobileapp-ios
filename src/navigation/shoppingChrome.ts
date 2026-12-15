const FULL_SCREEN_SUPPORT_ROUTES = new Set(['HelpForm', 'MyTickets']);

const FULL_SCREEN_SHOPPING_ROUTES = new Set([
  'ProductDescription', 'ProductDetails', 'Cart', 'WithAddress',
  'OrderStepUI', 'Checkout', 'AddressSelect', 'AddAddressMap', 'AddressDetails',
  'OrderConfirm', 'OrderConfirmedScreen', 'OrderReceipt',
]);

// Mutual Fund calculators, FAQs and articles are nested under the MF hub
// (MutualFundCalculators), which keeps the global bar.
export const MUTUAL_FUND_DETAIL_ROUTES = [
  'SIPCalculator', 'GoalSIPCalculator', 'SmartGoalCalculator', 'InflationCalculator',
  'CostOfDelayCalculator', 'LumpsumCalculator', 'RetirementCalculator',
  'StepUpSIPCalculator', 'SWPCalculator', 'CommonQuestions', 'CommonQuestionsScreen',
  'FAQListing', 'ArticleDetails', 'MFInvestorsDetail', 'MFSectionArticles',
];

// Cart, checkout and multi-step insurance flows own their bottom actions.
const FULL_SCREEN_SERVICES_ROUTES = new Set([
  'ServiceSearch', 'CartScreen', 'ServiceCheckoutScreen', 'ServiceDescription', 'BookingDetails',
  'BookingSuccess', 'PackScreen', 'PackEnquiryForm', 'SubmittedSuccessful',
  'ServiceOrderDetail', 'ServiceCancellationRequest', 'ServiceCancellationDetails',
  'ServiceFeedback', 'DocumentUpload', 'OrderConfirmedScreen',
  'AddressSelect', 'AddressDetails', 'AddAddressMap',
  'Health', 'SuperTopUp', 'PersonalAccident',
  'ExternalCategories', 'ExternalComingSoon', 'ExternalEnquiry',
  'ExternalConfirmation', 'MyEnquiries', 'ExternalEnquiryDetail',
  ...MUTUAL_FUND_DETAIL_ROUTES,
]);

export function shouldShowBottomTabs(activeMode: string, routeChain: string[]): boolean {
  if (routeChain.some(name => FULL_SCREEN_SUPPORT_ROUTES.has(name))) return false;
  if (activeMode === 'DineOut') return false;
  // Decided by the route itself too: a stale mode (e.g. still "Product" while a
  // Services screen is focused) must not leave the bar over Book Now / Enquire Now.
  if (activeMode === 'Services' || routeChain.includes('ServicesModule'))
    return !routeChain.some(name => FULL_SCREEN_SERVICES_ROUTES.has(name));
  if (activeMode !== 'Product') return true;
  return !routeChain.some(name => FULL_SCREEN_SHOPPING_ROUTES.has(name));
}

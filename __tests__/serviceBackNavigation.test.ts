import {
  ORDER_PAYMENT_FLOW_ROUTES,
  navigateBackSafely,
  previousRouteName,
} from '../src/modules/common/order/returnToModuleHome';

const stack = (names: string[], canGoBack = names.length > 1) => {
  const navigation = {
    getState: () => ({ index: names.length - 1, routes: names.map(name => ({ name })) }),
    canGoBack: jest.fn(() => canGoBack),
    goBack: jest.fn(),
    navigate: jest.fn(),
  };
  return navigation;
};

describe('previousRouteName', () => {
  test('is the screen under the focused one', () => {
    expect(previousRouteName({ index: 2, routes: [{ name: 'Home' }, { name: 'A' }, { name: 'B' }] })).toBe('A');
  });

  test('is undefined at the root of a stack', () => {
    expect(previousRouteName({ index: 0, routes: [{ name: 'Home' }] })).toBeUndefined();
    expect(previousRouteName(undefined)).toBeUndefined();
  });
});

describe('navigateBackSafely', () => {
  test('goes back to an allowed previous screen', () => {
    const nav = stack(['Home', 'ServiceDescription', 'Cart']);
    navigateBackSafely(nav);
    expect(nav.goBack).toHaveBeenCalledTimes(1);
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  test('never returns to a paid checkout: pops to the fallback instead', () => {
    const nav = stack(['Home', 'MyOrder', 'ServiceCheckoutScreen', 'ServiceOrderDetail']);
    navigateBackSafely(nav, {
      fallbackRouteNames: ['MyOrder', 'Home'],
      blockedPreviousRouteNames: ORDER_PAYMENT_FLOW_ROUTES,
    });
    expect(nav.goBack).not.toHaveBeenCalled();
    expect(nav.navigate).toHaveBeenCalledWith('MyOrder');
  });

  test('skips fallbacks that are not in the stack', () => {
    const nav = stack(['Home', 'DocumentUpload', 'SubmittedSuccessful']);
    navigateBackSafely(nav, {
      fallbackRouteNames: ['ServiceDescription', 'PackScreen', 'Home'],
      blockedPreviousRouteNames: ['DocumentUpload'],
    });
    expect(nav.navigate).toHaveBeenCalledWith('Home');
  });

  test('leaves to the parent navigator when the screen opened its own stack', () => {
    const nav = stack(['ServiceDescription'], true);
    navigateBackSafely(nav);
    expect(nav.goBack).toHaveBeenCalledTimes(1);
  });

  test('falls back to module Home when there is nowhere to go back to', () => {
    const nav = stack(['ServiceOrderDetail'], false);
    navigateBackSafely(nav, { fallbackRouteNames: ['MyOrder'] });
    expect(nav.goBack).not.toHaveBeenCalled();
    expect(nav.navigate).toHaveBeenCalledWith('Home');
  });
});

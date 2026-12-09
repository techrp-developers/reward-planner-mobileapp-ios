export const ORDER_PAYMENT_FLOW_ROUTES = ['ServiceCheckout', 'Cart', 'ReviewAndPay', 'ServiceCheckoutScreen'];

export function navigateBackSafely(navigation: any, options?: { fallbackRouteNames?: string[]; blockedPreviousRouteNames?: string[] }) {
  const blocked = new Set(options?.blockedPreviousRouteNames ?? []);
  let state = navigation?.getState?.();
  const routeNames = state?.routes?.map((route: any) => route.name) ?? [];
  const previous = routeNames.length > 1 ? routeNames[routeNames.length - 2]?.name : undefined;
  if (previous && !blocked.has(previous)) {
    navigation.goBack();
    return true;
  }
  const fallback = options?.fallbackRouteNames?.find((name) => routeNames.includes(name));
  if (fallback) {
    navigation.navigate(fallback);
    return true;
  }
  navigation.navigate('Home');
  return true;
}

export function returnToModuleHome(navigation: any) {
  navigation?.navigate?.('Home');
}

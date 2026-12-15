export const ORDER_PAYMENT_FLOW_ROUTES = ['ServiceCheckout', 'Cart', 'ReviewAndPay', 'ServiceCheckoutScreen'];

type RouteLike = { name: string };
type BackOptions = { fallbackRouteNames?: string[]; blockedPreviousRouteNames?: string[] };

/** Name of the screen under the focused one in this stack, if any. */
export function previousRouteName(state?: { index?: number; routes?: RouteLike[] }): string | undefined {
  const routes = state?.routes ?? [];
  const index = typeof state?.index === 'number' ? state.index : routes.length - 1;
  return index > 0 ? routes[index - 1]?.name : undefined;
}

/**
 * Back that never lands on a blocked screen (e.g. a paid checkout):
 * 1. the previous screen, when it is allowed;
 * 2. the nearest allowed fallback already in this stack (popping to it);
 * 3. the parent navigator, when this screen opened its stack (e.g. from global search);
 * 4. the module Home.
 */
export function navigateBackSafely(navigation: any, options?: BackOptions) {
  const blocked = new Set(options?.blockedPreviousRouteNames ?? []);
  const state = navigation?.getState?.();
  const routes: RouteLike[] = state?.routes ?? [];
  const current = routes[typeof state?.index === 'number' ? state.index : routes.length - 1]?.name;
  const previous = previousRouteName(state);
  if (previous && !blocked.has(previous)) {
    navigation.goBack();
    return true;
  }
  const fallback = options?.fallbackRouteNames?.find(
    name => name !== current && !blocked.has(name) && routes.some(route => route.name === name),
  );
  if (fallback) {
    navigation.navigate(fallback);
    return true;
  }
  if (!previous && navigation?.canGoBack?.()) {
    navigation.goBack();
    return true;
  }
  navigation.navigate('Home');
  return true;
}

export function returnToModuleHome(navigation: any) {
  navigation?.navigate?.('Home');
}

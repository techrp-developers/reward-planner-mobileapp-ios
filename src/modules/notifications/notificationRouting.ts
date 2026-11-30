import { Alert, Linking } from 'react-native';
import i18n from '../../i18n';
import { CommonActions } from '@react-navigation/native';
import { navigationRef } from '../../navigation/navigationRef';
import {
  markNotificationAsRead,
  recordNotificationOpened,
  type NotificationAppState,
} from '../dashboard/notification/NotificationAPI';
import { notificationEvents } from './notificationEvents';

type Data = Record<string, string | undefined>;
export type Route = { path: string[]; params: Record<string, unknown> };

const INBOX: Route = { path: ['App', 'Notification'], params: {} };

export const isInboxRoute = (route: Route): boolean => route.path.join('/') === 'App/Notification';

// Backend registry paths (mobile-push-deep-linking.md §3) that exist in this
// app's navigator. A route outside this list is never navigated to.
const ALLOWED_ROUTES = new Set([
  'App/Dashboard',
  'App/Notification',
  'App/MyTickets',
  'App/ProductDetails',
  'App/Cart',
  'App/Orders',
  // Order details: server notificationDestinations.js order_details { order_id }.
  'App/OrderConfirmedScreen',
  'App/Profile',
  'App/Quiz',
  'App/TodoList',
  'App/WalletHistory',
  'App/RewardStack/Dashboard',
  'App/Chat/ChatInbox',
  'App/Home/ProductModule/Home',
  'App/Home/ProductModule/Category',
  // Collections, offer campaigns and promotional banners (productIds | campaignId | contentId).
  'App/Home/ProductModule/CampaignProducts',
  'App/Home/ServicesModule/Home',
  'App/Home/ServicesModule/ServiceDescription',
  'App/Home/ServicesModule/ServiceOrderDetail',
  'App/Home/PaymentsModule/Home',
  'App/Home/DineOutModule/BookingHomeScreen',
  'App/Home/DineOutModule/BusOrdersScreen',
  'App/Home/DineOutModule/BusOrderDetailScreen',
]);

// The backend names the chat navigator "Chat"; this app mounts it as "ChatStack".
const SEGMENT_ALIASES: Record<string, string> = { Chat: 'ChatStack' };

export function parseNotificationRoute(raw: unknown): Route | null {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!value || !Array.isArray(value.path)) return null;
    if (!value.path.every((part: unknown) => typeof part === 'string')) return null;
    if (!ALLOWED_ROUTES.has(value.path.join('/'))) return null;

    // Destination screens only take ids and titles; drop anything nested.
    const params: Record<string, unknown> = {};
    if (value.params && typeof value.params === 'object') {
      for (const [key, param] of Object.entries(value.params)) {
        if (['string', 'number', 'boolean'].includes(typeof param)) params[key] = param;
      }
    }
    return { path: value.path, params };
  } catch {
    return null;
  }
}

const PRODUCT = ['App', 'Home', 'ProductModule'];
const SERVICES = ['App', 'Home', 'ServicesModule'];
const BUS = ['App', 'Home', 'DineOutModule'];
const isId = (id: string | undefined): id is string => /^\d+$/.test(id ?? '');
const isRef = (id: string | undefined): id is string => /^[A-Za-z0-9_-]{1,64}$/.test(id ?? '');

// destination_type (server notificationDestinations.js keys, plus the generic
// names other senders use) -> route. Used when a push or inbox row names a
// destination but carries no target_route. Returns null for an unknown type
// or a missing/invalid id.
const DESTINATION_ROUTES: Record<string, (id: string | undefined, title: string) => Route | null> = {
  product: (id) => (isId(id) ? { path: ['App', 'ProductDetails'], params: { productId: Number(id) } } : null),
  product_category: (id, title) => (isId(id) ? { path: [...PRODUCT, 'Category'], params: { categoryId: Number(id), title } } : null),
  product_collection: (ids, title) => (ids && ids.split(',').every(isId) ? { path: [...PRODUCT, 'CampaignProducts'], params: { productIds: ids, title } } : null),
  promotion: (id, title) => (isId(id) ? { path: [...PRODUCT, 'CampaignProducts'], params: { campaignId: Number(id), title } } : null),
  promotional_banner: (id, title) => (isId(id) ? { path: [...PRODUCT, 'CampaignProducts'], params: { contentId: Number(id), title } } : null),
  service: (id) => (isId(id) ? { path: [...SERVICES, 'ServiceDescription'], params: { serviceId: Number(id) } } : null),
  service_order: (id) => (isRef(id) ? { path: [...SERVICES, 'ServiceOrderDetail'], params: { parent_order_id: id } } : null),
  bus_booking: (id) => (isRef(id) ? { path: [...BUS, 'BusOrderDetailScreen'], params: { orderRef: id } } : null),
  order_details: (id) => (isId(id)
    ? { path: ['App', 'OrderConfirmedScreen'], params: { order_id: Number(id) } }
    : { path: ['App', 'Orders'], params: {} }),
  wallet: () => ({ path: ['App', 'WalletHistory'], params: {} }),
  notifications: () => INBOX,
  // This message itself: openFromNotification adds { notificationId } from
  // data.notification_id, and the inbox opens its detail view.
  notification_details: () => INBOX,
  home: () => ({ path: ['App', 'Dashboard'], params: {} }),
  support: () => ({ path: ['App', 'MyTickets'], params: {} }),
  cart: () => ({ path: ['App', 'Cart'], params: {} }),
  ecommerce_home: () => ({ path: [...PRODUCT, 'Home'], params: {} }),
  service_home: () => ({ path: [...SERVICES, 'Home'], params: {} }),
  bus_search: () => ({ path: [...BUS, 'BookingHomeScreen'], params: {} }),
  bus_my_bookings: () => ({ path: [...BUS, 'BusOrdersScreen'], params: {} }),
  bbps_home: () => ({ path: ['App', 'Home', 'PaymentsModule', 'Home'], params: {} }),
  fitness_dashboard: () => ({ path: ['App', 'RewardStack', 'Dashboard'], params: {} }),
  games_home: () => ({ path: ['App', 'Quiz'], params: {} }),
  quiz: () => ({ path: ['App', 'Quiz'], params: {} }),
  todo_list: () => ({ path: ['App', 'TodoList'], params: {} }),
  chat_home: () => ({ path: ['App', 'Chat', 'ChatInbox'], params: {} }),
};
const DESTINATION_ALIASES: Record<string, string> = {
  category: 'product_category',
  collection: 'product_collection',
  rewards: 'wallet',
  order: 'order_details',
  booking: 'bus_booking',
  general: 'notifications',
};

export function routeForDestination(
  type: string | undefined,
  id: string | undefined,
  title = '',
): Route | null {
  const key = type ? DESTINATION_ALIASES[type.toLowerCase()] ?? type.toLowerCase() : '';
  const route = DESTINATION_ROUTES[key]?.(id?.trim() || undefined, title);
  // Same allow-list and param filtering as a server-built target_route.
  return route ? parseNotificationRoute(route) : null;
}

// Development-only. Logs payload keys and destinations, never tokens, titles,
// messages or other personal data.
export function pushLog(event: string, details?: Record<string, unknown>): void {
  if (__DEV__) console.log(`[PushNav] ${event}`, details ?? '');
}

// The only sites a notification may open outside the app.
const APPROVED_EXTERNAL_HOSTS = new Set(['rewardplanners.com', 'www.rewardplanners.com']);

export function parseExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^https:\/\/([^/?#:@\\]+)(?:[/?#]|$)/i);
  return match && APPROVED_EXTERNAL_HOSTS.has(match[1].toLowerCase()) ? raw.trim() : null;
}

function toNestedAction({ path, params }: Route) {
  const names = path.map((segment) => SEGMENT_ALIASES[segment] ?? segment);
  let nested: Record<string, unknown> | undefined = params;
  for (let index = names.length - 1; index >= 1; index -= 1) {
    nested = { screen: names[index], params: nested };
  }
  return CommonActions.navigate({ name: names[0], params: nested });
}

// "App" exists only once the user is logged in, past terms and language.
function isAppMounted(): boolean {
  return navigationRef.isReady() &&
    Boolean(navigationRef.getRootState()?.routeNames?.includes('App'));
}

// RNFirebase and Notifee can both report one tap, depending on which native
// delegate wraps the other; those arrive together. A deliberate second tap a
// few seconds later opens the screen again.
const DEDUPE_MS = 3_000;
const recentTaps = new Map<string, number>();

function isDuplicateTap(key: string | undefined): boolean {
  if (!key) return false;
  const now = Date.now();
  recentTaps.forEach((at, tapKey) => {
    if (now - at > DEDUPE_MS) recentTaps.delete(tapKey);
  });
  if (recentTaps.has(key)) return true;
  recentTaps.set(key, now);
  return false;
}

type PendingTap = { data: Data; appState: NotificationAppState; messageId?: string };
let pendingTap: PendingTap | null = null;

function toStringData(raw: Record<string, unknown> | undefined): Data {
  const data: Data = {};
  Object.entries(raw ?? {}).forEach(([key, value]) => {
    if (typeof value === 'string') data[key] = value;
    else if (typeof value === 'number') data[key] = String(value);
    else if (value && typeof value === 'object') data[key] = JSON.stringify(value);
  });
  return data;
}

export function reportNotificationOpened(
  notificationId: string | number | undefined,
  appState: NotificationAppState,
  outcome: 'opened_target' | 'fallback',
  destinationType?: string,
): void {
  if (!/^\d+$/.test(String(notificationId ?? ''))) return;
  recordNotificationOpened(Number(notificationId), {
    app_state: appState,
    outcome,
    ...(destinationType ? { destination_type: destinationType } : {}),
  }).catch(() => {});
}

// Every push tap comes through here. Taps made before login, terms or
// navigation are ready are held and replayed by flushPendingNotification.
export function openFromNotification(
  raw: Record<string, unknown> | undefined,
  appState: NotificationAppState,
  messageId?: string,
): void {
  const data = toStringData(raw);
  const mounted = isAppMounted();
  pushLog('tap', {
    appState,
    keys: Object.keys(data),
    notificationId: data.notification_id,
    destinationType: data.destination_type,
    targetId: data.target_id ?? data.destination_id,
    navigationReady: navigationRef.isReady(),
    rootRoutes: navigationRef.isReady() ? navigationRef.getRootState()?.routeNames : undefined,
  });
  if (!mounted) {
    pendingTap = { data, appState, messageId };
    pushLog('held until the app navigator mounts');
    return;
  }
  if (isDuplicateTap(data.notification_id || messageId)) {
    pushLog('ignored duplicate tap', { notificationId: data.notification_id });
    return;
  }

  const externalUrl = data.destination_type === 'external' ? parseExternalUrl(data.action_url) : null;
  const target = resolveTarget(data);
  const route = target ?? parseNotificationRoute(data.fallback_route) ?? INBOX;
  // A destination was chosen but this app cannot open it (removed, unknown or
  // not allowed): land somewhere safe and say so, once.
  const unavailable = !target && !externalUrl &&
    Boolean(data.target_route || (data.destination_type && data.destination_type !== 'notifications'));
  // Landing on the inbox (an announcement, or a safe fallback) opens that
  // notification's full message instead of leaving the user on the list.
  const landing = isInboxRoute(route) && isId(data.notification_id)
    ? { ...route, params: { ...route.params, notificationId: Number(data.notification_id) } }
    : route;
  const navigated = externalUrl
    ? Linking.openURL(externalUrl).then(() => true, () => navigateTo(landing).then(() => false))
    : navigateTo(landing);
  if (unavailable) {
    Alert.alert(
      i18n.t('dashboard:notifications.unavailableTitle'),
      i18n.t('dashboard:notifications.unavailableBody'),
    );
  }

  // Analytics and read state never delay navigation. opened_target is only
  // reported once the chosen screen is actually showing. The backend answers
  // 404 for a notification the signed-in employee does not own.
  navigated.then((opened) => reportNotificationOpened(
    data.notification_id,
    appState,
    (target || externalUrl) && opened ? 'opened_target' : 'fallback',
    data.destination_type,
  ));
  if (/^\d+$/.test(data.notification_id ?? '')) {
    markNotificationAsRead(Number(data.notification_id))
      .then(() => notificationEvents.emitBadgeRefresh())
      .catch(() => {});
  }
}

// The server-built route wins; a bare destination_type + id is resolved here.
function resolveTarget(data: Data): Route | null {
  return parseNotificationRoute(data.target_route) ??
    routeForDestination(data.destination_type, data.target_id ?? data.destination_id);
}

const NAVIGATION_CONFIRM_MS = 1500;

// Resolves true once the destination screen is the focused route. A nested
// screen that does not exist is ignored silently by React Navigation (it
// arrives through params.screen on a later render), so success is read from
// the resulting state, not from the dispatch.
export function navigateTo(route: Route): Promise<boolean> {
  const names = route.path.map((segment) => SEGMENT_ALIASES[segment] ?? segment);
  const screen = names[names.length - 1];
  return new Promise((resolve) => {
    let settled = false;
    const finish = (opened: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      pushLog(opened ? 'navigated' : 'navigation failed', { route: route.path.join('/'), params: route.params });
      resolve(opened);
    };
    const reached = () => navigationRef.getCurrentRoute()?.name === screen;
    const unsubscribe = navigationRef.addListener('state', () => {
      if (reached()) finish(true);
    });
    const timer = setTimeout(() => finish(reached()), NAVIGATION_CONFIRM_MS);
    try {
      navigationRef.dispatch(toNestedAction(route));
    } catch {
      finish(false);
    }
  });
}

// For inbox rows and splash actions: true when the destination was valid and
// navigation started (navigateTo reports whether it arrived).
export function openNotificationRoute(raw: unknown): boolean {
  const route = parseNotificationRoute(raw);
  if (!route || !isAppMounted()) return false;
  navigateTo(route).catch(() => {});
  return true;
}

// Inbox rows keep the push's destination in metadata; this resolves the same
// screen the system notification tap would open. A server-normalized
// destination route wins; older servers only send metadata.
export function resolveNotificationDestination(
  metadata: Record<string, unknown> | null | undefined,
  normalized?: { route?: unknown } | null,
): Route | null {
  return (normalized?.route ? parseNotificationRoute(normalized.route) : null) ??
    resolveTarget(toStringData(metadata ?? undefined));
}

// Called from NavigationContainer onReady/onStateChange.
export function flushPendingNotification(): void {
  if (!pendingTap || !isAppMounted()) return;
  const next = pendingTap;
  pendingTap = null;
  openFromNotification(next.data, next.appState, next.messageId);
}

// A held tap must not survive into the next account's session.
export function clearPendingNotification(): void {
  pendingTap = null;
  recentTaps.clear();
}

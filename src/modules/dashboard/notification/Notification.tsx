import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MaterialCommunityIcons from "react-native-vector-icons/MaterialCommunityIcons";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import LinearGradient from "react-native-linear-gradient";
import { useAppTheme } from "../../../theme/ThemeContext";

import OrderHeading from "../../ecommerce/constants/heading/OrderHeading";
import {
  deleteNotification,
  getNotificationBadge,
  getMyNotifications,
  getNotificationById,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NOTIFICATION_PAGE_SIZE,
  type NotificationItem,
} from "./NotificationAPI";
import { notificationEvents } from "../../notifications/notificationEvents";
import {
  isInboxRoute,
  navigateTo,
  reportNotificationOpened,
  resolveNotificationDestination,
} from "../../notifications/notificationRouting";
import { useTranslation } from "react-i18next";
import i18n from "../../../i18n";
import { formatRelativeTime } from "../../../i18n/format";

type Nav = NativeStackNavigationProp<any>;

const ICON_MAP: Record<string, string> = {
  "shopping-bag": "shopping-outline",
  "map-pin": "map-marker-outline",
  support: "lifebuoy",
  wallet: "wallet-outline",
  target: "target",
  "x-circle": "close-circle-outline",
  clock: "clock-outline",
  briefcase: "briefcase-outline",
  "file-check": "file-check-outline",
};

function getIconName(icon?: string | null, module?: string) {
  if (icon && ICON_MAP[icon]) return ICON_MAP[icon];
  if (module === "ecommerce") return "shopping-outline";
  if (module === "service") return "briefcase-outline";
  if (module === "wallet") return "wallet-outline";
  if (module === "fitness") return "target";
  if (module === "bbps") return "receipt-text-outline";
  return "bell-outline";
}

function getModuleMeta(module?: string, highPriority = false) {
  if (highPriority) {
    return {
      label: i18n.t("dashboard:notifications.modules.urgent"),
      color: "#DC2626",
      bg: "#FEF2F2",
      border: "#FECACA",
    };
  }

  switch (module) {
    case "ecommerce":
      return { label: i18n.t("dashboard:notifications.modules.order"), color: "#7C3AED", bg: "#F4F0FF", border: "#DDD6FE" };
    case "service":
      return { label: i18n.t("dashboard:notifications.modules.service"), color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" };
    case "wallet":
      return { label: i18n.t("dashboard:notifications.modules.wallet"), color: "#0F766E", bg: "#ECFDF5", border: "#99F6E4" };
    case "fitness":
      return { label: i18n.t("dashboard:notifications.modules.fitness"), color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0" };
    case "bbps":
      return { label: i18n.t("dashboard:notifications.modules.payment"), color: "#D97706", bg: "#FFFBEB", border: "#FDE68A" };
    default:
      return { label: i18n.t("dashboard:notifications.modules.update"), color: "#6D5AE6", bg: "#F4F0FF", border: "#E9D5FF" };
  }
}

function formatNotificationTime(value: string) {
  return formatRelativeTime(value);
}

function isUnread(item: NotificationItem) {
  return item.is_read === false || Number(item.is_read) === 0;
}

function Notification() {
  const navigation = useNavigation<Nav>();
  // Set by a push tap that lands here (announcements, safe fallbacks).
  const requestedId = (useRoute().params as { notificationId?: number } | undefined)?.notificationId;
  const { isDark, theme } = useAppTheme();
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [failedImages, setFailedImages] = useState<Set<number>>(new Set());
  const [badgeCount, setBadgeCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  // The notification shown in full, and whether its chosen destination is gone.
  const [detail, setDetail] = useState<{ item: NotificationItem; unavailable: boolean } | null>(null);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const loadInFlightRef = useRef(false);
  const reloadQueuedRef = useRef(false);
  const themed = useMemo(
    () =>
      StyleSheet.create({
        screen: { backgroundColor: isDark ? "#09090B" : "#F5F3FA" },
        card: {
          backgroundColor: isDark ? "#18181B" : "#FFFFFF",
          borderColor: isDark ? "rgba(255,255,255,0.24)" : "#ECE8F4",
        },
        unreadCard: {
          backgroundColor: isDark ? "#1E1B2E" : "#FFFEFF",
          borderColor: isDark ? "#FFFFFF" : "#CFC5FF",
        },
        text: { color: theme.text },
        mutedText: { color: theme.secondaryText },
        softButton: { backgroundColor: isDark ? "#27233A" : "#F2EDFF" },
        disabledButton: { backgroundColor: isDark ? "#202024" : "#ECE8F4" },
        emptyIcon: { backgroundColor: isDark ? "#27233A" : "#F1ECFF" },
        imagePlaceholder: { backgroundColor: isDark ? "#27272A" : "#E4E4E7" },
        actionText: { color: isDark ? "#FFFFFF" : "#6D5AE6" },
        disabledText: { color: isDark ? "#71717A" : "#A19AAD" },
      }),
    [isDark, theme.secondaryText, theme.text],
  );

  const loadNotifications = useCallback(async (refresh = false) => {
    // Focus and a foreground push can land together. One request serves both,
    // and a push mid-request refetches once so its new row is not missed.
    if (loadInFlightRef.current) {
      if (refresh) reloadQueuedRef.current = true;
      return;
    }
    loadInFlightRef.current = true;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const [notificationsRes, badgeRes] = await Promise.all([
        getMyNotifications(),
        getNotificationBadge(),
      ]);
      const fetched = notificationsRes.success ? notificationsRes.data : [];

      setNotifications(fetched);
      hasMoreRef.current = fetched.length >= NOTIFICATION_PAGE_SIZE;
      setBadgeCount(
        badgeRes.success ? badgeRes.count : fetched.filter(isUnread).length
      );
    } catch (err: any) {
      reloadQueuedRef.current = false;
      setError(err?.message || i18n.t("dashboard:notifications.loadFailed"));
      setNotifications([]);
      setBadgeCount(0);
    } finally {
      setLoading(false);
      setRefreshing(false);
      loadInFlightRef.current = false;
      if (reloadQueuedRef.current) {
        reloadQueuedRef.current = false;
        loadNotifications(true);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [loadNotifications])
  );

  useEffect(
    () => notificationEvents.onNotificationReceived(() => loadNotifications(true)),
    [loadNotifications],
  );

  // An older notification may not be on the loaded pages: fetch it by id.
  useEffect(() => {
    if (!requestedId || loading) return;
    let active = true;
    const loaded = notifications.find(row => row.notification_id === requestedId);
    (loaded ? Promise.resolve(loaded) : getNotificationById(requestedId))
      .then(item => {
        if (active && item) setDetail({ item, unavailable: item.destination?.source === "unavailable" });
      })
      .catch(() => {})
      .finally(() => {
        if (active) navigation.setParams({ notificationId: undefined });
      });
    return () => {
      active = false;
    };
  }, [loading, navigation, notifications, requestedId]);

  const loadMore = async () => {
    const lastId = notifications[notifications.length - 1]?.notification_id;
    if (!lastId || !hasMoreRef.current || loadingMoreRef.current) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const res = await getMyNotifications(lastId);
      const page = res.success ? res.data : [];
      hasMoreRef.current = page.length >= NOTIFICATION_PAGE_SIZE;
      setNotifications(prev => {
        const seen = new Set(prev.map(item => item.notification_id));
        return [...prev, ...page.filter(item => !seen.has(item.notification_id))];
      });
    } catch {
      // The next scroll to the end tries this page again.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  const handleImageError = useCallback((notificationId: number) => {
    setFailedImages(prev => new Set(prev).add(notificationId));
  }, []);

  const handleNotificationPress = (item: NotificationItem) => {
    const actionUrl = String(item.action_url || "").trim();
    const referenceId = String(item.reference_id || "").trim();

    if (isUnread(item)) {
      setNotifications(prev =>
        prev.map(notification =>
          notification.notification_id === item.notification_id
            ? { ...notification, is_read: 1 }
            : notification
        )
      );
      setBadgeCount(prev => Math.max(0, prev - 1));
      markNotificationAsRead(item.notification_id)
        .then(() => notificationEvents.emitBadgeRefresh())
        .catch(() => loadNotifications(true));
    }

    // The outcome is reported only once the tap has actually been resolved:
    // opened_target means the chosen screen (or this message) is showing.
    const report = (outcome: "opened_target" | "fallback") => reportNotificationOpened(
      item.notification_id,
      "inbox",
      outcome,
      item.metadata?.destination_type,
    );
    const destination = resolveNotificationDestination(item.metadata, item.destination);
    if (destination && !isInboxRoute(destination)) {
      navigateTo(destination).then(opened => {
        // A screen that could not open says so instead of doing nothing.
        if (!opened) setDetail({ item, unavailable: true });
        report(opened ? "opened_target" : "fallback");
      });
      return;
    }
    if (!destination && openLegacyAction(item, actionUrl, referenceId)) {
      report("opened_target");
      return;
    }
    // Announcements (and rows with nothing to open) show their full message;
    // a destination that no longer resolves is flagged.
    const chosen = item.metadata?.destination_type;
    const unavailable = item.destination
      ? item.destination.source === "unavailable"
      : !destination && Boolean(chosen) && chosen !== "notifications";
    setDetail({ item, unavailable });
    report(destination ? "opened_target" : "fallback");
  };

  // Rows created before notifications carried a destination.
  const openLegacyAction = (item: NotificationItem, actionUrl: string, referenceId: string): boolean => {
    if (actionUrl === "/wallet") {
      navigation.navigate("WalletHistory");
      return true;
    }

    const ecommerceOrderMatch = actionUrl.match(/\/orders\/order-details\/(\d+)/);
    if (ecommerceOrderMatch?.[1]) {
      navigation.navigate("OrderConfirmedScreen", {
        order_id: Number(ecommerceOrderMatch[1]),
      });
      return true;
    }

    const serviceOrderMatch = actionUrl.match(/\/service-orders\/([^/]+)/);
    const serviceDocsMatch = actionUrl.match(
      /\/service-order-documents\/parent-documents\/([^/]+)/
    );
    const parentOrderId = serviceOrderMatch?.[1] || serviceDocsMatch?.[1];

    if (parentOrderId || item.reference_type === "service_order") {
      navigation.navigate("ServiceStack", {
        screen: "ServiceOrderDetail",
        params: { parent_order_id: parentOrderId || referenceId },
      });
      return true;
    }

    if (actionUrl === "/fitness" || actionUrl.startsWith("/fitness/")) {
      navigation.navigate("RewardStack");
      return true;
    }
    return false;
  };

  const handleMarkAllRead = async () => {
    if (badgeCount <= 0) return;

    const previousNotifications = notifications;
    const previousBadgeCount = badgeCount;

    setNotifications(prev =>
      prev.map(notification => ({ ...notification, is_read: 1 }))
    );
    setBadgeCount(0);

    try {
      await markAllNotificationsAsRead();
      notificationEvents.emitBadgeRefresh();
    } catch {
      setNotifications(previousNotifications);
      setBadgeCount(previousBadgeCount);
    }
  };

  const handleDeleteNotification = (item: NotificationItem) => {
    Alert.alert(
      t("dashboard:notifications.deleteTitle"),
      t("dashboard:notifications.deleteBody"),
      [
        { text: t("common:actions.cancel"), style: "cancel" },
        {
          text: t("common:actions.delete"),
          style: "destructive",
          onPress: async () => {
            const previousNotifications = notifications;
            const previousBadgeCount = badgeCount;

            setNotifications(prev =>
              prev.filter(
                notification =>
                  notification.notification_id !== item.notification_id
              )
            );
            if (isUnread(item)) setBadgeCount(prev => Math.max(0, prev - 1));

            try {
              await deleteNotification(item.notification_id);
              notificationEvents.emitBadgeRefresh();
            } catch {
              setNotifications(previousNotifications);
              setBadgeCount(previousBadgeCount);
            }
          },
        },
      ]
    );
  };

  const renderNotification = ({ item }: { item: NotificationItem }) => {
    const unread = isUnread(item);
    const highPriority = item.priority === "high";
    const meta = getModuleMeta(item.module, highPriority);
    const metaBackground = isDark ? `${meta.color}20` : meta.bg;
    const metaBorder = isDark ? `${meta.color}55` : meta.border;

    const imageUri = failedImages.has(item.notification_id)
      ? null
      : notificationImageUri(item.metadata?.image_url);
    const imageFirst = Boolean(imageUri) && item.metadata?.category !== "transactional";
    const time = formatNotificationTime(item.created_at);

    // Design C: campaigns, offers and launches lead with their image. The
    // placeholder holds the 2:1 space so the list does not jump while loading.
    if (imageFirst) {
      return (
        <TouchableOpacity
          testID="notification-feature-card"
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.message}. ${time}`}
          style={[styles.featureCard, themed.card, unread && themed.unreadCard]}
          onPress={() => handleNotificationPress(item)}
          onLongPress={() => handleDeleteNotification(item)}
        >
          <View style={[styles.featureImageWrap, themed.imagePlaceholder]}>
            <Image
              testID="notification-image"
              source={{ uri: imageUri! }}
              style={styles.featureImage}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              onError={() => handleImageError(item.notification_id)}
            />
          </View>
          <View style={styles.featureBody}>
            <View style={styles.featureTitleRow}>
              <Text style={[styles.featureTitle, themed.text]} numberOfLines={2}>
                {item.title}
              </Text>
              {unread ? <View testID="notification-unread" style={styles.featureUnreadDot} /> : null}
            </View>
            <Text style={[styles.message, themed.mutedText]} numberOfLines={2}>
              {item.message}
            </Text>
            <Text style={[styles.featureTime, themed.mutedText]}>{time}</Text>
          </View>
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        style={[
          styles.card,
          themed.card,
          unread && styles.cardUnread,
          unread && themed.unreadCard,
        ]}
        onPress={() => handleNotificationPress(item)}
        onLongPress={() => handleDeleteNotification(item)}
      >
        {imageUri ? (
          <Image
            testID="notification-thumbnail"
            source={{ uri: imageUri }}
            style={[styles.thumbnail, themed.imagePlaceholder]}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
            onError={() => handleImageError(item.notification_id)}
          />
        ) : (
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: metaBackground, borderColor: metaBorder },
            ]}
          >
            <MaterialCommunityIcons
              name={getIconName(item.icon, item.module)}
              size={21}
              color={meta.color}
            />
          </View>
        )}

        <View style={styles.contentWrap}>
          <View style={styles.metaRow}>
            <View style={[styles.modulePill, { backgroundColor: metaBackground }]}>
              <Text style={[styles.moduleText, { color: meta.color }]}>
                {meta.label}
              </Text>
            </View>
            <Text style={[styles.time, themed.mutedText]}>{time}</Text>
          </View>
          <View style={styles.titleRow}>
            <Text style={[styles.title, themed.text]} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <Text style={[styles.message, themed.mutedText]} numberOfLines={2}>
            {item.message}
          </Text>
        </View>

        <View style={styles.cardAction}>
          {unread ? <View style={styles.unreadDot} /> : null}
          {item.action_url ? (
            <MaterialCommunityIcons
              name="chevron-right"
              size={20}
              color={isDark ? "#818CF8" : "#C4B5FD"}
            />
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, themed.screen]}>
      <OrderHeading
        title={t("dashboard:notifications.title")}
        onBackPress={() => navigation.goBack()}
        showHelp={false}
        isDark={isDark}
      />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#6D5AE6" />
          <Text style={[styles.loadingText, themed.mutedText]}>{t("dashboard:notifications.loading")}</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <MaterialCommunityIcons name="alert-circle-outline" size={42} color="#DC2626" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => loadNotifications()}>
            <Text style={styles.retryText}>{t("common:actions.tryAgain")}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => String(item.notification_id)}
          renderItem={renderNotification}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={styles.pageLoader} color="#6D5AE6" /> : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadNotifications(true)}
              tintColor={isDark ? "#A5B4FC" : "#6D5AE6"}
              colors={[isDark ? "#A5B4FC" : "#6D5AE6"]}
            />
          }
          ListHeaderComponent={
            <View>
              <LinearGradient
                colors={isDark
                  ? ["#18181B", "#27233A", "#4338CA"]
                  : ["#2F225F", "#6D5AE6", "#8B5CF6"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.summaryCard}
              >
                <View style={styles.summaryIcon}>
                  <MaterialCommunityIcons
                    name={badgeCount > 0 ? "bell-ring-outline" : "bell-check-outline"}
                    size={23}
                    color="#FFFFFF"
                  />
                </View>
                <View style={styles.summaryCopy}>
                  <Text style={styles.summaryKicker}>{t("dashboard:notifications.center")}</Text>
                  <Text style={styles.summaryText}>
                    {badgeCount > 0
                      ? t("dashboard:notifications.newCount", { count: badgeCount })
                      : t("dashboard:notifications.caughtUp")}
                  </Text>
                </View>
              </LinearGradient>
              {notifications.length > 0 ? (
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, themed.mutedText]}>{t("dashboard:notifications.recent")}</Text>
                  <TouchableOpacity
                    activeOpacity={0.78}
                    disabled={badgeCount <= 0}
                    style={[
                      styles.markAllButton,
                      themed.softButton,
                      badgeCount <= 0 && styles.markAllButtonDisabled,
                      badgeCount <= 0 && themed.disabledButton,
                    ]}
                    onPress={handleMarkAllRead}
                  >
                    <Text
                      style={[
                        styles.markAllText,
                        themed.actionText,
                        badgeCount <= 0 && styles.markAllTextDisabled,
                        badgeCount <= 0 && themed.disabledText,
                      ]}
                    >
                      {t("dashboard:notifications.markAllRead")}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIconWrap, themed.emptyIcon]}>
                <MaterialCommunityIcons name="bell-sleep-outline" size={34} color="#7C3AED" />
              </View>
              <Text style={[styles.emptyTitle, themed.text]}>{t("dashboard:notifications.emptyTitle")}</Text>
              <Text style={[styles.emptyText, themed.mutedText]}>
                {t("dashboard:notifications.emptyBody")}
              </Text>
            </View>
          }
        />
      )}

      <Modal visible={detail !== null} transparent animationType="fade" onRequestClose={() => setDetail(null)}>
        <Pressable style={styles.detailBackdrop} onPress={() => setDetail(null)} accessibilityLabel={t("common:actions.close")}>
          {detail ? (
            <Pressable testID="notification-detail" style={[styles.detailCard, themed.card]} accessibilityViewIsModal>
              {notificationImageUri(detail.item.metadata?.image_url) && !failedImages.has(detail.item.notification_id) ? (
                <View style={[styles.featureImageWrap, themed.imagePlaceholder]}>
                  <Image
                    source={{ uri: notificationImageUri(detail.item.metadata?.image_url)! }}
                    style={styles.featureImage}
                    resizeMode="cover"
                    accessibilityIgnoresInvertColors
                    onError={() => handleImageError(detail.item.notification_id)}
                  />
                </View>
              ) : null}
              <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailBody}>
                <Text style={[styles.featureTitle, themed.text]}>{detail.item.title}</Text>
                <Text style={[styles.featureTime, themed.mutedText]}>{formatNotificationTime(detail.item.created_at)}</Text>
                {detail.unavailable ? (
                  <Text testID="notification-detail-unavailable" style={styles.detailUnavailable}>
                    {t("dashboard:notifications.unavailableTitle")}
                  </Text>
                ) : null}
                <Text style={[styles.detailMessage, themed.text]}>{detail.item.message}</Text>
              </ScrollView>
              <TouchableOpacity style={styles.retryButton} onPress={() => setDetail(null)}>
                <Text style={styles.retryText}>{t("common:actions.close")}</Text>
              </TouchableOpacity>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

export default Notification;

// Images come from the backend's asset host only; anything else stays text.
function notificationImageUri(value: unknown): string | null {
  return typeof value === "string" && /^https:\/\/cdn\.rewardplanners\.com\/[^\s]+$/i.test(value)
    ? value
    : null;
}

const styles = StyleSheet.create({
  // Images arrive as 1200x600 (2:1) from the backend's image pipeline.
  featureCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#ECE8F4",
    marginBottom: 16,
    overflow: "hidden",
  },
  detailBackdrop: {
    flex: 1,
    justifyContent: "center",
    padding: 16,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  detailCard: {
    maxHeight: "85%",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    paddingBottom: 16,
    alignItems: "center",
  },
  detailScroll: {
    alignSelf: "stretch",
  },
  detailBody: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 8,
  },
  detailMessage: {
    fontSize: 15,
    lineHeight: 22,
  },
  detailUnavailable: {
    fontSize: 13,
    fontWeight: "600",
    color: "#B45309",
  },
  featureImageWrap: {
    width: "100%",
    aspectRatio: 2,
  },
  featureImage: {
    width: "100%",
    height: "100%",
  },
  featureBody: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  featureTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 4,
  },
  featureTitle: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: "#1F1738",
    fontWeight: "600",
  },
  featureUnreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#6D5AE6",
    marginTop: 7,
  },
  featureTime: {
    marginTop: 8,
    fontSize: 12,
    color: "#9B92A9",
    fontWeight: "500",
  },
  thumbnail: {
    width: 56,
    height: 56,
    borderRadius: 12,
    marginRight: 12,
  },
  safe: {
    flex: 1,
    backgroundColor: "#F5F3FA",
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 30,
  },
  summaryCard: {
    minHeight: 82,
    borderRadius: 18,

    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#2F225F",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 5,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.17)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 13,
    marginRight: 12,
  },
  summaryCopy: {
    flex: 1,
  },
  summaryKicker: {
    color: "rgba(255,255,255,0.68)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 5,
  },
  summaryText: {
    fontSize: 16,
    color: "#FFFFFF",
    fontWeight: "800",
    letterSpacing: 0,

  },
  sectionHeader: {
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  markAllButton: {
    borderRadius: 999,
    backgroundColor: "#F2EDFF",
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  markAllButtonDisabled: {
    backgroundColor: "#ECE8F4",
  },
  markAllText: {
    fontSize: 11,
    color: "#6D5AE6",
    fontWeight: "700",
  },
  markAllTextDisabled: {
    color: "#A19AAD",
  },
  sectionTitle: {
    marginLeft: 2,
    fontSize: 12,
    color: "#7C728B",
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ECE8F4",
    padding: 15,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    shadowColor: "#2F225F",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  cardUnread: {
    borderColor: "#CFC5FF",
    backgroundColor: "#FFFEFF",
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  contentWrap: {
    flex: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 8,
  },
  modulePill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  moduleText: {
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 5,
  },
  title: {
    fontSize: 15,
    color: "#1F1738",
    fontWeight: "800",
    flex: 1,
    letterSpacing: 0,
  },
  time: {
    fontSize: 11,
    color: "#9B92A9",
    fontWeight: "700",
  },
  message: {
    fontSize: 13,
    color: "#6F667D",
    lineHeight: 19,
    fontWeight: "500",
  },
  cardAction: {
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "stretch",
    marginLeft: 8,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#6D5AE6",
    marginTop: 4,
  },
  pageLoader: {
    marginVertical: 12,
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 58,
    paddingHorizontal: 20,
  },
  emptyIconWrap: {
    width: 74,
    height: 74,
    borderRadius: 25,
    backgroundColor: "#F1ECFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    color: "#1F1738",
    fontWeight: "800",
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: "#7C728B",
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 19,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: "#7C728B",
    fontWeight: "600",
  },
  errorText: {
    marginTop: 10,
    marginBottom: 14,
    fontSize: 14,
    color: "#B91C1C",
    textAlign: "center",
    fontWeight: "600",
  },
  retryButton: {
    backgroundColor: "#6D5AE6",
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});

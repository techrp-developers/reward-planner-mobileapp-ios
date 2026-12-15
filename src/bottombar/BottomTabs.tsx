import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

import ProfileIcon from "../assets/menu/profile.svg";
import HomeIcon from "../assets/menu/Home.svg";
import CartIcon from "../assets/menu/Cart.svg";
import ExploreIcon from "../assets/menu/Explore.svg";
import SearchIcon from "../assets/menu/Search.svg";
import HistoryIcon from "../assets/menu/History.svg";
import { useAppTheme } from "../theme/ThemeContext";
import RewardIcon from "../assets/homepage/RewardPlannersLogo.png";
import MaterialCommunityIcons from "react-native-vector-icons/MaterialCommunityIcons";
import { useChatUnreadCount } from "../modules/chat/hooks/useChatUnreadCount";
import { unreadBadgeLabel } from "../modules/chat/unreadCount";

// Keep the floating bar close to the system safe area without adding a large
// second gap above it.
const FLOATING_BOTTOM_GAP = 4;
const FLOATING_BAR_HEIGHT = 64;
const CENTER_BUTTON_SIZE = 58;
// Dashboard uses a slimmer bar (its content scrolls behind it).
const DASHBOARD_BAR_HEIGHT = 54;
const DASHBOARD_CENTER_SCALE = 0.84;
export const TAB_BAR_HEIGHT = FLOATING_BAR_HEIGHT + FLOATING_BOTTOM_GAP;
export const fitnessTabBarHeight = (fontScale: number) =>
  Math.max(76, 40 + Math.ceil(28 * Math.min(fontScale, 1.2))) + FLOATING_BOTTOM_GAP;

type AppMode = "Product" | "Services" | "Payments" | "DineOut" | "Fitness";

export type TabKey = "Home" | "Notes" | "Cart" | "History" | "Profile" | "Search" | "Chat"
  // RP Move (step counter)
  | "RPMove" | "Achievements" | "CoinHistory" | "MyPlan";

type Props = {
  activeMode?: AppMode;
  onTabPress?: (tab: TabKey) => void;
  cartCount?: number;
  isDashboard?: boolean;
  activeTabKey?: TabKey;
  layoutMode?: "overlay" | "navigator";
  // Navigation for the center button is delegated to the parent so BottomTabs
  // works correctly in both the MainLayout context (Dashboard) and the
  // MainTabs/HomeStack context, which have different navigation scopes.
  onCenterPress?: () => void;
  hasUnviewedStatus?: boolean;
};

type TabConfig = {
  key: TabKey;
  /** Translation key; resolved at render so labels follow the app language. */
  label: string;
  Icon: React.ComponentType<{ width: number; height: number; color?: string }>;
};

type TabItemProps = {
  multiline?: boolean;
  compact?: boolean;
  label: string;
  tabKey: TabKey;
  active: boolean;
  onPress: () => void;
  Icon: React.ComponentType<{ width: number; height: number; color?: string }>;
  activeIconColor: string;
  activeLabelColor: string;
  inactiveColor: string;
  badgeCount?: number;
  badgeBorderColor: string;
};

// Defined outside render — stable reference, no allocation per press.
const HIT_SLOP = { top: 10, bottom: 10, left: 6, right: 6 } as const;
const NOOP = () => { };

// Tab config is identical across modes — the parent's onTabPress handler
// (MainLayout / Dashbord) decides where each generic tab key actually
// navigates based on activeMode, so BottomTabs itself stays mode-agnostic.
const TABS: TabConfig[] = [
  { key: "Home", label: "common:tabs.home", Icon: HomeIcon },
  { key: "Search", label: "common:tabs.search", Icon: SearchIcon },
  { key: "Cart", label: "common:tabs.cart", Icon: CartIcon },
  { key: "Profile", label: "common:tabs.profile", Icon: ProfileIcon },
];

const PAYMENT_TABS: TabConfig[] = [
  { key: "Home", label: "common:tabs.home", Icon: HomeIcon },
  { key: "Search", label: "common:tabs.search", Icon: SearchIcon },
  { key: "History", label: "common:tabs.history", Icon: HistoryIcon },
  { key: "Profile", label: "common:tabs.profile", Icon: ProfileIcon },
];

const ChatIcon = ({ width, color }: { width: number; height: number; color?: string }) => (
  <MaterialCommunityIcons name="chat-outline" size={width} color={color} />
);

const iconTab = (name: string) => ({ width, color }: { width: number; height: number; color?: string }) => (
  <MaterialCommunityIcons name={name} size={width} color={color} />
);

// RP Move uses the same bar; its parent (RewardHomeStack) maps these keys to routes.
const FITNESS_TABS: TabConfig[] = [
  { key: "RPMove", label: "stepCounter:tabs.rpMove", Icon: iconTab("shoe-print") },
  { key: "Achievements", label: "stepCounter:tabs.achievements", Icon: iconTab("trophy-outline") },
  { key: "CoinHistory", label: "stepCounter:tabs.coinHistory", Icon: iconTab("database-outline") },
  { key: "MyPlan", label: "stepCounter:tabs.myPlan", Icon: iconTab("account-outline") },
];

const DASHBOARD_TABS: TabConfig[] = [
  { key: "Notes", label: "common:tabs.todoList", Icon: ExploreIcon },
  { key: "Chat", label: "common:tabs.chat", Icon: ChatIcon },
];

const INACTIVE_COLOR = "#9CA3AF";
const TAB_ICON_THEME: Record<AppMode, { activeIcon: string; activeLabel: string }> = {
  Product: {
    activeIcon: "#C58A16",
    activeLabel: "#111827",
  },
  Services: {
    activeIcon: "#2563EB",
    activeLabel: "#06111F",
  },
  Payments: {
    activeIcon: "#9333EA",
    activeLabel: "#120A24",
  },
  DineOut: {
    activeIcon: "#E91E63",
    activeLabel: "#1F0A13",
  },
  Fitness: {
    activeIcon: "#773CFF",
    activeLabel: "#1A1035",
  },
};
const CENTER_BUTTON_THEME: Record<AppMode, { background: string; border: string; shadow: string }> = {
  Product: {
    background: "#C58A16",
    border: "#FFF4C2",
    shadow: "#C58A16",
  },
  Services: {
    background: "#2563EB",
    border: "#DBEAFE",
    shadow: "#2563EB",
  },
  Payments: {
    background: "#9333EA",
    border: "#F3E8FF",
    shadow: "#9333EA",
  },
  DineOut: {
    background: "#E91E63",
    border: "#FFE4F0",
    shadow: "#E91E63",
  },
  Fitness: {
    background: "#773CFF",
    border: "#EDE4FF",
    shadow: "#773CFF",
  },
};

// Icon "pop" when a tab becomes active — spring overshoots past ACTIVE_ICON_SCALE
// then settles, giving a bouncy feel without a background pill.
const ACTIVE_ICON_SCALE = 1.22;
const ICON_SPRING_CONFIG = { useNativeDriver: true, tension: 220, friction: 5 };

const TabItem = React.memo(({
  label,
  multiline = false,
  compact = false,
  tabKey,
  active,
  onPress,
  Icon,
  activeIconColor,
  activeLabelColor,
  inactiveColor,
  badgeCount,
  badgeBorderColor,
}: TabItemProps) => {
  useTranslation(); // re-render memoized content on language change
  const iconColor = active ? activeIconColor : inactiveColor;
  const iconScale = useRef(new Animated.Value(active ? ACTIVE_ICON_SCALE : 1)).current;

  useEffect(() => {
    const animation = Animated.spring(iconScale, {
      toValue: active ? ACTIVE_ICON_SCALE : 1,
      ...ICON_SPRING_CONFIG,
    });
    animation.start();
    return () => animation.stop();
  }, [active, iconScale]);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={badgeCount && badgeCount > 0
        ? i18n.t(tabKey === "Chat" ? "common:badges.unreadMessages" : "common:badges.cartItems", { label, count: badgeCount })
        : label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.item, compact && styles.itemCompact]}
      hitSlop={HIT_SLOP}
    >
      <View>
        <Animated.View style={{ transform: [{ scale: iconScale }] }}>
          <Icon width={compact ? 21 : 24} height={compact ? 21 : 24} color={iconColor} />
        </Animated.View>
        {(badgeCount ?? 0) > 0 && (
          <View style={[styles.badge, { borderColor: badgeBorderColor }]}>
            <Text style={styles.badgeText}>{unreadBadgeLabel(badgeCount ?? 0)}</Text>
          </View>
        )}
      </View>
      <Text
        style={[styles.label, multiline && styles.fitnessLabel, { color: inactiveColor }, active && styles.labelActive, active && { color: activeLabelColor }]}
        numberOfLines={multiline && tabKey !== "Achievements" ? 2 : 1}
        adjustsFontSizeToFit={!multiline || tabKey === "Achievements"}
        minimumFontScale={0.85}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
});

TabItem.displayName = "TabItem";

const CenterButton = React.memo(function CenterButton({
  activeMode,
  onPress,
  hasUnviewedStatus,
  compact = false,
}: {
  activeMode: AppMode;
  onPress: () => void;
  hasUnviewedStatus?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const centerTheme = CENTER_BUTTON_THEME[activeMode] ?? CENTER_BUTTON_THEME.Product;
  const statusRingColor = hasUnviewedStatus === undefined
    ? centerTheme.background
    : hasUnviewedStatus ? centerTheme.background : "#A1A1AA";

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={t("common:tabs.home")}
      onPress={onPress}
      style={[styles.fabWrap, compact && styles.fabWrapCompact]}
      hitSlop={HIT_SLOP}
    >
      <View
        style={[
          styles.centerGlow,
          {
            backgroundColor: statusRingColor,
            shadowColor: statusRingColor,
          },
        ]}
      />
      <View
        style={[
          styles.centerDiamondButton,
          {
            backgroundColor: statusRingColor,
            borderColor: hasUnviewedStatus === undefined ? centerTheme.border : hasUnviewedStatus ? centerTheme.border : "#D4D4D8",
            shadowColor: statusRingColor,
          },
        ]}
      >
        <View style={styles.centerLogoPlate}>
          <Image
            source={RewardIcon}
            style={styles.centerLogo}
            resizeMode="contain"
          />
        </View>
      </View>
    </TouchableOpacity>
  );
});

CenterButton.displayName = "CenterButton";

function BottomTabs({
  activeMode = "Product",
  onTabPress,
  isDashboard = false,
  activeTabKey,
  cartCount = 0,
  onCenterPress,
  layoutMode = "overlay",
  hasUnviewedStatus = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const barHeight = activeMode === "Fitness"
    ? fitnessTabBarHeight(fontScale)
    : isDashboard ? DASHBOARD_BAR_HEIGHT + FLOATING_BOTTOM_GAP : TAB_BAR_HEIGHT;
  const isFocused = useIsFocused();
  // Re-renders the bar when the app language changes.
  const { t } = useTranslation();
  // Only the Dashboard/Inbox bar listens for unread chat counts.
  const chatUnreadCount = useChatUnreadCount(isDashboard && isFocused);
  const { isDark, theme } = useAppTheme();
  const bottomInset = Math.max(insets.bottom, 0);

  // Ref guards the early-return check so handlePress never needs activeTab as a dep.
  // Without this, every tab press invalidates handlePress → pressHandlers → all TabItem memos.
  const activeTabRef = useRef<TabKey>(activeTabKey ?? "Home");
  const [activeTab, setActiveTab] = useState<TabKey>(activeTabKey ?? "Home");
  const [dashboardWidth, setDashboardWidth] = useState(0);
  const dashboardIndicator = useRef(new Animated.Value(
    activeTabKey === "Notes" ? 0 : activeTabKey === "Chat" ? 2 : 1,
  )).current;
  useEffect(() => () => dashboardIndicator.stopAnimation(), [dashboardIndicator]);
  const animateDashboardIndicator = useCallback((index: number) => {
    Animated.spring(dashboardIndicator, {
      toValue: index,
      ...ICON_SPRING_CONFIG,
    }).start();
  }, [dashboardIndicator]);

  const handleDashboardPress = useCallback((tab: "Notes" | "Home" | "Chat") => {
    const index = tab === "Notes" ? 0 : tab === "Home" ? 1 : 2;
    activeTabRef.current = tab;
    setActiveTab(tab);
    animateDashboardIndicator(index);
    if (tab === "Home") {
      onCenterPress?.();
      return;
    }
    onTabPress?.(tab);
  }, [animateDashboardIndicator, onCenterPress, onTabPress]);

  const handlePress = useCallback(
    (tab: TabKey) => {
      activeTabRef.current = tab;
      setActiveTab(tab);
      onTabPress?.(tab);
    },
    [onTabPress], // no activeTab dep — ref handles the guard
  );

  const tabs = isDashboard
    ? DASHBOARD_TABS
    : activeMode === "Payments"
      ? PAYMENT_TABS
      : activeMode === "Fitness"
        ? FITNESS_TABS
        : TABS;
  const tabTheme = TAB_ICON_THEME[activeMode] ?? TAB_ICON_THEME.Product;
  const inactiveColor = isDark ? theme.secondaryText : INACTIVE_COLOR;
  const barBackgroundColor = isDark ? theme.card : "rgba(255,255,255,0.78)";
  const barBorderColor = isDark ? theme.border : "rgba(17,24,39,0.08)";
  const activeLabelColor = isDark ? tabTheme.activeIcon : tabTheme.activeLabel;

  // One stable handler per key — rebuilt only when handlePress (i.e. onTabPress) changes,
  // not on every tab press. Passing these as onPress keeps TabItem React.memo effective.
  const pressHandlers = useMemo<Record<TabKey, () => void>>(
    () => ({
      Home: () => isDashboard ? handleDashboardPress("Home") : handlePress("Home"),
      Notes: () => isDashboard ? handleDashboardPress("Notes") : handlePress("Notes"),
      Chat: () => isDashboard ? handleDashboardPress("Chat") : handlePress("Chat"),
      Search: () => handlePress("Search"),
      Cart: () => handlePress("Cart"),
      History: () => handlePress("History"),
      Profile: () => handlePress("Profile"),
      RPMove: () => handlePress("RPMove"),
      Achievements: () => handlePress("Achievements"),
      CoinHistory: () => handlePress("CoinHistory"),
      MyPlan: () => handlePress("MyPlan"),
    }),
    [handleDashboardPress, handlePress, isDashboard],
  );

  // Keep local active tab state in sync with navigation-driven activeTabKey from parent.
  React.useEffect(() => {
    if (!isFocused || !activeTabKey) return;

    if (activeTabKey !== activeTabRef.current) {
      activeTabRef.current = activeTabKey;
      setActiveTab(activeTabKey);
    }
    if (isDashboard) {
      animateDashboardIndicator(activeTabKey === "Notes" ? 0 : activeTabKey === "Chat" ? 2 : 1);
    }
  }, [activeTabKey, animateDashboardIndicator, isDashboard, isFocused]);

  return (
    <View
      style={[
        layoutMode === "navigator" ? styles.navigatorWrap : styles.wrap,
        {
          height: barHeight + bottomInset,
          backgroundColor: layoutMode === "navigator" ? theme.background : "transparent",
        },
      ]}
    >
      <View
        onLayout={isDashboard ? event => setDashboardWidth(event.nativeEvent.layout.width) : undefined}
        style={[
          styles.bar,
          activeMode === "Fitness" && styles.barWide,
          {
            height: barHeight - FLOATING_BOTTOM_GAP,
            bottom: bottomInset + FLOATING_BOTTOM_GAP,
            backgroundColor: barBackgroundColor,
            borderColor: barBorderColor,
            shadowColor: isDark ? "#000000" : "#000000",
          },
        ]}
      >
        {isDashboard && dashboardWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.dashboardIndicator, {
              backgroundColor: tabTheme.activeIcon,
              transform: [{ translateX: dashboardIndicator.interpolate({
                inputRange: [0, 1, 2],
                outputRange: [
                  14 + (dashboardWidth - 28 - 64) / 4 - 12,
                  dashboardWidth / 2 - 12,
                  dashboardWidth - 14 - (dashboardWidth - 28 - 64) / 4 - 12,
                ],
              }) }],
            }]}
          />
        )}
        {/* LEFT SIDE */}
        {tabs.slice(0, isDashboard ? 1 : 2).map((tab) => (
          <TabItem
            key={tab.key}
            tabKey={tab.key}
            label={t(tab.label)}
            multiline={activeMode === "Fitness"}
            compact={isDashboard}
            active={(activeMode === "Fitness" ? activeTabKey : activeTab) === tab.key}
            onPress={pressHandlers[tab.key]}
            Icon={tab.Icon}
            activeIconColor={tabTheme.activeIcon}
            activeLabelColor={activeLabelColor}
            inactiveColor={inactiveColor}
            badgeCount={tab.key === "Chat" ? chatUnreadCount : undefined}
            badgeBorderColor={barBackgroundColor}
          />
        ))}

        <View style={styles.centerSpacer} />

        {/* RIGHT SIDE */}
        {tabs.slice(isDashboard ? 1 : 2).map((tab) => (
          <TabItem
            key={tab.key}
            tabKey={tab.key}
            label={t(tab.label)}
            multiline={activeMode === "Fitness"}
            compact={isDashboard}
            active={(activeMode === "Fitness" ? activeTabKey : activeTab) === tab.key}
            onPress={pressHandlers[tab.key]}
            Icon={tab.Icon}
            activeIconColor={tabTheme.activeIcon}
            activeLabelColor={activeLabelColor}
            inactiveColor={inactiveColor}
            badgeCount={tab.key === "Chat" ? chatUnreadCount : tab.key === "Cart" ? cartCount : undefined}
            badgeBorderColor={barBackgroundColor}
          />
        ))}

        {/* CENTER BUTTON — onCenterPress is supplied by the parent so this
            component stays navigation-agnostic and works in both MainLayout
            and MainTabs (HomeStack) contexts without needing useNavigation. */}
        <CenterButton
          activeMode={activeMode}
          onPress={isDashboard ? pressHandlers.Home : onCenterPress ?? NOOP}
          hasUnviewedStatus={isDashboard ? hasUnviewedStatus : undefined}
          compact={isDashboard}
        />
      </View>
    </View>
  );
}

export default React.memo(BottomTabs);

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  navigatorWrap: {
    width: "100%",
    backgroundColor: "transparent",
    alignItems: "center",
  },
  bar: {
    position: "absolute",
    left: 24,
    right: 24,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 14,
    borderRadius: 32,
    borderWidth: 1,
    elevation: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  // RP Move labels ("Achievements", "Coin History") are longer than the
  // other modules' — give the four slots the full width.
  barWide: {
    left: 12,
    right: 12,
    paddingHorizontal: 6,
  },
  item: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingHorizontal: 2,
  },
  itemCompact: {
    minHeight: 46,
  },
  label: {
    marginTop: 3,
    lineHeight: 14,
    textAlign: "center",
    fontSize: 10.5,
    color: INACTIVE_COLOR,
    fontWeight: "600",
  },
  fitnessLabel: { minHeight: 28, alignSelf: "stretch", paddingHorizontal: 1 },
  labelActive: {
    fontWeight: "700",
  },
  dashboardIndicator: { position: "absolute", left: 0, bottom: 3, width: 24, height: 3, borderRadius: 2 },
  centerSpacer: {
    width: 64,
  },
  fabWrap: {
    position: "absolute",
    alignSelf: "center",
    top: -23,
    width: CENTER_BUTTON_SIZE + 8,
    height: CENTER_BUTTON_SIZE + 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: "transparent",
  },
  fabWrapCompact: {
    top: -20,
    transform: [{ scale: DASHBOARD_CENTER_SCALE }],
  },
  centerGlow: {
    position: "absolute",
    width: CENTER_BUTTON_SIZE + 10,
    height: CENTER_BUTTON_SIZE + 10,
    borderRadius: (CENTER_BUTTON_SIZE + 10) / 2,
    opacity: 0.18,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 8,
  },
  centerDiamondButton: {
    width: CENTER_BUTTON_SIZE,
    height: CENTER_BUTTON_SIZE,
    borderRadius: CENTER_BUTTON_SIZE / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 15,
    elevation: 16,
  },
  centerLogoPlate: {
    width: CENTER_BUTTON_SIZE - 12,
    height: CENTER_BUTTON_SIZE - 12,
    borderRadius: (CENTER_BUTTON_SIZE - 12) / 2,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.84)",
    overflow: "hidden",
  },
  centerLogo: {
    width: CENTER_BUTTON_SIZE - 22,
    height: CENTER_BUTTON_SIZE - 22,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -8,
    backgroundColor: "#EF4444",
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  badgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
});

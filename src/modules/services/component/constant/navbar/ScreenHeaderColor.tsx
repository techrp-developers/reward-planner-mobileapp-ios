import { useTranslation } from 'react-i18next';
import React, { useCallback, useEffect, useRef } from 'react';
import { I18nManager, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import LinearGradient from '../../common/ServiceGradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useServicesTheme } from '../../../utils/useServicesTheme';
import { navigateBackSafely, previousRouteName } from '../../../../common/order/returnToModuleHome';
import { SERVICE_SPACE, SERVICE_TOUCH, useCategoryTheme } from '../../../theme/serviceTheme';

interface Props {
  title: string;
  /** Optional second line (context such as "Calculators · Learn · Grow"). */
  subtitle?: string;
  /** Called when the previous screen is a valid place to return to. */
  onBackPress?: () => void;
  children?: React.ReactNode;
  rightAction?: React.ReactNode;
  /** Kept for callers; the header is always compact now. */
  compact?: boolean;
  /** Where back goes when the previous screen is blocked or missing. */
  fallbackRouteNames?: string[];
  /** Screens back must never return to, e.g. a paid checkout. Also guards the iOS swipe. */
  blockedPreviousRouteNames?: string[];
}

const BACK_GUARD_MS = 600;
const NO_ROUTES: string[] = [];
const HOME_FALLBACK = ['Home'];

/**
 * The one Service Module header: back (44 pt target), title, optional subtitle and a
 * right-side slot, on the current category's soft gradient. Anything passed as
 * children (search, steps…) sits on the same gradient.
 */
const ScreenHeader: React.FC<Props> = ({
  title,
  subtitle,
  onBackPress,
  children,
  rightAction,
  fallbackRouteNames = HOME_FALLBACK,
  blockedPreviousRouteNames = NO_ROUTES,
}) => {
  const { t: translateUi } = useTranslation('common');
  const navigation = useNavigation<any>();
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  const { top } = useSafeAreaInsets();
  const backLocked = useRef(false);
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockedKey = blockedPreviousRouteNames.join('|');

  useEffect(() => () => {
    if (unlockTimer.current) clearTimeout(unlockTimer.current);
  }, []);

  const previousIsBlocked = useCallback(() => {
    const previous = previousRouteName(navigation.getState?.());
    return Boolean(previous && blockedPreviousRouteNames.includes(previous));
    // blockedKey tracks the list's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, blockedKey]);

  const handleBack = () => {
    // One back per tap burst, released again in case the screen stays (e.g. a confirm dialog).
    if (backLocked.current) return;
    backLocked.current = true;
    unlockTimer.current = setTimeout(() => {
      backLocked.current = false;
    }, BACK_GUARD_MS);

    const previous = previousRouteName(navigation.getState?.());
    if (previous && !previousIsBlocked() && onBackPress) {
      onBackPress();
      return;
    }
    navigateBackSafely(navigation, { fallbackRouteNames, blockedPreviousRouteNames });
  };

  // The iOS swipe (and any programmatic goBack) follows the same rule as the arrow:
  // it never lands on a blocked screen such as a paid checkout.
  useFocusEffect(useCallback(() => {
    if (!blockedPreviousRouteNames.length) return undefined;
    navigation.setOptions?.({ gestureEnabled: !previousIsBlocked() });
    return navigation.addListener('beforeRemove', (event: any) => {
      const type = event?.data?.action?.type;
      if ((type !== 'GO_BACK' && type !== 'POP') || !previousIsBlocked()) return;
      event.preventDefault();
      navigateBackSafely(navigation, { fallbackRouteNames, blockedPreviousRouteNames });
    });
    // blockedKey tracks the list's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, blockedKey, previousIsBlocked]));

  return (
    <LinearGradient
      colors={theme.headerGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[styles.headerContainer, { paddingTop: Math.max(top, 8) }]}
    >
      <View style={styles.headerContent}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel={translateUi('common:actions.goBack')}
        >
          <View style={[styles.backCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.75)' }]}>
            <MaterialCommunityIcons
              name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
              size={21}
              color={colors.text}
            />
          </View>
        </TouchableOpacity>

        <View style={styles.titleBlock}>
          <Text
            style={[styles.headerTitleText, { color: colors.textStrong }]}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.muted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {rightAction ? <View style={styles.rightAction}>{rightAction}</View> : null}
      </View>

      {children}
    </LinearGradient>
  );
};

export default ScreenHeader;

const HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

const styles = StyleSheet.create({
  headerContainer: { paddingBottom: 4 },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    // The 44 pt target centres a 34 pt circle, so the arrow's edge sits on the 16 pt page margin.
    paddingLeft: SERVICE_SPACE.page - 5,
    paddingRight: SERVICE_SPACE.page,
    gap: 6,
  },
  backButton: {
    width: SERVICE_TOUCH,
    height: SERVICE_TOUCH,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  headerTitleText: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.1,
    textAlign: 'auto',
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  rightAction: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    marginLeft: 8,
    minHeight: SERVICE_TOUCH,
  },
});

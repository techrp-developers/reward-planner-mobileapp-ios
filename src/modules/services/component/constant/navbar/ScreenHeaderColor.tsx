import { useTranslation } from 'react-i18next';
import React, { useRef } from 'react';
import { I18nManager, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useServicesTheme } from '../../../utils/useServicesTheme';
import { navigateBackSafely } from '../../../../common/order/returnToModuleHome';
import { SERVICE_SPACE, SERVICE_TOUCH, useCategoryTheme } from '../../../theme/serviceTheme';

interface Props {
  title: string;
  onBackPress: () => void;
  children?: React.ReactNode;
  rightAction?: React.ReactNode;
  /** Kept for callers; the header is always compact now. */
  compact?: boolean;
  fallbackRouteNames?: string[];
  blockedPreviousRouteNames?: string[];
}

/**
 * Compact Service Module header (~48 dp plus the status bar) on the current
 * category's soft gradient. Anything passed as children (search, steps…) sits
 * on the same gradient.
 */
const ScreenHeader: React.FC<Props> = ({
  title,
  onBackPress,
  children,
  rightAction,
  fallbackRouteNames = ['Home'],
  blockedPreviousRouteNames = [],
}) => {
  const { t: translateUi } = useTranslation('common');
  const navigation = useNavigation<any>();
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  const { top } = useSafeAreaInsets();
  const isNavigatingBack = useRef(false);

  const handleBack = () => {
    if (isNavigatingBack.current) return;
    isNavigatingBack.current = true;
    const state = navigation.getState();
    const previousRoute = state.index > 0 ? state.routes[state.index - 1]?.name : undefined;
    if (previousRoute && !blockedPreviousRouteNames.includes(previousRoute)) {
      onBackPress();
      return;
    }

    if (!navigateBackSafely(navigation, { fallbackRouteNames, blockedPreviousRouteNames })) {
      isNavigatingBack.current = false;
    }
  };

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
          accessibilityRole="button"
          accessibilityLabel={translateUi('common:back', { defaultValue: 'Go back' })}
        >
          <View style={[styles.backCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.75)' }]}>
            <MaterialCommunityIcons
              name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
              size={21}
              color={colors.text}
            />
          </View>
        </TouchableOpacity>

        <Text
          style={[styles.headerTitleText, { color: colors.textStrong }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>
        {rightAction ? <View style={styles.rightAction}>{rightAction}</View> : null}
      </View>

      {children}
    </LinearGradient>
  );
};

export default ScreenHeader;

const styles = StyleSheet.create({
  headerContainer: { paddingBottom: 4 },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingLeft: SERVICE_SPACE.page - 6,
    paddingRight: SERVICE_SPACE.page,
    gap: 4,
  },
  // 44 dp touch target around a 34 dp visual circle.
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
  headerTitleText: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.1,
    textAlign: 'auto',
  },
  rightAction: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    marginLeft: 8,
  },
});

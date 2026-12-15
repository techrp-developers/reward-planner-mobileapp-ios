import React, { memo } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import { useServicesTheme } from '../../utils/useServicesTheme';
import { useCategoryTheme } from '../../theme/serviceTheme';
import ServiceCardPressable from './ServiceCardPressable';
import { useKeyboardHiddenFooter } from '../../hooks/useKeyboardHiddenFooter';

type Props = {
  /** Formatted amount (e.g. "₹1,150"); hidden when null. */
  price: string | null;
  /** Small line above the price, e.g. "Total · 2 services". */
  caption?: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  bottomOffset: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Steps aside while the keyboard is open so the form gets the typing space (default true). */
  hideOnKeyboard?: boolean;
};

/**
 * The one sticky action bar for the service journey (Cart, Review & Pay),
 * matching Service Details: white surface, hairline top border, price on the
 * left, flat primary button in the category's colour on the right.
 */
function ServiceBottomBar({ price, caption, label, onPress, disabled, loading, bottomOffset, onLayout, hideOnKeyboard = true }: Props) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const footer = useKeyboardHiddenFooter(hideOnKeyboard);
  const inactive = Boolean(disabled || loading);
  return (
    <Animated.View
      testID="service-bottom-bar"
      onLayout={onLayout}
      style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.divider, paddingBottom: 8 + bottomOffset, opacity: footer.opacity }, footer.hidden && styles.hidden]}
    >
      {price !== null ? (
        <View style={styles.priceBlock}>
          {caption ? <Text style={[styles.caption, { color: colors.muted }]} numberOfLines={1}>{caption}</Text> : null}
          <Text style={[styles.price, { color: colors.text }]} numberOfLines={1}>{price}</Text>
        </View>
      ) : null}
      <ServiceCardPressable
        onPress={onPress}
        disabled={inactive}
        containerStyle={price === null ? styles.buttonFull : styles.buttonWithPrice}
        style={[styles.button, { backgroundColor: theme.button }, inactive && styles.disabled]}
        accessibilityState={{ disabled: inactive, busy: Boolean(loading) }}
      >
        {loading ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
          <View style={styles.buttonContent}>
            <Text style={[styles.buttonText, { color: theme.buttonText }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>{label}</Text>
            {!inactive ? <MaterialIcons name="arrow-forward" size={17} color={theme.buttonText} /> : null}
          </View>
        )}
      </ServiceCardPressable>
    </Animated.View>
  );
}

export default memo(ServiceBottomBar);

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceBlock: { flex: 1 },
  caption: { fontSize: 12 },
  price: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  button: { minHeight: 48, borderRadius: 12, alignItems: 'stretch', justifyContent: 'center' },
  buttonContent: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  buttonWithPrice: { maxWidth: '66%', flexShrink: 1 },
  buttonFull: { flex: 1 },
  disabled: { opacity: 0.5 },
  // Kept mounted (no layout, no touches, hidden from screen readers) so it can fade straight back.
  hidden: { display: 'none' },
  buttonText: { fontSize: 15, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
});

import { useTranslation } from 'react-i18next';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import LinearGradient from '../../common/ServiceGradient';
import { useServicesTheme } from '../../../utils/useServicesTheme';
import ServiceCardPressable from '../../common/ServiceCardPressable';

interface StatItem {
  value: string;
  label: string;
}

interface Props {
  totalPrice: number;
  originalPrice: number;
  stats: StatItem[];

  onPrimaryPress: () => void;
  onEnquirePress: () => void;

  /* 🔽 NEW OPTIONAL BOTTOM BAR */
  showBottomBar?: boolean;
  onAddToCart?: () => void;
  isAddingToCart?: boolean;
}

const PackFooterCTA: React.FC<Props> = ({
  totalPrice,
  originalPrice,
  stats,
  onPrimaryPress,
  onEnquirePress,

  showBottomBar = false,
  onAddToCart,
  isAddingToCart = false,
}) => {
  const { t: translateUi } = useTranslation('common');
  const servicesTheme = useServicesTheme();
  const showOriginalPrice = originalPrice > totalPrice;

  return (
    <>
      {/* MAIN CTA SECTION */}
      <View style={styles.container}>
        <ServiceCardPressable onPress={onPrimaryPress} style={styles.primaryOutline}>
          <LinearGradient
            colors={servicesTheme.gradients.primary}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryText}>
              Get the Full Package at ₹{totalPrice}{' '}
              {showOriginalPrice && (
                <Text style={styles.strike}>₹{originalPrice}</Text>
              )}
            </Text>
          </LinearGradient>
        </ServiceCardPressable>

        <ServiceCardPressable style={[styles.outlineBorder, { borderColor: servicesTheme.colors.primary }]} onPress={onEnquirePress}>
          <View style={[styles.outlineInner, { backgroundColor: servicesTheme.colors.surface }]}>
            <Text style={[styles.outlineText, { color: servicesTheme.colors.primary }]}>{translateUi('common:services.enquireNow', { defaultValue: 'Enquire Now' })}</Text>
          </View>
        </ServiceCardPressable>

        {/* Approved trust statistics only; hidden when there are none. */}
        {stats.length ? (
          <LinearGradient
            colors={servicesTheme.isDark ? ['#18112A', '#111113'] : ['#F1EFFF', '#ECEBFF']}
            style={styles.statsCard}
          >
            {stats.map((item, index) => (
              <View key={index} style={styles.statItem}>
                <Text style={[styles.statValue, { color: servicesTheme.colors.primary }]}>{item.value}</Text>
                <Text style={[styles.statLabel, { color: servicesTheme.colors.muted }]}>{item.label}</Text>
              </View>
            ))}
          </LinearGradient>
        ) : null}
      </View>

      {/* 🔽 BOTTOM ADD TO CART BAR */}
      {showBottomBar && (
        <View style={[styles.bottomBar, { backgroundColor: servicesTheme.colors.surface, borderColor: servicesTheme.colors.divider }]}>
          <ServiceCardPressable
            accessibilityState={{ disabled: isAddingToCart, busy: isAddingToCart }}
            style={[
              styles.addToCartBtn,
              { backgroundColor: servicesTheme.colors.surface, borderColor: servicesTheme.colors.primary },
              isAddingToCart && styles.addToCartBtnDisabled,
            ]}
            onPress={onAddToCart}
            disabled={isAddingToCart}
          >
            <Text style={[styles.addToCartText, { color: servicesTheme.colors.primary }]}>
              {isAddingToCart ? 'Adding...' : 'Add to Cart'}
            </Text>
          </ServiceCardPressable>
        </View>
      )}
    </>
  );
};

export default PackFooterCTA;
const styles = StyleSheet.create({
  /* MAIN WRAPPER */
  container: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 14,
  },
  primaryOutline: { borderRadius: 10 },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 8,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },

  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },

  strike: {
    fontSize: 12,
    color: '#E5E7EB',
    textDecorationLine: 'line-through',
  },

  outlineBorder: {
    marginTop: 7,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#8665FF',
  },

  outlineInner: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  outlineText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8665FF',
  },

  statsCard: {
    marginTop: 16,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  statItem: {
    flex: 1,
    alignItems: 'center',
  },

  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6D5BFF',
  },

  statLabel: {
    fontSize: 11,
    color: '#6B7280',
    textAlign: 'center',
  },

  /* ================= BOTTOM BAR ================= */
  bottomBar: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },

  addToCartBtn: {
    width: '100%',
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#8665FF',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },

  addToCartBtnDisabled: {
    opacity: 0.7,
  },

  addToCartText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8665FF',
  },
});

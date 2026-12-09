import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import RewardCoin from '../../../../assets/product/rewards.svg';
import type { ServicePricing } from '../../types/ServiceHomeTypes';
import {
  getServicePriceDisplay,
  RP_CONDITION_TEXT,
  type RpPriceDisplay,
  type ServicePriceDisplay as Display,
} from '../../utils/servicePriceDisplay';
import { useServicesTheme } from '../../utils/useServicesTheme';

/** RP Price accent (warm orange, readable on white): text and pill background. */
export const RP_PRICE_COLOR = '#B45309';
const RP_PRICE_BG = '#FFF6E5';
const RP_PRICE_COLOR_DARK = '#FDB875';
const RP_PRICE_BG_DARK = '#3C2919';
/** Selling price ink on light surfaces. */
const PRICE_INK = '#171B27';
/** Savings: discount badge and earn row. */
const OFFER_COLOR = '#16794A';
const OFFER_BG = '#E7F7EE';
const OFFER_BG_DARK = '#14321F';
const OFFER_COLOR_DARK = '#86EFAC';

export type ServicePriceMode =
  /** Category / related cards: price row, RP row, earn row. */
  | 'card'
  /** Right side of a variant option: stacked, right-aligned. */
  | 'variant'
  /** Service Details price block: price, RP Price, earning, GST and fee notes. */
  | 'details';

type Props = {
  pricing: ServicePricing | null | undefined;
  mode?: ServicePriceMode;
  /** "From ₹…": only when the backend marks a starting price (is_starting_price). */
  fromPrefix?: boolean;
  /** Text colour override for coloured cards. */
  textColor?: string;
};

type PriceDisplay = Extract<Display, { kind: 'price' }>;

/** "₹1,080 with 100 RP Coins" (or "with eligible RP Coins" when the count isn't sent). */
export const rpPriceText = (rp: { amount: string; coins?: number }, fromPrefix = false) =>
  `${fromPrefix ? 'From ' : ''}${rp.amount} with ${rp.coins && rp.coins > 0 ? `${rp.coins} RP Coins` : 'eligible RP Coins'}`;

/**
 * Compact RP Price pill: coin + "₹1,080 with 100 RP Coins". The coin count is the
 * condition, so no second line is needed; `showCondition` adds the wallet note.
 */
export const RpPriceTag = memo(function RpPriceTag({
  rp, size = 'sm', fromPrefix = false, showCondition = false, mutedColor,
}: {
  rp: Pick<RpPriceDisplay, 'amount'> & { coins?: number };
  size?: 'sm' | 'md' | 'lg';
  fromPrefix?: boolean;
  showCondition?: boolean;
  mutedColor?: string;
}) {
  const { colors, isDark } = useServicesTheme();
  const icon = size === 'lg' ? 20 : size === 'md' ? 17 : 15;
  const text = rpPriceText(rp, fromPrefix);
  return (
    <View style={styles.rpWrap} accessibilityLabel={`RP Price ${text}`}>
      <View style={[styles.rpRow, { backgroundColor: isDark ? RP_PRICE_BG_DARK : RP_PRICE_BG }]}>
        <RewardCoin width={icon} height={icon} />
        <Text
          style={[
            styles.rpText,
            { color: isDark ? RP_PRICE_COLOR_DARK : RP_PRICE_COLOR },
            size === 'md' && styles.rpTextMd,
            size === 'lg' && styles.rpTextLg,
          ]}
          numberOfLines={2}
        >
          {text}
        </Text>
      </View>
      {showCondition ? (
        <Text style={[styles.rpNote, { color: mutedColor ?? colors.muted }]}>{RP_CONDITION_TEXT}</Text>
      ) : null}
    </View>
  );
});

/** "Earn 50 RP Coins" with the small coin, in the savings green. */
export const EarnCoinsRow = memo(function EarnCoinsRow({ coins, suffix = '' }: { coins: number; suffix?: string }) {
  const { isDark } = useServicesTheme();
  return (
    <View style={styles.earnRow}>
      <RewardCoin width={13} height={13} />
      <Text style={[styles.earnText, { color: isDark ? OFFER_COLOR_DARK : OFFER_COLOR }]} numberOfLines={2}>
        Earn {coins} RP Coins{suffix}
      </Text>
    </View>
  );
});

/**
 * Selling price first and largest, then the struck MRP and the discount badge,
 * only when the backend confirms a comparison (has_strike_through). A service
 * with no comparison never gets an invented MRP.
 */
function PriceLine({ display, size, fromPrefix, ink }: {
  display: PriceDisplay; size: 'card' | 'variant' | 'details'; fromPrefix: boolean; ink: string;
}) {
  const { colors, isDark } = useServicesTheme();
  const from = fromPrefix ? 'From ' : '';

  return (
    <View style={[styles.priceRow, size === 'variant' && styles.priceRowEnd]}>
      <Text
        style={[
          styles.payable,
          size === 'variant' && styles.payableVariant,
          size === 'details' && styles.payableBig,
          { color: ink },
        ]}
        numberOfLines={1}
        accessibilityLabel={`Service price ${from}${display.payable}`}
      >
        {from}{display.payable}
      </Text>
      {display.regular ? (
        <Text
          style={[styles.mrp, size === 'details' && styles.mrpBig, { color: colors.subtle }]}
          numberOfLines={1}
          accessibilityLabel={`MRP ${display.regular}`}
        >
          {display.regular}
        </Text>
      ) : null}
      {display.discountLabel ? (
        <View style={[styles.offBadge, { backgroundColor: isDark ? OFFER_BG_DARK : OFFER_BG }]}>
          <Text style={[styles.offText, { color: isDark ? OFFER_COLOR_DARK : OFFER_COLOR }]}>{display.discountLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * One price presentation for the Service module. Every amount and gate comes from
 * customer_pricing (price_display when present) via getServicePriceDisplay; nothing
 * is computed here, and configured (admin-only) values are never read. Enquiry-only
 * renders nothing (the caller shows "Price on enquiry").
 */
function ServicePriceDisplay({ pricing, mode = 'card', fromPrefix = false, textColor }: Props) {
  const { colors, isDark } = useServicesTheme();
  const display = pricing ? getServicePriceDisplay(pricing) : null;
  if (!display || display.kind !== 'price') return null;
  const ink = textColor ?? (isDark ? colors.text : PRICE_INK);

  if (mode === 'variant') {
    return (
      <View style={styles.variantCol}>
        <PriceLine display={display} size="variant" fromPrefix={fromPrefix} ink={textColor ?? colors.text} />
        {display.rp ? <RpPriceTag rp={display.rp} /> : null}
      </View>
    );
  }

  if (mode === 'details') {
    return (
      <View>
        <PriceLine display={display} size="details" fromPrefix={fromPrefix} ink={ink} />
        {display.taxNote ? <Text style={[styles.note, { color: colors.muted }]}>{display.taxNote}</Text> : null}

        {display.rp ? (
          <View style={styles.detailsRp}>
            <RpPriceTag rp={display.rp} size="md" />
            <Text style={[styles.rpPanelSub, { color: colors.muted }]}>
              {RP_CONDITION_TEXT}
              {display.rp.benefit ? ` (${display.rp.benefit} off)` : ''}
              . Coins are applied on Review & Pay, subject to your wallet balance.
            </Text>
          </View>
        ) : null}

        {display.earnCoins ? <EarnCoinsRow coins={display.earnCoins} suffix=" after the service is completed" /> : null}
        {display.feeNotice ? <FeeNotice text={display.feeNotice} /> : null}
        {display.unavailableReason ? (
          <Text style={[styles.note, styles.unavailable]}>{display.unavailableReason}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.cardWrap}>
      <PriceLine display={display} size="card" fromPrefix={fromPrefix} ink={ink} />
      {/* Same (starting) variant as the price above, so it carries the same "From". */}
      {display.rp ? <RpPriceTag rp={display.rp} fromPrefix={fromPrefix} /> : null}
      {display.earnCoins ? <EarnCoinsRow coins={display.earnCoins} /> : null}
      {display.feeNotice ? <FeeNotice text={display.feeNotice} compact /> : null}
    </View>
  );
}

/** Mandatory fee disclosure (e.g. "Government fee at actuals"): never hidden. */
export const FeeNotice = memo(function FeeNotice({ text, compact = false }: { text: string; compact?: boolean }) {
  const { colors } = useServicesTheme();
  return (
    <Text style={[compact ? styles.cardNote : styles.note, { color: colors.muted }]} numberOfLines={compact ? 2 : undefined}>
      {text}
    </Text>
  );
});

export default memo(ServicePriceDisplay);

const styles = StyleSheet.create({
  // RP pill
  rpWrap: { marginTop: 4, maxWidth: '100%' },
  rpRow: {
    alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8,
  },
  rpText: { flexShrink: 1, fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rpTextMd: { fontSize: 15 },
  rpTextLg: { fontSize: 17 },
  rpNote: { fontSize: 11, marginTop: 2 },
  // price line
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 7, rowGap: 2 },
  priceRowEnd: { justifyContent: 'flex-end' },
  payable: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  payableVariant: { fontSize: 14, fontWeight: '800' },
  payableBig: { fontSize: 22, fontWeight: '800' },
  mrp: { fontSize: 12.5, fontWeight: '500', textDecorationLine: 'line-through' },
  mrpBig: { fontSize: 14 },
  offBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  offText: { fontSize: 11.5, fontWeight: '800' },
  // earn
  earnRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, alignSelf: 'flex-start' },
  earnText: { flexShrink: 1, fontSize: 12.5, fontWeight: '600' },
  // card
  cardWrap: { marginTop: 4 },
  cardNote: { fontSize: 11.5, marginTop: 3, lineHeight: 15 },
  // variant
  variantCol: { alignItems: 'flex-end', maxWidth: '46%' },
  // details
  detailsRp: { marginTop: 6 },
  note: { fontSize: 12, marginTop: 5, lineHeight: 16 },
  rpPanelSub: { fontSize: 12, marginTop: 3, lineHeight: 16 },
  unavailable: { color: '#B45309', fontWeight: '600' },
});

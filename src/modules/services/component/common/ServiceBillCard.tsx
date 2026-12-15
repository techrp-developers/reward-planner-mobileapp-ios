import React, { memo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Animated, { FadeIn, LinearTransition, ReduceMotion } from 'react-native-reanimated';

import { useServicesTheme } from '../../utils/useServicesTheme';
import { formatInr } from '../../utils/formatInr';
import RewardCoin from '../../../../assets/product/rewards.svg';
import { RpPriceTag } from './ServicePriceDisplay';
import ServiceCardPressable from './ServiceCardPressable';
import type { TaxBreakdown } from '../../types/ServiceBookingTypes';

type Row = { label: string; amount: number | null; negative?: boolean; accent?: boolean };

export type BillRewards = {
  /** Coins in the customer's wallet (server available_coins). */
  available: number;
  /** Most coins this order accepts now (server, already capped by balance). */
  maxEligible: number;
  /** Coins the server applied on the current preview. */
  selected: number;
  /** Rupee value of the applied coins (server reward_discount). */
  benefit: string | null;
  /** Server RP Price for this order (summary.rp.rp_price), shown while coins are off. */
  rpPrice: string | null;
  enabled: boolean;
  /** A fresh preview is loading after a toggle; amounts below are being refreshed. */
  refreshing?: boolean;
  disabled?: boolean;
  onToggle: (enabled: boolean) => void;
};

type Props = {
  title?: string;
  itemTotal: number;
  discount?: number;
  /** RP coins applied (count). */
  coinsUsed?: number;
  /** Rupee value of the applied coins from the server (reward_discount). Never derived from the count. */
  coinsValue?: number;
  total: number;
  /** RP coin redemption, offered only on Review & Pay when the server's wallet capability allows it. */
  rewards?: BillRewards | null;
  rpOffer?: { amount: string; coins: number; limitedByWallet: boolean } | null;
  refreshing?: boolean;
  /** RP coins this order may earn; shown only when the server says earning is enabled. */
  earnCoins?: number;
  /** Customer-safe reason coins can't be used right now (server text). */
  rewardsNote?: string | null;
  /** Server tax breakdown (fixed-price lines). Already inside the total: shown, never added. */
  taxBreakdown?: TaxBreakdown | null;
  /** "18" when every GST line shares one rate; otherwise the GST row has no rate. */
  gstRate?: string | null;
  feeNotices?: string[];
  footnote?: string | null;
  /** Label of the first row (cart/checkout: the regular price; placed orders: what was charged). */
  itemLabel?: string;
  /** The earned coins are already in the wallet (completed order), not still to come. */
  earnCredited?: boolean;
  /** Inside another card (order details): no card border, margin or header of its own. */
  embedded?: boolean;
  style?: StyleProp<ViewStyle>;
};

const money = (n: number) => formatInr(String(Number.isInteger(n) ? n : n.toFixed(2))) ?? `₹${n}`;
const isPositive = (v: string | null | undefined) => typeof v === 'string' && Number(v) > 0;
const billLayout = LinearTransition.duration(180).reduceMotion(ReduceMotion.System);
const billReveal = FadeIn.duration(180).reduceMotion(ReduceMotion.System);

/** Bill summary for the service journey. Every amount comes from the server preview. */
function ServiceBillCard({
  title = 'Bill Details', itemTotal, discount = 0, coinsUsed = 0, coinsValue = 0, total, rewards, earnCoins = 0,
  rewardsNote, rpOffer, refreshing = false, taxBreakdown, gstRate, feeNotices = [], footnote,
  itemLabel = 'Regular price', earnCredited = false, embedded = false, style,
}: Props) {
  const { colors, isDark } = useServicesTheme();
  const [taxExpanded, setTaxExpanded] = useState(false);
  const rewardInk = isDark ? '#FDB875' : '#9A430B';
  const updating = refreshing || rewards?.refreshing;
  const rows: Row[] = [{ label: itemLabel, amount: itemTotal }];
  if (discount > 0) rows.push({ label: 'Promotional discount', amount: discount, negative: true });
  if (!updating && (coinsUsed > 0 || coinsValue > 0)) {
    rows.push({
      label: coinsUsed > 0 && coinsValue > 0 ? `RP benefit (${coinsUsed} coins)` : coinsValue > 0 ? 'RP benefit' : `${coinsUsed} RP coins applied`,
      amount: coinsValue > 0 ? coinsValue : null,
      negative: true,
      accent: true,
    });
  }

  const taxRows: Array<[string, string]> = taxBreakdown
    ? ([
        ['Taxable value', taxBreakdown.taxable_amount],
        [gstRate ? `GST (${gstRate}%)` : 'GST', taxBreakdown.gst_amount],
        ['Government fees', taxBreakdown.govt_fee_amount],
        ['Follow-up fees', taxBreakdown.follow_up_fee_amount],
      ] as Array<[string, string]>).filter(([, v]) => isPositive(v) && formatInr(v))
    : [];

  return (
    <View style={embedded ? [styles.embedded, style] : [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {!embedded ? (
        <View style={styles.header}>
          <View style={[styles.headerIcon, { backgroundColor: colors.iconBg }]}>
            <MaterialIcons name="receipt-long" size={19} color={colors.primaryDark} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
        </View>
      ) : null}

      {rewards && (rewards.maxEligible > 0 || rewards.enabled) ? (
        <View style={[styles.rewards, { backgroundColor: rewards.enabled ? colors.iconBg : colors.surfaceAlt, borderColor: rewards.enabled ? colors.primary : colors.border }]} accessibilityLiveRegion="polite">
          <View style={styles.rewardsTop}>
            <View style={styles.rewardsHead}>
              <RewardCoin width={18} height={18} />
              <Text style={[styles.rewardsTitle, { color: colors.text }]}>Use RP coins</Text>
            </View>
            <Switch
              value={rewards.enabled}
              onValueChange={rewards.onToggle}
              disabled={updating || rewards.disabled}
              trackColor={{ true: colors.primary, false: colors.divider }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Use RP coins"
            />
          </View>
          <View style={styles.rewardsGrid}>
            <Stat label="Available" value={`${rewards.available} coins`} />
            <Stat label="Max eligible" value={`${rewards.maxEligible} coins`} />
            <Stat label="Selected" value={updating ? '—' : `${rewards.enabled ? rewards.selected : 0} coins`} />
          </View>
          {!updating && rewards.enabled && rewards.selected > 0 && rewards.benefit ? (
            <Text style={[styles.rewardsBenefit, { color: rewardInk }]}>RP benefit {rewards.benefit} applied</Text>
          ) : !updating && !rewards.enabled && rewards.rpPrice ? (
            <Text style={[styles.rewardsSub, { color: colors.muted }]}>
              Turn on to pay the RP Price <Text style={[styles.rewardsBenefit, { color: rewardInk }]}>{rewards.rpPrice}</Text>
            </Text>
          ) : null}
        </View>
      ) : rpOffer ? (
        <View style={[styles.rewards, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <RpPriceTag rp={rpOffer} size="md" showCondition={false} />
          <Text style={[styles.rewardsSub, { color: colors.muted }]}>
            Uses up to {rpOffer.coins} RP coins{rpOffer.limitedByWallet ? ' (limited by your wallet balance)' : ''}. Apply on Review & Pay.
          </Text>
        </View>
      ) : null}

      {rows.map(row => (
        <View key={row.label} style={styles.row}>
          <Text style={[styles.label, { color: colors.muted }]}>{row.label}</Text>
          {row.amount !== null ? (
            <Text style={[styles.value, { color: row.accent ? rewardInk : row.negative ? colors.success : colors.text }]}>
              {row.negative ? `− ${money(row.amount)}` : money(row.amount)}
            </Text>
          ) : null}
        </View>
      ))}

      {taxRows.length ? (
        <Animated.View layout={billLayout} style={[styles.taxBox, { borderColor: colors.divider }]}>
          <ServiceCardPressable
            style={styles.taxToggle}
            onPress={() => setTaxExpanded(expanded => !expanded)}
            accessibilityLabel="Included taxes and fees"
            accessibilityState={{ expanded: taxExpanded }}
          >
            <Text style={[styles.taxHead, { color: colors.muted }]}>Included taxes & fees</Text>
            <MaterialIcons name={taxExpanded ? 'expand-less' : 'expand-more'} size={18} color={colors.muted} />
          </ServiceCardPressable>
          {taxExpanded ? (
            <Animated.View entering={billReveal} style={styles.taxDetails}>
              <Text style={[styles.taxHead, { color: colors.muted }]}>Included in the final payable</Text>
              {taxRows.map(([label, value]) => (
                <View key={label} style={styles.taxRow}>
                  <Text style={[styles.taxLabel, { color: colors.muted }]}>{label}</Text>
                  <Text style={[styles.taxValue, { color: colors.text }]}>{formatInr(value)}</Text>
                </View>
              ))}
            </Animated.View>
          ) : null}
        </Animated.View>
      ) : null}

      <Animated.View layout={billLayout} style={[styles.totalRow, { backgroundColor: colors.primarySoft, borderColor: colors.border }]} accessibilityLiveRegion="polite">
        <Text style={[styles.totalLabel, { color: colors.text }]}>Final payable</Text>
        {updating ? (
          <View style={styles.updating}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.label, { color: colors.muted }]}>Updating</Text>
          </View>
        ) : (
          <Animated.View entering={billReveal} key={total} style={styles.totalAmount}>
            <Text style={[styles.totalValue, { color: colors.text }]}>{money(total)}</Text>
          </Animated.View>
        )}
      </Animated.View>

      {feeNotices.map(notice => (
        <View key={notice} style={styles.noticeRow}>
          <MaterialIcons name="info-outline" size={15} color="#B45309" />
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ))}

      {!updating && earnCoins > 0 ? (
        <View style={[styles.earnBox, { backgroundColor: isDark ? '#17352B' : '#EFFAF4' }]}>
          <RewardCoin width={16} height={16} />
          <View style={styles.earnBody}>
            <Text style={[styles.earnText, { color: isDark ? '#86EFAC' : '#16794A' }]}>
              {earnCredited ? `${earnCoins} RP Coins earned` : `Earn ${earnCoins} RP Coins`}
            </Text>
            <Text style={[styles.earnSub, { color: colors.muted }]}>
              {earnCredited ? 'Credited to your wallet' : 'Credited to your wallet after the service is completed'}
            </Text>
          </View>
        </View>
      ) : null}
      {rewardsNote ? <Text style={[styles.footnote, { color: colors.muted }]}>{rewardsNote}</Text> : null}
      {footnote ? <Text style={[styles.footnote, { color: colors.subtle }]}>{footnote}</Text> : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors } = useServicesTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

export default memo(ServiceBillCard);

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 9, borderRadius: 14, borderWidth: 1, padding: 11 },
  embedded: { marginTop: 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  headerIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', flex: 1 },
  rewards: { borderRadius: 10, borderWidth: 1, padding: 8, marginVertical: 5 },
  rewardsTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rewardsHead: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rewardsTitle: { fontSize: 14, fontWeight: '700' },
  rewardsGrid: { flexDirection: 'row', marginTop: 3, gap: 6 },
  stat: { flex: 1 },
  statLabel: { fontSize: 11.5 },
  statValue: { fontSize: 13, fontWeight: '700', marginTop: 1 },
  rewardsSub: { fontSize: 12.5, marginTop: 5 },
  rewardsBenefit: { fontSize: 12.5, fontWeight: '800', marginTop: 5 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  label: { fontSize: 13, flexShrink: 1 },
  value: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  taxBox: { marginTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
  taxToggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, minHeight: 38, borderRadius: 6 },
  taxDetails: { paddingBottom: 6 },
  taxHead: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  taxRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, gap: 8 },
  taxLabel: { fontSize: 12.5, flexShrink: 1 },
  taxValue: { fontSize: 12.5, fontWeight: '600' },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 11, borderWidth: 1 },
  totalLabel: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  totalAmount: { flexShrink: 1 },
  totalValue: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  updating: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noticeRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  noticeText: { flex: 1, color: '#B45309', fontSize: 12.5, lineHeight: 17 },
  earnBox: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7, padding: 8, borderRadius: 9 },
  earnBody: { flex: 1 },
  earnText: { fontSize: 13, fontWeight: '700' },
  earnSub: { fontSize: 11.5, marginTop: 1 },
  footnote: { fontSize: 12, marginTop: 6, lineHeight: 16 },
});

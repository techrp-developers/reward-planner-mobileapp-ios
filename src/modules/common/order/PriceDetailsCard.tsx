import React from "react";
import { View, Text, StyleSheet } from "react-native";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import { useAppTheme } from "../../../theme/ThemeContext";
import { useTranslation } from "react-i18next";

type Props = {
  itemTotal: number;
  deliveryFee: number;
  bagDiscount?: number;
  rewardDiscount: number;
  orderTotal: number;
  rewardEarned: number;
  rewardPotential?: number;
  isRewardCredited?: boolean;
  rewardRedeemed: number;
  paymentMethod: string;
  offerSavings?: number;
  variant?: 'product' | 'service';
  includedRows?: Array<{ label: string; value: string }>;
};

export default function PriceDetailsCard({
  itemTotal,
  deliveryFee,
  bagDiscount = 0,
  rewardDiscount,
  orderTotal,
  rewardEarned,
  rewardPotential = 0,
  isRewardCredited = false,
  rewardRedeemed,
  paymentMethod,
}: Props) {
  const { isDark, theme } = useAppTheme();
  const { t: tx } = useTranslation();

  const showEarnedBanner = isRewardCredited && rewardEarned > 0;
  const showPendingBanner = !isRewardCredited && rewardPotential > 0;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {/* Title */}
      <Text style={[styles.title, { color: theme.text }]}>{tx("products:order.priceDetails")}</Text>

      {/* Green reward earned banner */}
      {/* <View style={[styles.earnedBanner, { backgroundColor: isDark ? "#143524" : "#E7FBEF" }]}>
        <Text style={styles.earnedText}>
          {rewardEarned} Reward Coins Earned
        </Text>
      </View> */}

      {/* Green reward earned banner */}
      {showEarnedBanner ? (
        <View style={[styles.earnedBanner, { backgroundColor: isDark ? "#143524" : "#E7FBEF" }]}>
          <Text style={styles.earnedText}>
            {tx("products:order.coinsEarned", { count: rewardEarned })}
          </Text>
        </View>
      ) : showPendingBanner ? (
        <View style={[styles.earnedBanner, { backgroundColor: isDark ? "#2A2410" : "#FFF7E0" }]}>
          <Text style={[styles.earnedText, styles.pendingText]}>
            {tx("products:order.coinsOnDelivery", { count: rewardPotential })}
          </Text>
        </View>
      ) : null}

      {/* Price rows */}
      <Row label={tx("products:order.itemTotal")} value={`₹${itemTotal}`} />
      <Row label={tx("products:order.deliveryFee")} value={`₹${deliveryFee}`} />
      <Row
        label={tx("products:order.bagDiscount")}
        value={`-₹${bagDiscount}`}
        valueStyle={styles.negative}
      />
      <Row
        label={tx("products:order.rewardDiscount")}
        value={`-₹${rewardDiscount}`}
        valueStyle={styles.negative}
      />

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      {/* Order total */}
      <View style={styles.rowBetween}>
        <Text style={[styles.totalLabel, { color: theme.text }]}>{tx("products:order.orderTotal")}</Text>
        <Text style={[styles.totalValue, { color: theme.text }]}>₹{orderTotal}</Text>
      </View>

      {/* Payment method */}
      <View style={styles.rowBetween}>
        <Text style={[styles.paymentLabel, { color: theme.secondaryText }]}>{tx("products:order.paymentMethod")}</Text>
        <Text style={[styles.paymentValue, { color: theme.text }]}>{paymentMethod}</Text>
      </View>

      {/* Purple redeemed banner */}
      <View style={[styles.redeemedBanner, { backgroundColor: isDark ? "#2D2148" : "#F3E8FF" }]}>
        <MaterialIcons name="auto-awesome" size={18} color={theme.primary} />
        <Text style={styles.redeemedText}>
          {rewardRedeemed} Reward Coins Redeemed
        </Text>
        <MaterialIcons name="auto-awesome" size={18} color={theme.primary} />
      </View>
    </View>
  );
}

/* Row component */
function Row({ label, value, valueStyle }: any) {
  const { theme } = useAppTheme();

  return (
    <View style={styles.rowBetween}>
      <Text style={[styles.label, { color: theme.secondaryText }]}>{label}</Text>
      <Text style={[styles.value, { color: theme.text }, valueStyle]}>{value}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
    marginVertical: 12,
  },

  title: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 10,
  },

  earnedBanner: {
    backgroundColor: "#E7FBEF",
    borderRadius: 8,
    paddingVertical: 6,
    marginBottom: 12,
    alignItems: "center",
  },

  earnedText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#16A34A",
  },

  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 6,
  },

  label: {
    fontSize: 13,
    color: "#374151",
  },

  value: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "500",
  },

  negative: {
    color: "#16A34A",
    fontWeight: "600",
  },

  pendingText: {
    color: "#B45309",
  },

  divider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: 10,
  },

  totalLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },

  totalValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },

  paymentLabel: {
    fontSize: 13,
    color: "#6B7280",
  },

  paymentValue: {
    fontSize: 13,
    color: "#374151",
    fontWeight: "500",
  },

  redeemedBanner: {
    marginTop: 12,
    backgroundColor: "#F3E8FF",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },

  redeemedText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#6D28D9",
  },
});

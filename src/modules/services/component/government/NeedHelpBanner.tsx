import React from 'react';
import { Linking, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import type { HomeStackParamList } from '../../navigation/type';
import { useServiceSupport } from '../../utils/serviceSupport';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { SERVICE_RADIUS, SERVICE_SPACE, useCategoryTheme } from '../../theme/serviceTheme';

type ActionProps = { icon: string; label: string; background: string; color: string; onPress: () => void };

function ActionButton({ icon, label, background, color, onPress }: ActionProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.actionButton, { backgroundColor: background }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MaterialCommunityIcons name={icon} size={16} color={color} />
      <Text style={[styles.actionText, { color }]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

/**
 * Compact category help card on the category's tint. Contacts come from the
 * dashboard-approved support settings (category → default); with none approved
 * it offers the in-app help request. No "online" status is shown: there is no
 * live availability source.
 */
export default function NeedHelpBanner({ categoryId, categoryName }: { categoryId?: number; categoryName?: string | null }) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const support = useServiceSupport({ categoryId });
  const open = (url: string | null) => { if (url) Linking.openURL(url).catch(() => undefined); };
  const openHelp = () => navigation.navigate('HelpForm', { context: 'services' });
  const heading = support?.heading ?? (categoryName ? `Need help with ${categoryName}?` : 'Need Assistance?');

  return (
    <View style={[styles.container, { backgroundColor: theme.highlight, borderColor: theme.border }]}>
      <View style={styles.topRow}>
        <View style={[styles.iconBadge, { backgroundColor: theme.iconBg }]}>
          <MaterialCommunityIcons name="headset" size={22} color={theme.primary} />
        </View>

        <View style={styles.textCol}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{heading}</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>{support?.message ?? 'Quick guidance from our team'}</Text>
          {support?.workingHours ? <Text style={[styles.subtitle, { color: colors.muted }]}>{support.workingHours}</Text> : null}
        </View>
      </View>

      <View style={styles.buttonsRow}>
        {support?.callUrl ? (
          <ActionButton icon="phone" label={support.callDisplay ?? 'Call us'} background={theme.button} color={theme.buttonText} onPress={() => open(support.callUrl)} />
        ) : null}
        {support?.whatsappUrl ? (
          <ActionButton icon="whatsapp" label="Chat with us" background="#1A8D4C" color="#FFFFFF" onPress={() => open(support.whatsappUrl)} />
        ) : null}
        {support?.emailUrl && !(support.callUrl && support.whatsappUrl) ? (
          <ActionButton icon="email-outline" label="Email us" background={theme.button} color={theme.buttonText} onPress={() => open(support.emailUrl)} />
        ) : null}
        {!support ? (
          <ActionButton icon="lifebuoy" label="Ask our team" background={theme.button} color={theme.buttonText} onPress={openHelp} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 12,
    borderRadius: SERVICE_RADIUS.card,
    borderWidth: 1,
    marginHorizontal: SERVICE_SPACE.page,
    marginTop: 6,
    marginBottom: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12.5,
    marginTop: 2,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: SERVICE_RADIUS.button,
    paddingHorizontal: 10,
    gap: 6,
  },
  actionText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
  },
});

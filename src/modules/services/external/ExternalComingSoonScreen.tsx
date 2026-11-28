import { visualColors } from './tokens';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { HomeStackParamList } from '../navigation/type';
import { getExternalServiceProvider, getExternalServicesError, getProviders } from './api';
import { CARE, Page, PrimaryButton } from './shared';

type Props = NativeStackScreenProps<HomeStackParamList, 'ExternalComingSoon'>;

export default function ExternalComingSoonScreen({ navigation, route }: Props) {
  const providerName = route.params?.providerName || 'United Shine';
  const [checking, setChecking] = React.useState(false);
  const [availability, setAvailability] = React.useState(route.params?.availability || 'unavailable');

  const retry = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const providers = await getProviders();
      const provider = getExternalServiceProvider(providers);
      if (!provider || provider.isAcceptingEnquiries === false) {
        setAvailability('unavailable');
        return;
      }
      navigation.replace('ExternalCategories', { providerId: String(provider.id), providerName: provider.name || providerName });
    } catch (error) {
      const serviceError = getExternalServicesError(error);
      setAvailability(serviceError.status === 503 && serviceError.code === 'EXTERNAL_SERVICES_NOT_CONFIGURED' ? 'unavailable' : 'could-not-check');
    } finally {
      setChecking(false);
    }
  };

  return (
    <Page title="Cleaning & Restoration" back={() => navigation.popToTop()}>
      <View style={styles.content}>
        <View style={styles.art}><MaterialCommunityIcons name="shimmer" size={48} color={visualColors.c7B5B12} /></View>
        <Text accessibilityRole="header" style={styles.title}>
          {availability === 'unavailable' ? 'A little more care, coming soon' : 'We couldn’t check availability'}
        </Text>
        <Text style={styles.body}>
          {availability === 'unavailable'
            ? `${providerName} is preparing this service. Please check back soon.`
            : 'Please check your connection and try again.'}
        </Text>
        <View style={styles.action}>
          <PrimaryButton label="Try again" loading={checking} onPress={retry} />
        </View>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 40 },
  art: { width: 96, height: 96, borderRadius: 28, backgroundColor: CARE.accentSoft, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 24 },
  title: { color: CARE.text, fontSize: 24, lineHeight: 31, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
  body: { color: CARE.muted, fontSize: 16, lineHeight: 24, textAlign: 'center', marginBottom: 20 },
  action: { marginTop: 24 },
});

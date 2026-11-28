import { visualColors } from './tokens';
import React from 'react';
import {
  AccessibilityInfo,
  Animated,
  Clipboard,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { HomeStackParamList } from '../navigation/type';
import CategoryArtwork from './CategoryArtwork';
import { CARE, Page, PrimaryButton, styles as common } from './shared';
import { lightPalette } from './tokens';

type Props = NativeStackScreenProps<HomeStackParamList, 'ExternalConfirmation'>;

const TIMELINE = [
  { title: 'Enquiry received', detail: 'Your request is safely with us.' },
  { title: 'Our team contacts you', detail: 'We’ll confirm the next steps.' },
  { title: 'You receive a quotation', detail: 'Review it before deciding.' },
];

export default function ExternalConfirmationScreen({ navigation, route }: Props) {
  const { enquiryNo, serviceType, category } = route.params;
  const [copied, setCopied] = React.useState(false);
  const [reduceMotion, setReduceMotion] = React.useState<boolean | null>(null);
  const scale = React.useRef(new Animated.Value(0.94)).current;
  const ringScale = React.useRef(new Animated.Value(1)).current;
  const home = () => navigation.popToTop();

  React.useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);
    if (reduceMotion === null) return () => { active = false; subscription?.remove(); };
    if (!reduceMotion) {
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, damping: 16, stiffness: 150 }).start();
      Animated.sequence([Animated.timing(ringScale, { toValue: 1.08, duration: 200, useNativeDriver: true }), Animated.timing(ringScale, { toValue: 1, duration: 200, useNativeDriver: true })]).start();
    } else {
      scale.setValue(1);
      ringScale.setValue(1);
    }
    return () => { active = false; subscription?.remove(); };
  }, [reduceMotion, scale, ringScale]);

  const copyReference = () => {
    Clipboard.setString(enquiryNo);
    setCopied(true);
  };

  return (
    <Page title="Enquiry received" back={home} close>
      <ScrollView contentContainerStyle={[common.body, styles.content]}>
        <Animated.View style={[styles.successMark, { transform: [{ scale: ringScale }] }]}><Animated.View style={{ transform: [{ scale }] }}>
          <MaterialCommunityIcons name="check" size={40} color={lightPalette.ink} />
        </Animated.View></Animated.View>
        <Text accessibilityRole="header" style={styles.heading}>We’ve got it.</Text>
        <Text style={styles.subheading}>Your care request has been received. Our team will be in touch with you.</Text>
        <View style={styles.summary}>
          <CategoryArtwork item={category} size={56} />
          <View style={styles.summaryText}>
            <Text style={styles.category}>{serviceType.name} · {category.name}</Text>
          </View>
        </View>
        <View style={styles.referenceCard}>
          <View style={styles.referenceCopy}>
            <Text style={styles.referenceLabel}>YOUR ENQUIRY NUMBER</Text>
            <Text selectable style={styles.reference}>{enquiryNo}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={copied ? 'Enquiry number copied' : 'Copy enquiry number'} onPress={copyReference} style={styles.copy}>
            <MaterialCommunityIcons name={copied ? 'check' : 'content-copy'} size={19} color={CARE.text} />
            <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.nextTitle}>What happens next</Text>
        <View style={styles.timeline}>
          {TIMELINE.map((entry, index) => (
            <View key={entry.title} style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={[styles.timelineDot, index === 0 && styles.timelineDotActive]}>
                  {index === 0 && <MaterialCommunityIcons name="check" size={12} color={CARE.text} />}
                </View>
                {index < TIMELINE.length - 1 && <View style={styles.timelineLine} />}
              </View>
              <View style={styles.timelineCopy}>
                <Text style={styles.timelineTitle}>{entry.title}</Text>
                <Text style={common.muted}>{entry.detail}</Text>
              </View>
            </View>
          ))}
        </View>
        <PrimaryButton label="View my enquiries" onPress={() => navigation.navigate('MyEnquiries')} />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Done, return to Services" onPress={home} style={styles.done}>
          <Text style={styles.doneText}>Back to Services</Text>
        </TouchableOpacity>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 28, paddingBottom: 32 },
  successMark: { width: 76, height: 76, borderRadius: 38, backgroundColor: CARE.accentSoft, borderWidth: 8, borderColor: CARE.accent, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 18 },
  heading: { color: CARE.text, fontSize: 28, fontWeight: '700', lineHeight: 36, textAlign: 'center' },
  subheading: { color: CARE.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  summary: { flexDirection: 'row', alignItems: 'center', backgroundColor: CARE.accentSoft, borderRadius: 18, padding: 14, marginBottom: 14 },
  summaryText: { flex: 1, marginLeft: 12, gap: 4 },
  category: { color: CARE.text, fontSize: 15, fontWeight: '700' },
  referenceCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: CARE.border, borderRadius: 16, padding: 14 },
  referenceCopy: { flex: 1, gap: 5 },
  referenceLabel: { color: CARE.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.9 },
  reference: { color: CARE.text, fontSize: 17, fontWeight: '700' },
  copy: { minWidth: 68, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  copyText: { color: CARE.text, fontSize: 12, fontWeight: '600', marginTop: 2 },
  nextTitle: { color: CARE.text, fontSize: 18, fontWeight: '700', marginTop: 24, marginBottom: 14 },
  timeline: { marginBottom: 24 },
  timelineRow: { minHeight: 62, flexDirection: 'row' },
  timelineRail: { width: 30, alignItems: 'center' },
  timelineDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: visualColors.cB9B5AA, backgroundColor: visualColors.cFFFFFF, alignItems: 'center', justifyContent: 'center' },
  timelineDotActive: { backgroundColor: CARE.accent, borderColor: CARE.accent },
  timelineLine: { width: 1, flex: 1, minHeight: 36, backgroundColor: visualColors.cD8D4CA },
  timelineCopy: { flex: 1, paddingLeft: 10, paddingBottom: 10 },
  timelineTitle: { color: CARE.text, fontSize: 14, fontWeight: '700', marginBottom: 2 },
  done: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  doneText: { color: CARE.text, fontSize: 15, fontWeight: '700' },
});

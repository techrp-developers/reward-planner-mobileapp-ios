import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import type { ApplicantType, BookingApplicantProfile } from '../../types/ServiceBookingTypes';
import { relationshipLabel, type SomeoneElseInput } from '../../utils/bookingForm';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { useCategoryTheme } from '../../theme/serviceTheme';
import ServiceFormInput from '../common/ServiceFormInput';

/** Values typed for "Myself" only where the profile has none (the server ignores the rest). */
export type SelfFallback = { name: string; mobile: string; email: string };

type Props = {
  options: ApplicantType[];
  relationships: string[];
  self: BookingApplicantProfile;
  applicantType: ApplicantType;
  onApplicantTypeChange: (type: ApplicantType) => void;
  someoneElse: SomeoneElseInput;
  onSomeoneElseChange: (next: SomeoneElseInput) => void;
  selfFallback: SelfFallback;
  onSelfFallbackChange: (next: SelfFallback) => void;
  errors: Record<string, string>;
  onLayout?: (event: LayoutChangeEvent) => void;
  disabled?: boolean;
};

const OPTION_LABELS: Record<ApplicantType, { title: string; icon: string }> = {
  self: { title: 'Myself', icon: 'person' },
  someone_else: { title: 'Someone else', icon: 'group' },
};

/** Keyboard, capitalisation and autofill per kind of field. */
const NAME_INPUT = { autoCapitalize: 'words', autoComplete: 'name', textContentType: 'name' } as const;
const MOBILE_INPUT = { keyboardType: 'phone-pad', maxLength: 14, autoComplete: 'tel', textContentType: 'telephoneNumber' } as const;
const EMAIL_INPUT = { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email', textContentType: 'emailAddress', spellCheck: false } as const;

/** "Who is this service for?" — Myself (account details, read-only) or Someone else. */
function ApplicantSection({
  options,
  relationships,
  self,
  applicantType,
  onApplicantTypeChange,
  someoneElse,
  onSomeoneElseChange,
  selfFallback,
  onSelfFallbackChange,
  errors,
  onLayout,
  disabled,
}: Props) {
  const { colors, isDark } = useServicesTheme();
  // Accents follow the booking's category (Government orange, Tax berry, ...).
  const theme = useCategoryTheme();
  const inputSurface = isDark ? colors.surfaceAlt : '#FFFFFF';
  const neutralBorder = isDark ? colors.divider : '#E2E5EA';

  // Field ids match the error keys, so a failed save can focus the first bad field.
  const input = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    errorKey: string,
    extra: Partial<React.ComponentProps<typeof ServiceFormInput>> = {},
    required = true,
  ) => (
    <ServiceFormInput
      label={label}
      fieldId={errorKey}
      value={value}
      onChangeText={onChangeText}
      error={errors[errorKey]}
      required={required}
      disabled={disabled}
      autoCorrect={false}
      {...extra}
    />
  );

  const readOnlyRow = (icon: string, value: string | null, fallback: React.ReactNode) =>
    value ? (
      <View style={styles.readOnlyRow}>
        <MaterialIcons name={icon} size={18} color={theme.iconColor} />
        <Text style={[styles.readOnlyText, { color: colors.text }]}>{value}</Text>
      </View>
    ) : (
      fallback
    );

  return (
    <View onLayout={onLayout} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">Who is this service for?</Text>

      <View style={styles.optionRow}>
        {options.map(option => {
          const selected = applicantType === option;
          return (
            <TouchableOpacity
              key={option}
              disabled={disabled}
              onPress={() => onApplicantTypeChange(option)}
              style={[
                styles.option,
                selected
                  ? { borderColor: theme.primaryBorder, backgroundColor: theme.selectedBackground }
                  : { borderColor: neutralBorder, backgroundColor: inputSurface },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
            >
              <MaterialIcons name={OPTION_LABELS[option].icon} size={19} color={selected ? theme.iconColor : colors.muted} />
              <Text style={[styles.optionText, { color: selected ? theme.selectedText : colors.text }]}>{OPTION_LABELS[option].title}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {errors.applicant_type ? <Text style={styles.errorText}>{errors.applicant_type}</Text> : null}

      {applicantType === 'self' ? (
        <View style={[styles.selfBox, { backgroundColor: theme.sectionBackground, borderColor: theme.border }]}>
          <Text style={[styles.selfNote, { color: colors.muted }]}>From your account. Update these in your profile.</Text>
          {readOnlyRow('person-outline', self.name,
            input('Full name', selfFallback.name, text => onSelfFallbackChange({ ...selfFallback, name: text }), 'applicant.name', NAME_INPUT))}
          {readOnlyRow('phone-iphone', self.mobile,
            input('Mobile number', selfFallback.mobile, text => onSelfFallbackChange({ ...selfFallback, mobile: text }), 'applicant.mobile', MOBILE_INPUT))}
          {readOnlyRow('mail-outline', self.email,
            input('Email', selfFallback.email, text => onSelfFallbackChange({ ...selfFallback, email: text }), 'applicant.email', EMAIL_INPUT, false))}
        </View>
      ) : (
        <View>
          {input('Applicant full name', someoneElse.name, text => onSomeoneElseChange({ ...someoneElse, name: text }), 'applicant.name', { ...NAME_INPUT, placeholder: 'As on their documents' })}
          {input('Mobile number', someoneElse.mobile, text => onSomeoneElseChange({ ...someoneElse, mobile: text }), 'applicant.mobile', { ...MOBILE_INPUT, placeholder: '10-digit mobile' })}
          {input('Email', someoneElse.email, text => onSomeoneElseChange({ ...someoneElse, email: text }), 'applicant.email', { ...EMAIL_INPUT, placeholder: 'Optional' }, false)}
          <Text style={[styles.label, styles.relationshipLabel, { color: colors.text }]}>
            Relationship to you<Text style={styles.star}> *</Text>
          </Text>
          <View style={styles.chips}>
            {relationships.map(value => {
              const selected = someoneElse.relationship === value;
              return (
                <TouchableOpacity
                  key={value}
                  disabled={disabled}
                  onPress={() => onSomeoneElseChange({ ...someoneElse, relationship: value })}
                  style={[styles.chip, selected ? { borderColor: theme.primaryBorder, backgroundColor: theme.selectedBackground } : { borderColor: neutralBorder, backgroundColor: inputSurface }]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text style={[styles.chipText, { color: selected ? theme.selectedText : colors.text }, selected && styles.chipTextSelected]}>{relationshipLabel(value)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errors['applicant.relationship'] ? <Text style={styles.errorText}>{errors['applicant.relationship']}</Text> : null}
          <Text style={[styles.ownerNote, { color: colors.muted }]}>You stay the account holder for this booking.</Text>
        </View>
      )}
    </View>
  );
}

export default memo(ApplicantSection);

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, padding: 11 },
  heading: { fontSize: 14, fontWeight: '700' },
  optionRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 13,
    borderWidth: 1.4,
  },
  optionText: { flexShrink: 1, textAlign: 'center', fontSize: 14.5, fontWeight: '600' },
  selfBox: { marginTop: 10, borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  selfNote: { fontSize: 12 },
  readOnlyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 22 },
  readOnlyText: { flex: 1, fontSize: 14.5, fontWeight: '500' },
  label: { fontSize: 13.5, fontWeight: '600' },
  relationshipLabel: { marginTop: 14 },
  star: { color: '#E11D48', fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { maxWidth: '100%', borderWidth: 1.2, borderRadius: 22, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '500' },
  chipTextSelected: { fontWeight: '700' },
  errorText: { marginTop: 5, fontSize: 12, color: '#DC2626', fontWeight: '500' },
  ownerNote: { marginTop: 8, fontSize: 12 },
});

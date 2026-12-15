import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Pressable,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import LinearGradient from '../common/ServiceGradient';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import type { EnquiryField } from '../../types/ServiceTypes';

/** "Car Number" → "Enter car number"; labels that already start with "Enter" are kept as they are. */
export const placeholderFor = (label: string) => {
  const text = String(label || '').trim();
  return /^enter/i.test(text) ? text : `Enter ${text.toLowerCase()}`;
};
import { useServicesTheme } from '../../utils/useServicesTheme';
import ServiceFormInput, { FORM_INPUT_COLORS } from '../common/ServiceFormInput';

interface Props {
  title: string;
  description: string;
  fields: EnquiryField[];
  values: Record<string, string>;
  onChange: (fieldName: string, value: string) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
}

interface SelectState {
  open: boolean;
  field: EnquiryField | null;
}

type InputKind = 'name' | 'email' | 'phone' | 'number' | 'text';

/** What kind of value a field holds, from its type and (for plain text) its name. */
function inputKind(field: EnquiryField): InputKind {
  const type = String(field.field_type ?? 'text').toLowerCase();
  const name = String(field.field_name ?? '').toLowerCase();
  if (type === 'email' || /(^|_)e?mail($|_)/.test(name)) return 'email';
  if (type === 'phone' || type === 'mobile' || /(^|_)(phone|mobile|contact)(_?(no|number))?($|_)/.test(name)) return 'phone';
  if (type === 'number') return 'number';
  if (/(^|_)(full_?)?name($|_)/.test(name)) return 'name';
  return 'text';
}

const KIND_PROPS: Record<InputKind, Partial<React.ComponentProps<typeof ServiceFormInput>>> = {
  name: { autoCapitalize: 'words', autoCorrect: false, autoComplete: 'name', textContentType: 'name' },
  email: { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress', spellCheck: false },
  phone: { keyboardType: 'phone-pad', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'tel', textContentType: 'telephoneNumber', maxLength: 14 },
  number: { keyboardType: 'number-pad', autoCapitalize: 'none', autoCorrect: false },
  text: { autoCapitalize: 'sentences', autoCorrect: false },
};

const DynamicEnquiryForm: React.FC<Props> = ({
  title,
  description,
  fields,
  values,
  onChange,
  onSubmit,
  isSubmitting = false,
}) => {
  const { t: translateUi } = useTranslation('common');
  const [selectState, setSelectState] = useState<SelectState>({ open: false, field: null });
  const servicesTheme = useServicesTheme();
  const formSurface = servicesTheme.isDark ? '#000000' : '#FFFFFF';
  const inputSurface = servicesTheme.isDark ? servicesTheme.colors.surfaceAlt : FORM_INPUT_COLORS.background;
  const inputBorder = servicesTheme.isDark ? servicesTheme.colors.divider : FORM_INPUT_COLORS.border;

  const canSubmit =
    !isSubmitting &&
    fields
      .filter((f) => f.is_required === 1)
      .every((f) => !!String(values[f.field_name] ?? '').trim());

  const renderField = (field: EnquiryField, index: number) => {
    const value = values[field.field_name] ?? '';
    const isRequired = field.is_required === 1;
    const fieldType = String(field.field_type ?? 'text').toLowerCase();
    const key = `${field.field_name || 'field'}-${index}`;

    if (fieldType === 'select') {
      return (
        <View key={key} style={styles.field}>
          <Text style={[styles.label, { color: servicesTheme.isDark ? servicesTheme.colors.text : FORM_INPUT_COLORS.text }]}>
            {field.label}
            {isRequired && <Text style={styles.star}> *</Text>}
          </Text>
          <Pressable
            style={[styles.inputWrap, { backgroundColor: inputSurface, borderColor: inputBorder }]}
            onPress={() => {
              Keyboard.dismiss();
              setTimeout(() => setSelectState({ open: true, field }), 80);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Select ${field.label}`}
          >
            <Text style={[styles.inputText, { color: servicesTheme.colors.text }, !value && { color: servicesTheme.colors.subtle }]}>
              {value || `Select ${field.label}`}
            </Text>
            <View style={styles.rightIcon}>
              <MaterialIcons name="keyboard-arrow-down" size={22} color={servicesTheme.colors.muted} />
            </View>
          </Pressable>
        </View>
      );
    }

    const isTextarea = fieldType === 'textarea';
    const kind = inputKind(field);
    return (
      <ServiceFormInput
        key={key}
        fieldId={field.field_name || key}
        label={field.label}
        required={isRequired}
        disabled={isSubmitting}
        value={value}
        onChangeText={(t) => onChange(field.field_name, kind === 'number' ? t.replace(/[^0-9]/g, '') : t)}
        placeholder={placeholderFor(field.label)}
        multiline={isTextarea}
        {...(isTextarea ? { autoCapitalize: 'sentences' as const, autoCorrect: true } : KIND_PROPS[kind])}
      />
    );
  };

  return (
    <View style={[styles.card, { backgroundColor: formSurface, borderColor: servicesTheme.colors.border, shadowColor: servicesTheme.colors.shadow }]}>
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: servicesTheme.colors.iconBg }]}>
          <MaterialIcons name="chat-bubble-outline" size={18} color={servicesTheme.colors.primary} />
        </View>
        <View style={styles.headerTextCol}>
          <Text style={[styles.heading, { color: servicesTheme.colors.textStrong }]}>{title}</Text>
          <Text style={[styles.desc, { color: servicesTheme.colors.muted }]}>{description}</Text>
        </View>
      </View>

      {fields.map(renderField)}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onSubmit}
        disabled={!canSubmit}
        style={[styles.submitBtnShadow, !canSubmit && styles.submitBtnDisabled]}
      >
        <LinearGradient colors={servicesTheme.gradients.primary} style={styles.submitBtn}>
          {isSubmitting ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <Text style={styles.submitText}>{translateUi('common:actions.submit')}</Text>
          )}
        </LinearGradient>
      </TouchableOpacity>

      {/* ── Select dropdown modal ── */}
      <Modal
        visible={selectState.open}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setSelectState({ open: false, field: null })}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setSelectState({ open: false, field: null })}
        >
          <View style={[styles.modalCard, { backgroundColor: servicesTheme.colors.elevated }]}>
            {!!selectState.field?.label && (
              <Text style={[styles.modalTitle, { color: servicesTheme.colors.text, borderBottomColor: servicesTheme.colors.divider }]}>
                {selectState.field.label}
              </Text>
            )}
            <FlatList
              data={selectState.field?.options ?? []}
              keyExtractor={(item) => item}
              renderItem={({ item }) => {
                const isSelected = values[selectState.field?.field_name ?? ''] === item;
                return (
                  <Pressable
                    style={[styles.optionRow, { borderBottomColor: servicesTheme.colors.divider }]}
                    onPress={() => {
                      if (selectState.field) {
                        onChange(selectState.field.field_name, item);
                      }
                      setSelectState({ open: false, field: null });
                    }}
                  >
                    <Text style={[
                      styles.optionText,
                      { color: servicesTheme.colors.text },
                      isSelected && { color: servicesTheme.colors.primary, fontWeight: '600' },
                    ]}>
                      {item}
                    </Text>
                    {isSelected && (
                      <MaterialIcons name="check" size={16} color={servicesTheme.colors.primary} />
                    )}
                  </Pressable>
                );
              }}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
};

export default DynamicEnquiryForm;

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  headerIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3EFFF',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  headerTextCol: {
    flex: 1,
  },
  heading: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#1F2937',
  },
  desc: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    lineHeight: 16,
  },
  field: {
    marginTop: 14,
  },
  label: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '600',
    marginBottom: 7,
  },
  star: {
    color: FORM_INPUT_COLORS.required,
    fontWeight: '600',
  },
  inputWrap: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 50,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingRight: 44,
  },
  inputText: {
    fontSize: 15.5,
    padding: 0,
    margin: 0,
  },
  rightIcon: {
    position: 'absolute',
    right: 8,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    width: 34,
  },
  submitBtnShadow: {
    marginTop: 16,
    borderRadius: 10,
    shadowColor: '#5B47A3',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  submitBtn: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  submitText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  /* ── Modal ── */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.38)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 8,
    maxHeight: 380,
  },
  modalTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#202020',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F1F1',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F1F1',
  },
  optionText: {
    fontSize: 14,
    color: '#202020',
    flex: 1,
  },
  optionTextSelected: {
    color: '#8665FF',
    fontWeight: '600',
  },
});

import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputContentSizeChangeEventData,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useServicesTheme } from '../../utils/useServicesTheme';
import { useCategoryTheme } from '../../theme/serviceTheme';
import { useKeyboardForm } from './KeyboardAwareForm';

/** Field palette for light mode (dark mode uses the services theme surfaces). */
export const FORM_INPUT_COLORS = {
  background: '#FFFFFF',
  border: '#E2E5EA',
  text: '#171B27',
  placeholder: '#737B88',
  error: '#DC2626',
  required: '#E11D48',
} as const;

type Props = Omit<TextInputProps, 'style' | 'editable'> & {
  label: string;
  /** Registers the field with the surrounding KeyboardAwareForm (Next/Done order, focus on error). */
  fieldId?: string;
  error?: string | null;
  help?: string | null;
  required?: boolean;
  disabled?: boolean;
  /** Hide the visible label (it stays the accessibility label). */
  hideLabel?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

/**
 * The one text field of the Service Module's forms: label above, 50 dp input,
 * category-coloured focus (border, tint, cursor), red error below. Inside a
 * KeyboardAwareForm it keeps itself clear of the keyboard and moves to the next
 * field on "Next".
 */
function ServiceFormInput({
  label,
  fieldId,
  error,
  help,
  required = false,
  disabled = false,
  hideLabel = false,
  containerStyle,
  multiline,
  returnKeyType,
  onFocus,
  onBlur,
  onSubmitEditing,
  onContentSizeChange,
  accessibilityLabel,
  ...inputProps
}: Props) {
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  const form = useKeyboardForm();
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const containerRef = useRef<React.ElementRef<typeof View>>(null);
  const [focused, setFocused] = useState(false);
  const focusable = useRef(!disabled);
  focusable.current = !disabled;

  const register = form?.register;
  useEffect(() => {
    if (!register || !fieldId) return undefined;
    return register(fieldId, { input: inputRef, container: containerRef, isFocusable: () => focusable.current });
  }, [fieldId, register]);

  const palette = isDark
    ? { background: colors.surfaceAlt, border: colors.divider, text: colors.text, placeholder: colors.subtle }
    : FORM_INPUT_COLORS;
  const borderColor = error ? FORM_INPUT_COLORS.error : focused ? theme.primary : palette.border;
  const backgroundColor = focused ? theme.highlight : palette.background;
  const returnKey = multiline
    ? 'default'
    : returnKeyType ?? (form && fieldId && form.lastId === fieldId ? 'done' : 'next');

  return (
    <View ref={containerRef} collapsable={false} style={[styles.field, containerStyle]}>
      {hideLabel ? null : (
        <Text style={[styles.label, { color: palette.text }]}>
          {label}
          {required ? <Text style={styles.star}> *</Text> : null}
        </Text>
      )}
      <TextInput
        ref={inputRef}
        {...inputProps}
        editable={!disabled}
        multiline={multiline}
        placeholderTextColor={palette.placeholder}
        selectionColor={theme.primary}
        cursorColor={theme.primary}
        returnKeyType={returnKey}
        submitBehavior={multiline ? 'newline' : returnKey === 'next' ? 'submit' : 'blurAndSubmit'}
        textAlignVertical={multiline ? 'top' : 'center'}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled }}
        accessibilityHint={error || undefined}
        style={[
          styles.input,
          multiline ? styles.multiline : styles.singleLine,
          { borderColor, backgroundColor, color: palette.text },
          (focused || error) && styles.inputEmphasis,
          disabled && styles.disabled,
        ]}
        onFocus={event => {
          setFocused(true);
          form?.reveal(containerRef.current);
          onFocus?.(event);
        }}
        onBlur={event => {
          setFocused(false);
          form?.release(containerRef.current);
          onBlur?.(event);
        }}
        onSubmitEditing={event => {
          if (!multiline) {
            if (form && fieldId && returnKey === 'next') form.focusNext(fieldId);
            else Keyboard.dismiss();
          }
          onSubmitEditing?.(event);
        }}
        onContentSizeChange={(event: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => {
          // A growing multi-line answer keeps its last line above the keyboard.
          if (multiline && focused) form?.reveal(containerRef.current);
          onContentSizeChange?.(event);
        }}
      />
      {help ? <Text style={[styles.help, { color: colors.muted }]}>{help}</Text> : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>
      ) : null}
    </View>
  );
}

export default memo(ServiceFormInput);

const styles = StyleSheet.create({
  field: { marginTop: 14 },
  label: { fontSize: 13.5, fontWeight: '600', marginBottom: 7, lineHeight: 18 },
  star: { color: FORM_INPUT_COLORS.required, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15.5,
    margin: 0,
  },
  inputEmphasis: { borderWidth: 1.5, paddingHorizontal: 13.5 },
  singleLine: {
    minHeight: 50,
    paddingVertical: Platform.OS === 'ios' ? 0 : 4,
  },
  multiline: {
    minHeight: 110,
    maxHeight: 220,
    paddingTop: 12,
    paddingBottom: 12,
    lineHeight: 21,
  },
  disabled: { opacity: 0.6 },
  help: { marginTop: 6, fontSize: 12, lineHeight: 16 },
  error: { marginTop: 6, fontSize: 12.5, lineHeight: 17, color: FORM_INPUT_COLORS.error, fontWeight: '500' },
});

import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import { useServicesTheme } from '../../utils/useServicesTheme';
import { useCategoryTheme } from '../../theme/serviceTheme';

type Props = {
  /** 1 Details · 2 Review & Pay · 3 Documents */
  step: 1 | 2 | 3;
  /**
   * Show the Documents step. Leave false when the booking has no documents so
   * the journey never implies an upload that isn't needed.
   */
  showDocuments?: boolean;
  /** Called only for a step the caller has explicitly made safe to revisit. */
  onStepPress?: (step: 1 | 2 | 3) => void;
  canNavigateToStep?: (step: 1 | 2 | 3) => boolean;
};

const STEPS = ['Details', 'Review & Pay', 'Documents'] as const;
const DOT = 22;

/**
 * Booking journey progress: Details → Review & Pay → Documents (when applicable).
 * Sits fixed under the header, outside any scroll view, in the category's colour:
 * active = filled circle with its number, done = filled circle with a check and a
 * coloured connector, upcoming = grey outline.
 */
function BookingProgress({ step, showDocuments = true, onStepPress, canNavigateToStep }: Props) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = showDocuments && width / fontScale < 380;
  const steps = showDocuments ? STEPS : STEPS.slice(0, 2);
  const accent = theme.button;
  const upcoming = theme.isDark ? '#5B5B66' : '#C9CDD6';

  return (
    <View
      style={[styles.wrap, { backgroundColor: colors.surface, borderBottomColor: colors.divider }]}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${steps.length}: ${steps[step - 1] ?? ''}`}
    >
      {steps.map((label, index) => {
        const number = index + 1;
        const destinationStep = number as 1 | 2 | 3;
        const done = number < step;
        const active = number === step;
        const canNavigate = !active && Boolean(onStepPress)
          && (canNavigateToStep?.(destinationStep) ?? destinationStep < step);
        return (
          <React.Fragment key={label}>
            {index > 0 ? (
              <View style={[styles.line, stacked && styles.shortLine, { backgroundColor: number <= step ? accent : upcoming }]} />
            ) : null}
            <Pressable
              style={({ pressed }) => [styles.step, stacked && styles.stacked, pressed && canNavigate && styles.stepPressed]}
              disabled={!canNavigate}
              onPress={() => onStepPress?.(destinationStep)}
              hitSlop={{ top: 2, bottom: 2 }}
              accessibilityRole="button"
              accessibilityLabel={canNavigate ? `Go to step ${number}: ${label}` : `Step ${number}: ${label}`}
              accessibilityState={{ disabled: !canNavigate, selected: active }}
            >
              <View
                style={[
                  styles.dot,
                  done || active
                    ? { backgroundColor: accent, borderColor: accent }
                    : { borderColor: upcoming, backgroundColor: colors.surface },
                ]}
              >
                {done ? (
                  <MaterialIcons name="check" size={15} color={theme.buttonText} />
                ) : (
                  <Text
                    style={[styles.dotText, { color: active ? theme.buttonText : colors.muted }]}
                    allowFontScaling={false}
                  >
                    {number}
                  </Text>
                )}
              </View>
              <Text
                style={[
                  styles.label,
                  { color: active ? colors.text : done ? theme.accentText : colors.muted },
                  stacked && styles.stackedLabel,
                  active && styles.labelActive,
                ]}
                maxFontSizeMultiplier={1.3}
              >
                {label}
              </Text>
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}

export default memo(BookingProgress);

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 2,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minHeight: 44 },
  stepPressed: { opacity: 0.72 },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { fontSize: 11.5, fontWeight: '800' },
  shortLine: { flex: 0, width: 6, minWidth: 0 },
  stacked: { flexDirection: 'column', width: '30%', gap: 3 },
  label: { textAlign: 'center', fontSize: 12.5, fontWeight: '500', flexShrink: 1 },
  stackedLabel: { alignSelf: 'stretch', flexShrink: 0 },
  labelActive: { fontWeight: '800' },
  line: { flex: 1, minWidth: 10, height: 2, borderRadius: 1 },
});

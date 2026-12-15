import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import { useServicesTheme } from '../../utils/useServicesTheme';

/** Header "Help" action for ScreenHeader's right slot (44 pt target). */
function HeaderHelpButton({ onPress }: { onPress: () => void }) {
  const { colors, isDark } = useServicesTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.pill, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.75)' }]}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      accessibilityRole="button"
      accessibilityLabel="Get help"
    >
      <MaterialCommunityIcons name="chat-question-outline" size={18} color={colors.primary} />
      <Text style={[styles.label, { color: colors.primary }]}>Help</Text>
    </TouchableOpacity>
  );
}

export default memo(HeaderHelpButton);

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
  },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
});

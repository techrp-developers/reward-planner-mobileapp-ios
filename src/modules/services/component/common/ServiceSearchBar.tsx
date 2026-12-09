import React, { memo } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import { useServicesTheme } from '../../utils/useServicesTheme';
import { SERVICE_RADIUS, useCategoryTheme } from '../../theme/serviceTheme';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  onFocus?: () => void;
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Compact white search field (44 dp) with the theme accent on the icon and a clear action. */
function ServiceSearchBar({ value, onChangeText, placeholder, onFocus, onSubmitEditing, autoFocus, style }: Props) {
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: colors.surface, borderColor: isDark ? colors.border : theme.border },
        style,
      ]}
    >
      <MaterialCommunityIcons name="magnify" size={20} color={theme.primary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.text }]}
        returnKeyType="search"
        onFocus={onFocus}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        accessibilityLabel={placeholder}
        autoCorrect={false}
      />
      {value.length > 0 ? (
        <TouchableOpacity
          onPress={() => onChangeText('')}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <MaterialCommunityIcons name="close-circle" size={18} color={colors.subtle} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default memo(ServiceSearchBar);

const styles = StyleSheet.create({
  wrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: SERVICE_RADIUS.button,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
    textAlignVertical: 'center',
  },
});

import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

import { useServiceCartCount } from '../../hooks/useServiceCartCount';
import { useServicesTheme } from '../../utils/useServicesTheme';

/** Header cart icon with the existing services cart badge. */
function HeaderCartButton({ onPress }: { onPress: () => void }) {
  const { colors } = useServicesTheme();
  const count = useServiceCartCount();
  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={`Cart, ${count} item${count === 1 ? '' : 's'}`}
    >
      <MaterialIcons name="shopping-cart" size={24} color={colors.text} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

export default memo(HeaderCartButton);

const styles = StyleSheet.create({
  badge: {
    position: 'absolute', top: -6, right: -8, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: '#E11D48', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
});

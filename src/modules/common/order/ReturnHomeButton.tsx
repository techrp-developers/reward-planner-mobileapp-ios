import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { returnToModuleHome } from './returnToModuleHome';

export default function ReturnHomeButton() {
  const navigation = useNavigation();
  return (
    <TouchableOpacity accessibilityRole="button" onPress={() => returnToModuleHome(navigation)}>
      <Text style={{ color: '#111827', fontWeight: '700' }}>Home</Text>
    </TouchableOpacity>
  );
}

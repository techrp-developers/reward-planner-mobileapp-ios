import React from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

// Keep padding and child measurement on a Yoga View across native gradient implementations.
export default function ServiceGradient({
  children, style, colors, start, end, locations, useAngle, angle, angleCenter, ...viewProps
}: React.ComponentProps<typeof LinearGradient>) {
  const { borderRadius, borderTopLeftRadius, borderTopRightRadius, borderBottomLeftRadius, borderBottomRightRadius } =
    StyleSheet.flatten(style) ?? {};
  return (
    <View {...viewProps} style={style}>
      <LinearGradient
        pointerEvents="none"
        colors={colors}
        {...{ start, end, locations, useAngle, angle, angleCenter }}
        style={[StyleSheet.absoluteFill, { borderRadius, borderTopLeftRadius, borderTopRightRadius, borderBottomLeftRadius, borderBottomRightRadius }]}
      />
      {children}
    </View>
  );
}

import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useKeyboardVisibility } from '../../../bottombar/hooks/useKeyboardVisibility';

/**
 * Sticky service footers (Save & Continue, Pay Now, Enquire Now) step aside while
 * the keyboard is open, giving the form the typing space instead of floating a
 * button over the keyboard. On return they fade back in (instantly when the
 * system asks for reduced motion).
 */
export function useKeyboardHiddenFooter(enabled = true) {
  const { visible } = useKeyboardVisibility();
  const reducedMotion = useReducedMotion();
  const hidden = enabled && visible;
  const opacity = useRef(new Animated.Value(1)).current;
  const wasHidden = useRef(hidden);

  useEffect(() => {
    if (hidden) {
      opacity.stopAnimation();
      opacity.setValue(0);
    } else if (wasHidden.current) {
      if (reducedMotion) {
        opacity.setValue(1);
      } else {
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      }
    }
    wasHidden.current = hidden;
  }, [hidden, opacity, reducedMotion]);

  return { hidden, opacity };
}

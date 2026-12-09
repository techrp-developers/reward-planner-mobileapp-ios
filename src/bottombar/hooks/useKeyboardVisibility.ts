import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

export function useKeyboardVisibility() {
  const [visible, setVisible] = useState(false);
  const [height, setHeight] = useState(0);
  const [screenY, setScreenY] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) => {
      setVisible(true);
      setHeight(event.endCoordinates?.height ?? 0);
      setScreenY(event.endCoordinates?.screenY ?? 0);
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      setVisible(false);
      setHeight(0);
      setScreenY(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return { visible, height, screenY };
}

export default useKeyboardVisibility;

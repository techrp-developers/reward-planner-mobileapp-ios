import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useKeyboardVisibility } from '../../../../bottombar/hooks/useKeyboardVisibility';

/** Space kept between the bottom of a focused field (with its error) and the keyboard. */
export const KEYBOARD_CLEARANCE = 20;
/** Space kept above a field's label when it has to scroll down into view. */
const TOP_GAP = 12;
/** A bare TextInput (no ServiceFormInput container) still keeps its label and error line in view. */
const BARE_INPUT_LABEL_SPACE = 28;
const BARE_INPUT_ERROR_SPACE = 22;

type HostRef = React.ElementRef<typeof View> | React.ElementRef<typeof TextInput>;

type FieldEntry = {
  input: React.RefObject<React.ElementRef<typeof TextInput> | null>;
  container: React.RefObject<React.ElementRef<typeof View> | null>;
  isFocusable: () => boolean;
};

type FormContextValue = {
  register: (id: string, entry: FieldEntry) => () => void;
  /** Keeps this field (label → error) clear of the keyboard and the header; call on focus. */
  reveal: (node: HostRef | null) => void;
  release: (node: HostRef | null) => void;
  /** Moves focus to the next field down the form, or closes the keyboard after the last one. */
  focusNext: (id: string) => void;
  /** Id of the last focusable field in layout order (its return key reads "Done"). */
  lastId: string | null;
};

const KeyboardFormContext = createContext<FormContextValue | null>(null);

/** The surrounding KeyboardAwareForm, if any (inputs also work without one). */
export const useKeyboardForm = () => useContext(KeyboardFormContext);

export type KeyboardAwareFormHandle = {
  /** Scrolls so that content offset `y` sits at the top of the form. */
  scrollTo: (y: number, animated?: boolean) => void;
  /** Focuses a registered field and scrolls it into view; false when no such editable field. */
  focusField: (id: string) => boolean;
};

type Props = Omit<ScrollViewProps, 'contentContainerStyle'> & {
  /** Layout of the form content (padding, gap…). Leave paddingBottom to `footerInset`. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Room for the sticky footer while the keyboard is closed (the footer hides while it's open). */
  footerInset?: number;
  children: React.ReactNode;
};

type Box = { y: number; height: number };

const measureIn = (node: HostRef | null | undefined, ancestor: HostRef | null | undefined) =>
  new Promise<Box | null>(resolve => {
    if (!node || !ancestor || typeof node.measureLayout !== 'function') {
      resolve(null);
      return;
    }
    try {
      node.measureLayout(
        ancestor as never,
        (_x: number, y: number, _w: number, height: number) => resolve({ y, height }),
        () => resolve(null),
      );
    } catch {
      resolve(null);
    }
  });

/**
 * The Service Module's one keyboard strategy for forms.
 *
 * It measures how much of the form the keyboard actually covers instead of
 * assuming: on Android the window may or may not resize (adjustResize vs. the
 * edge-to-edge behaviour of newer targets), so the covered part is the keyboard
 * height minus however much the form itself shrank; on iOS it is where the
 * keyboard's top edge falls inside the form. Only that overlap (plus a small
 * clearance) is added as bottom space, and only while the keyboard is open, so
 * nothing is compensated twice and no white gap is left behind. The focused
 * field is scrolled just far enough to keep its label, input and error visible.
 */
const KeyboardAwareForm = forwardRef<KeyboardAwareFormHandle, Props>(function KeyboardAwareForm(
  { contentContainerStyle, footerInset = 0, children, onScroll, onLayout, onContentSizeChange, ...rest },
  ref,
) {
  const keyboard = useKeyboardVisibility();
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<React.ElementRef<typeof View>>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const closedHeight = useRef(0);
  const closedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (closedTimer.current) clearTimeout(closedTimer.current);
  }, []);
  const [height, setHeight] = useState(0);
  const [overlap, setOverlap] = useState(0);
  const overlapRef = useRef(0);
  const footerInsetRef = useRef(footerInset);
  footerInsetRef.current = footerInset;
  const keyboardRef = useRef(keyboard);
  keyboardRef.current = keyboard;

  const entries = useRef(new Map<string, FieldEntry>());
  const target = useRef<{ node: HostRef; bare: boolean } | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);

  // ── How much of the form the keyboard covers ─────────────────────────────
  useEffect(() => {
    if (!keyboard.visible) {
      overlapRef.current = 0;
      setOverlap(0);
      return;
    }
    if (Platform.OS === 'ios') {
      const node = scrollRef.current as unknown as HostRef | null;
      node?.measureInWindow?.((_x, y, _w, h) => {
        const covered = Math.max(0, Math.round(y + h - keyboard.screenY));
        overlapRef.current = covered;
        setOverlap(covered);
      });
      return;
    }
    const shrunk = Math.max(0, closedHeight.current - height);
    const covered = Math.max(0, keyboard.height - shrunk);
    overlapRef.current = covered;
    setOverlap(covered);
  }, [height, keyboard.height, keyboard.screenY, keyboard.visible]);

  // ── Scrolling a field into view ─────────────────────────────────────────
  const runReveal = useCallback(async () => {
    const current = target.current;
    if (!current) return;
    const box = await measureIn(current.node, contentRef.current);
    if (!box || target.current !== current) return;
    const top = box.y - TOP_GAP - (current.bare ? BARE_INPUT_LABEL_SPACE : 0);
    const bottom = box.y + box.height + (current.bare ? BARE_INPUT_ERROR_SPACE : 0);
    const obstruction = keyboardRef.current.visible ? overlapRef.current + KEYBOARD_CLEARANCE : footerInsetRef.current;
    const visible = viewportHeight.current - obstruction;
    if (visible <= 0) return;
    const y = scrollY.current;
    let next = y;
    if (bottom > y + visible) next = Math.min(top, bottom - visible);
    else if (top < y) next = top;
    if (Math.abs(next - y) > 1) scrollRef.current?.scrollTo({ y: Math.max(0, next), animated: true });
  }, []);

  const frame = useRef<number | null>(null);
  const scheduleReveal = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      runReveal().catch(() => undefined);
    });
  }, [runReveal]);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  // Re-check once the keyboard has opened and the form has settled at its new size.
  useEffect(() => {
    if (!keyboard.visible) return;
    if (!target.current) {
      // A plain TextInput in the form (not a ServiceFormInput) still gets revealed.
      const focused = TextInput.State.currentlyFocusedInput?.() as HostRef | null | undefined;
      if (focused) target.current = { node: focused, bare: true };
    }
    if (target.current) scheduleReveal();
  }, [height, keyboard.height, keyboard.visible, overlap, scheduleReveal]);

  // ── Field order (Next / Done) ───────────────────────────────────────────
  const orderFrame = useRef<number | null>(null);
  const measureOrder = useCallback(async () => {
    const list = [...entries.current.entries()].filter(([, entry]) => entry.isFocusable());
    const boxes = await Promise.all(list.map(([, entry]) => measureIn(entry.container.current, contentRef.current)));
    return list
      .map(([id], index) => ({ id, box: boxes[index] }))
      .filter((item): item is { id: string; box: Box } => Boolean(item.box))
      .sort((a, b) => a.box.y - b.box.y)
      .map(item => item.id);
  }, []);
  const refreshOrder = useCallback(() => {
    if (orderFrame.current !== null) cancelAnimationFrame(orderFrame.current);
    orderFrame.current = requestAnimationFrame(() => {
      orderFrame.current = null;
      measureOrder()
        .then(order => setLastId(order.length ? order[order.length - 1] : null))
        .catch(() => undefined);
    });
  }, [measureOrder]);
  useEffect(() => () => {
    if (orderFrame.current !== null) cancelAnimationFrame(orderFrame.current);
  }, []);

  // Stable callbacks, so fields don't re-register whenever lastId changes.
  const actions = useMemo<Omit<FormContextValue, 'lastId'>>(() => ({
    register: (id, entry) => {
      entries.current.set(id, entry);
      refreshOrder();
      return () => {
        if (entries.current.get(id) === entry) entries.current.delete(id);
        refreshOrder();
      };
    },
    reveal: node => {
      if (!node) return;
      target.current = { node, bare: false };
      scheduleReveal();
    },
    release: node => {
      if (target.current?.node === node) target.current = null;
    },
    focusNext: id => {
      measureOrder()
        .then(order => {
          const index = order.indexOf(id);
          const nextId = index >= 0 ? order[index + 1] : undefined;
          const next = nextId ? entries.current.get(nextId)?.input.current : null;
          if (next) next.focus();
          else Keyboard.dismiss();
        })
        .catch(() => Keyboard.dismiss());
    },
  }), [measureOrder, refreshOrder, scheduleReveal]);
  const context = useMemo<FormContextValue>(() => ({ ...actions, lastId }), [actions, lastId]);

  useImperativeHandle(ref, () => ({
    scrollTo: (y, animated = true) => {
      scrollRef.current?.scrollTo({ y: Math.max(0, y), animated });
    },
    focusField: id => {
      const entry = entries.current.get(id);
      const input = entry?.input.current;
      if (!entry || !input || !entry.isFocusable()) return false;
      if (entry.container.current) target.current = { node: entry.container.current, bare: false };
      input.focus();
      scheduleReveal();
      return true;
    },
  }), [scheduleReveal]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
    onScroll?.(event);
  }, [onScroll]);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    viewportHeight.current = next;
    // The keyboard-closed height is the reference for how much the window resized.
    // On Android the resize can be laid out just before keyboardDidShow arrives, so
    // a shrink is only accepted as the new closed height once no keyboard followed it.
    if (closedTimer.current) clearTimeout(closedTimer.current);
    closedTimer.current = null;
    if (keyboardRef.current.visible) {
      if (!closedHeight.current) closedHeight.current = next;
    } else if (next >= closedHeight.current) {
      closedHeight.current = next;
    } else {
      closedTimer.current = setTimeout(() => {
        closedTimer.current = null;
        if (!keyboardRef.current.visible && viewportHeight.current === next) closedHeight.current = next;
      }, 400);
    }
    setHeight(next);
    onLayout?.(event);
  }, [onLayout]);

  const handleContentSizeChange = useCallback((w: number, h: number) => {
    refreshOrder();
    onContentSizeChange?.(w, h);
  }, [onContentSizeChange, refreshOrder]);

  const paddingBottom = keyboard.visible ? overlap + KEYBOARD_CLEARANCE : footerInset;

  return (
    <KeyboardFormContext.Provider value={context}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets={false}
        scrollEventThrottle={16}
        {...rest}
        onScroll={handleScroll}
        onLayout={handleLayout}
        onContentSizeChange={handleContentSizeChange}
        contentContainerStyle={{ paddingBottom }}
      >
        <View ref={contentRef} style={contentContainerStyle} collapsable={false}>
          {children}
        </View>
      </ScrollView>
    </KeyboardFormContext.Provider>
  );
});

export default KeyboardAwareForm;

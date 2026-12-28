import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { theme } from '@/constants/design-system';

const SLOT_GAP = 10;
const INITIAL_CONTENT_HEIGHT = 98;
const INITIAL_SLOT = INITIAL_CONTENT_HEIGHT + SLOT_GAP;
const SETTLE = {
  duration: 400,
  dampingRatio: 1,
  reduceMotion: ReduceMotion.System,
} as const;
const PICKUP = {
  duration: 200,
  dampingRatio: 0.82,
  reduceMotion: ReduceMotion.System,
} as const;
const DROP = {
  duration: 240,
  dampingRatio: 0.92,
  reduceMotion: ReduceMotion.System,
} as const;
const CLICK = {
  duration: 180,
  dampingRatio: 0.62,
  reduceMotion: ReduceMotion.System,
} as const;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export type ReorderScroller = {
  scrollTo: (options: { y?: number; animated?: boolean }) => void;
};

type ScrollMetrics = {
  y: number;
  max: number;
};

type Props<T> = {
  items: readonly T[];
  keyExtractor: (item: T) => string;
  labelExtractor: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  onPress?: (item: T) => void;
  onReorder: (keys: string[]) => void;
  scrollRef: RefObject<ReorderScroller | null>;
  scrollMetrics: RefObject<ScrollMetrics>;
  draggingRef: RefObject<boolean>;
  onDraggingChange: (dragging: boolean) => void;
  edgeTop: number;
  edgeBottom: number;
};

function shiftPositions(
  map: Record<string, number>,
  id: string,
  nextIndex: number
) {
  'worklet';
  const current = map[id];
  if (current === undefined || current === nextIndex) return map;
  const next = { ...map };
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!key || key === id) continue;
    const position = next[key];
    if (position === undefined) continue;
    if (current < nextIndex && position > current && position <= nextIndex) {
      next[key] = position - 1;
    } else if (
      current > nextIndex &&
      position < current &&
      position >= nextIndex
    ) {
      next[key] = position + 1;
    }
  }
  next[id] = nextIndex;
  return next;
}

function orderedKeys(map: Record<string, number>) {
  'worklet';
  return Object.keys(map).sort((a, b) => (map[a] ?? 0) - (map[b] ?? 0));
}

export function ReorderableList<T>({
  items,
  keyExtractor,
  labelExtractor,
  renderItem,
  onPress,
  onReorder,
  scrollRef,
  scrollMetrics,
  draggingRef,
  onDraggingChange,
  edgeTop,
  edgeBottom,
}: Props<T>) {
  const positions = useSharedValue<Record<string, number>>(
    Object.fromEntries(items.map((item, index) => [keyExtractor(item), index]))
  );
  const count = useSharedValue(items.length);
  const itemHeight = useSharedValue(INITIAL_SLOT);
  const scrollShift = useSharedValue(0);
  const activeId = useSharedValue<string | null>(null);
  const edgeTopSv = useSharedValue(edgeTop);
  const edgeBottomSv = useSharedValue(edgeBottom);
  const [contentHeight, setContentHeight] = useState(INITIAL_CONTENT_HEIGHT);
  const contentHeightRef = useRef(INITIAL_CONTENT_HEIGHT);
  const rafRef = useRef<number | null>(null);
  const dirRef = useRef(0);
  const onReorderRef = useRef(onReorder);
  const onDraggingChangeRef = useRef(onDraggingChange);
  onReorderRef.current = onReorder;
  onDraggingChangeRef.current = onDraggingChange;

  const slot = contentHeight + SLOT_GAP;
  const signature = items.map(keyExtractor).join('\u0000');

  const reportHeight = useCallback((next: number) => {
    const rounded = Math.ceil(next);
    if (rounded <= contentHeightRef.current) return;
    contentHeightRef.current = rounded;
    setContentHeight(rounded);
  }, []);

  const stopAutoScroll = useCallback(() => {
    dirRef.current = 0;
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stepAutoScroll = useCallback(() => {
    const dir = dirRef.current;
    if (dir === 0) {
      rafRef.current = null;
      return;
    }
    const metrics = scrollMetrics.current;
    const next = Math.min(metrics.max, Math.max(0, metrics.y + dir * 8));
    const applied = next - metrics.y;
    if (applied !== 0) {
      metrics.y = next;
      scrollRef.current?.scrollTo({ y: next, animated: false });
      scrollShift.set((value) => value + applied);
    }
    rafRef.current = requestAnimationFrame(stepAutoScroll);
  }, [scrollMetrics, scrollRef, scrollShift]);

  const setAutoScroll = useCallback(
    (dir: number) => {
      if (dir === dirRef.current) return;
      dirRef.current = dir;
      if (dir === 0) {
        stopAutoScroll();
        return;
      }
      if (rafRef.current == null) {
        rafRef.current = requestAnimationFrame(stepAutoScroll);
      }
    },
    [stepAutoScroll, stopAutoScroll]
  );

  const setAutoScrollRef = useRef(setAutoScroll);
  setAutoScrollRef.current = setAutoScroll;
  const setAutoScrollStable = useCallback((dir: number) => {
    setAutoScrollRef.current(dir);
  }, []);

  const beginDrag = useCallback(() => {
    draggingRef.current = true;
    onDraggingChangeRef.current(true);
    const y = scrollMetrics.current.y;
    scrollRef.current?.scrollTo({ y, animated: false });
  }, [draggingRef, scrollMetrics, scrollRef]);

  const finishDrag = useCallback(
    (keys: string[]) => {
      stopAutoScroll();
      draggingRef.current = false;
      onDraggingChangeRef.current(false);
      onReorderRef.current(keys);
    },
    [draggingRef, stopAutoScroll]
  );

  useEffect(() => {
    edgeTopSv.set(edgeTop);
    edgeBottomSv.set(edgeBottom);
  }, [edgeTop, edgeBottom, edgeTopSv, edgeBottomSv]);

  useEffect(() => {
    itemHeight.set(slot);
  }, [itemHeight, slot]);

  useEffect(() => {
    const ids = signature.length === 0 ? [] : signature.split('\u0000');
    count.set(ids.length);
    if (activeId.get()) return;
    const next: Record<string, number> = {};
    ids.forEach((id, index) => {
      next[id] = index;
    });
    positions.set(next);
  }, [activeId, count, positions, signature]);

  useEffect(() => stopAutoScroll, [stopAutoScroll]);

  const draggable = items.length > 1;

  return (
    <View style={{ height: items.length * slot, overflow: 'visible' }}>
      {items.map((item, index) => {
        const id = keyExtractor(item);
        return (
          <SortableRow
            key={id}
            id={id}
            item={item}
            index={index}
            label={labelExtractor(item)}
            slot={slot}
            draggable={draggable}
            positions={positions}
            count={count}
            itemHeight={itemHeight}
            scrollShift={scrollShift}
            activeId={activeId}
            edgeTop={edgeTopSv}
            edgeBottom={edgeBottomSv}
            onMeasure={reportHeight}
            onDragStart={beginDrag}
            onDrop={finishDrag}
            onPress={onPress}
            onAutoScroll={setAutoScrollStable}
            renderItem={renderItem}
          />
        );
      })}
    </View>
  );
}

type RowProps<T> = {
  id: string;
  item: T;
  index: number;
  label: string;
  slot: number;
  draggable: boolean;
  positions: SharedValue<Record<string, number>>;
  count: SharedValue<number>;
  itemHeight: SharedValue<number>;
  scrollShift: SharedValue<number>;
  activeId: SharedValue<string | null>;
  edgeTop: SharedValue<number>;
  edgeBottom: SharedValue<number>;
  onMeasure: (height: number) => void;
  onDragStart: () => void;
  onDrop: (keys: string[]) => void;
  onPress?: (item: T) => void;
  onAutoScroll: (dir: number) => void;
  renderItem: (item: T) => ReactNode;
};

function SortableRow<T>({
  id,
  item,
  index,
  label,
  slot,
  draggable,
  positions,
  count,
  itemHeight,
  scrollShift,
  activeId,
  edgeTop,
  edgeBottom,
  onMeasure,
  onDragStart,
  onDrop,
  onPress,
  onAutoScroll,
  renderItem,
}: RowProps<T>) {
  const top = useSharedValue(index * INITIAL_SLOT);
  const fingerY = useSharedValue(index * INITIAL_SLOT);
  const origin = useSharedValue(0);
  const baseline = useSharedValue(0);
  const translation = useSharedValue(0);
  const tracking = useSharedValue(false);
  const lifted = useSharedValue(false);
  const dragToken = useSharedValue(0);
  const edge = useSharedValue(0);
  const raised = useSharedValue(0);
  const onPressRef = useRef(onPress);
  const itemRef = useRef(item);
  onPressRef.current = onPress;
  itemRef.current = item;
  const openItem = useCallback(() => {
    onPressRef.current?.(itemRef.current);
  }, []);

  useAnimatedReaction(
    () => (positions.get()[id] ?? index) * itemHeight.get(),
    (next, previous) => {
      if (lifted.get()) return;
      if (previous == null) {
        top.set(next);
        return;
      }
      if (next !== previous) {
        top.set(withSpring(next, SETTLE));
      }
    }
  );

  useAnimatedReaction(
    () => {
      if (!tracking.get()) return null;
      const height = itemHeight.get();
      if (height <= 0) return null;
      const y =
        origin.get() +
        (translation.get() - baseline.get()) +
        scrollShift.get();
      const max = Math.max(0, (count.get() - 1) * height);
      return Math.min(max, Math.max(0, y));
    },
    (y) => {
      if (y == null) return;
      fingerY.set(y);
      const height = itemHeight.get();
      if (height <= 0) return;
      const last = Math.max(0, count.get() - 1);
      const nextIndex = Math.min(last, Math.max(0, Math.round(y / height)));
      const current = positions.get()[id];
      if (current === nextIndex) return;
      positions.set(shiftPositions(positions.get(), id, nextIndex));
    }
  );

  const gesture = useMemo(() => {
    const tap = Gesture.Tap()
      .maxDuration(240)
      .maxDistance(14)
      .onEnd((_event, success) => {
        if (success) scheduleOnRN(openItem);
      });
    if (!draggable) return tap;

    const pan = Gesture.Pan()
      .activateAfterLongPress(280)
      .shouldCancelWhenOutside(false)
      .maxPointers(1)
      .onStart((event) => {
        cancelAnimation(fingerY);
        cancelAnimation(raised);
        dragToken.set(dragToken.get() + 1);
        const start = (positions.get()[id] ?? 0) * itemHeight.get();
        origin.set(start);
        baseline.set(event.translationY);
        translation.set(event.translationY);
        fingerY.set(start);
        scrollShift.set(0);
        edge.set(0);
        tracking.set(true);
        lifted.set(true);
        activeId.set(id);
        raised.set(withSpring(1, PICKUP));
        scheduleOnRN(onDragStart);
      })
      .onUpdate((event) => {
        translation.set(event.translationY);
        let nextEdge = 0;
        if (event.absoluteY < edgeTop.get()) nextEdge = -1;
        else if (event.absoluteY > edgeBottom.get()) nextEdge = 1;
        if (nextEdge !== edge.get()) {
          edge.set(nextEdge);
          scheduleOnRN(onAutoScroll, nextEdge);
        }
      })
      .onFinalize((event) => {
        if (!tracking.get()) return;
        tracking.set(false);
        edge.set(0);
        activeId.set(null);
        scheduleOnRN(onAutoScroll, 0);
        const token = dragToken.get();
        const dest = (positions.get()[id] ?? 0) * itemHeight.get();
        top.set(dest);
        scheduleOnRN(onDrop, orderedKeys(positions.get()));
        fingerY.set(
          withSpring(
            dest,
            { ...DROP, velocity: event.velocityY },
            (finished) => {
              if (!finished || dragToken.get() !== token) return;
              raised.set(
                withSequence(
                  withTiming(-0.8, {
                    duration: 80,
                    easing: EASE_OUT,
                    reduceMotion: ReduceMotion.System,
                  }),
                  withSpring(0, CLICK, (done) => {
                    if (!done || dragToken.get() !== token) return;
                    lifted.set(false);
                  })
                )
              );
            }
          )
        );
      });

    return Gesture.Exclusive(pan, tap);
  }, [
    activeId,
    baseline,
    dragToken,
    draggable,
    edge,
    edgeBottom,
    edgeTop,
    fingerY,
    id,
    itemHeight,
    lifted,
    onAutoScroll,
    onDragStart,
    onDrop,
    openItem,
    origin,
    positions,
    raised,
    scrollShift,
    top,
    tracking,
    translation,
  ]);

  const moveStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lifted.get() ? fingerY.get() : top.get() }],
    zIndex: lifted.get() ? 2 : 0,
    elevation: lifted.get() ? 12 : 0,
  }));

  const liftStyle = useAnimatedStyle(() => {
    const amount = raised.get();
    return {
      shadowOpacity: Math.max(0, amount) * 0.34,
      transform: [
        { translateY: amount * -10 },
        { scale: 1 + amount * 0.045 },
      ],
    };
  });

  return (
    <Animated.View style={[styles.slot, { height: slot }, moveStyle]}>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole={draggable ? 'adjustable' : 'button'}
          accessibilityLabel={label}
          accessibilityHint={
            draggable
              ? 'Long press and drag to reorder. Double tap to open.'
              : undefined
          }
          accessibilityActions={
            draggable
              ? [
                  { name: 'decrement', label: 'Move up' },
                  { name: 'increment', label: 'Move down' },
                  { name: 'activate', label: 'Open' },
                ]
              : [{ name: 'activate', label: 'Open' }]
          }
          onAccessibilityAction={(event) => {
            const name = event.nativeEvent.actionName;
            if (name === 'activate') {
              openItem();
              return;
            }
            const delta =
              name === 'decrement' ? -1 : name === 'increment' ? 1 : 0;
            if (delta === 0) return;
            const keys = Object.entries(positions.get())
              .sort((a, b) => a[1] - b[1])
              .map(([key]) => key);
            const from = keys.indexOf(id);
            const to = Math.min(keys.length - 1, Math.max(0, from + delta));
            if (from < 0 || to === from) return;
            const next = keys.slice();
            const moved = next.splice(from, 1)[0];
            if (!moved) return;
            next.splice(to, 0, moved);
            onDrop(next);
          }}
          collapsable={false}>
          <Animated.View style={[styles.lift, liftStyle]}>
            <View
              onLayout={(event) => onMeasure(event.nativeEvent.layout.height)}>
              {renderItem(item)}
            </View>
          </Animated.View>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'visible',
  },
  lift: {
    borderRadius: 14,
    backgroundColor: theme.color.card,
    ...theme.presets.shadow.float,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
  },
});

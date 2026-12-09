// Shared interaction/motion primitives: press-to-scale feedback, staggered
// fade-in on mount, and light haptics. Built on RN's core Animated API (no
// extra native deps) so it works the same in Expo Go, dev builds and web.
import React from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, PressableProps, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

const NATIVE = Platform.OS !== 'web';
const AnimatedPressable: any = Animated.createAnimatedComponent(Pressable);

// ---------------------------------------------------------------------------
// Reduce motion: respect the OS accessibility setting everywhere below.
let reduceMotionNow = false;
if (NATIVE) {
  AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotionNow = v; }).catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduceMotionNow = v; });
}
export function useReduceMotion() {
  const [v, setV] = React.useState(reduceMotionNow);
  React.useEffect(() => {
    if (!NATIVE) return;
    AccessibilityInfo.isReduceMotionEnabled().then(setV).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setV);
    return () => sub.remove();
  }, []);
  return v;
}

export function haptic(kind: 'light' | 'medium' | 'select' | 'success' = 'light') {
  if (!NATIVE) return;
  try {
    if (kind === 'select') Haptics.selectionAsync();
    else if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // haptics are best-effort
  }
}

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** How far to shrink while pressed (default 0.97). */
  scaleTo?: number;
  /** Max degrees to tip toward the finger while pressed (0 = flat press). */
  tilt?: number;
  hapticKind?: 'light' | 'medium' | 'select' | null;
  children?: React.ReactNode;
};

/**
 * Pressable that springs down while held and back on release. With `tilt`,
 * it also tips in 3D toward wherever the finger landed, like a physical key.
 */
export function PressableScale({
  style, scaleTo = 0.97, tilt = 0, hapticKind = 'light', onPressIn, onPressOut, onPress, disabled, children, ...rest
}: PressableScaleProps) {
  const scale = React.useRef(new Animated.Value(1)).current;
  const rx = React.useRef(new Animated.Value(0)).current;
  const ry = React.useRef(new Animated.Value(0)).current;
  const ref = React.useRef<View>(null);
  const reduce = useReduceMotion();
  const spring = (v: Animated.Value, toValue: number, release: boolean) => Animated.spring(v, {
    toValue, useNativeDriver: NATIVE, speed: 40, bounciness: release ? 8 : 0,
  }).start();
  const pressIn = (e: any) => {
    spring(scale, scaleTo, false);
    if (tilt && !reduce && ref.current) {
      const { pageX, pageY } = e.nativeEvent;
      ref.current.measureInWindow((x, y, w, h) => {
        if (!w || !h) return;
        const nx = Math.max(-1, Math.min(1, ((pageX - x) / w) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((pageY - y) / h) * 2 - 1));
        spring(ry, nx * tilt, false);
        spring(rx, -ny * tilt, false);
      });
    }
    onPressIn?.(e);
  };
  const pressOut = (e: any) => {
    spring(scale, 1, true); spring(rx, 0, true); spring(ry, 0, true);
    onPressOut?.(e);
  };
  const transform: any[] = tilt
    ? [{ perspective: 600 },
       { rotateX: rx.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
       { rotateY: ry.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
       { scale }]
    : [{ scale }];
  return (
    <AnimatedPressable
      {...rest}
      ref={ref}
      disabled={disabled}
      style={[style, { transform }]}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onPress={(e: any) => { if (hapticKind) haptic(hapticKind); onPress?.(e); }}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Fades its children in on mount while they rise and tip upright in 3D, like a
 * card being laid on the table; `delay` lets lists stagger.
 */
export function FadeIn({
  children, delay = 0, distance = 14, style,
}: { children: React.ReactNode; delay?: number; distance?: number; style?: StyleProp<ViewStyle> }) {
  const v = React.useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  React.useEffect(() => {
    Animated.spring(v, {
      toValue: 1, delay, speed: 9, bounciness: 4, useNativeDriver: NATIVE,
    }).start();
  }, []);
  const transform: any[] = reduce ? [] : [
    { perspective: 900 },
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
    { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['14deg', '0deg'] }) },
    { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
  ];
  return (
    <Animated.View
      style={[style, {
        opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
        transform,
      }]}
    >
      {children}
    </Animated.View>
  );
}

/** Animates a 0..1 value towards `target` whenever it changes. */
export function useAnimatedValue(target: number, duration = 600) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(v, { toValue: target, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [target]);
  return v;
}

/**
 * A card that tilts in 3D under your finger, with a moving glare highlight,
 * then springs flat on release. Raw touch events (not the responder system)
 * are used so a parent ScrollView still scrolls normally.
 */
export function Tilt3D({
  children, style, maxTilt = 10, glare = true, radius = 0,
}: { children: React.ReactNode; style?: StyleProp<ViewStyle>; maxTilt?: number; glare?: boolean; radius?: number }) {
  const rx = React.useRef(new Animated.Value(0)).current;
  const ry = React.useRef(new Animated.Value(0)).current;
  const lift = React.useRef(new Animated.Value(0)).current;
  const box = React.useRef({ x: 0, y: 0, w: 0, h: 0 });
  const ref = React.useRef<View>(null);
  const reduce = useReduceMotion();

  const track = (pageX: number, pageY: number) => {
    const { x, y, w, h } = box.current;
    if (!w || !h) return;
    const nx = Math.max(-1, Math.min(1, ((pageX - x) / w) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((pageY - y) / h) * 2 - 1));
    Animated.spring(ry, { toValue: nx * maxTilt, useNativeDriver: NATIVE, speed: 30, bounciness: 0 }).start();
    Animated.spring(rx, { toValue: -ny * maxTilt, useNativeDriver: NATIVE, speed: 30, bounciness: 0 }).start();
  };
  const release = () => {
    [rx, ry, lift].forEach((v) => Animated.spring(v, { toValue: 0, useNativeDriver: NATIVE, speed: 14, bounciness: 10 }).start());
  };

  if (reduce) return <View style={style}>{children}</View>;

  const deg = (v: Animated.Value) => v.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] });
  return (
    <Animated.View
      ref={ref as any}
      style={[style, {
        transform: [
          { perspective: 900 },
          { rotateX: deg(rx) },
          { rotateY: deg(ry) },
          { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] }) },
        ],
      }]}
      onTouchStart={(e) => {
        const { pageX, pageY } = e.nativeEvent;
        Animated.spring(lift, { toValue: 1, useNativeDriver: NATIVE, speed: 30, bounciness: 0 }).start();
        ref.current?.measureInWindow((x, y, w, h) => { box.current = { x, y, w, h }; track(pageX, pageY); });
      }}
      onTouchMove={(e) => track(e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onTouchEnd={release}
      onTouchCancel={release}
    >
      {children}
      {glare && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, overflow: 'hidden',
            opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
          }}
        >
          <Animated.View
            style={{
              position: 'absolute', top: '-50%', bottom: '-50%', width: '70%', left: '15%',
              transform: [
                { translateX: ry.interpolate({ inputRange: [-maxTilt, maxTilt], outputRange: [-160, 160] }) },
                { translateY: rx.interpolate({ inputRange: [-maxTilt, maxTilt], outputRange: [60, -60] }) },
                { rotate: '20deg' },
              ],
            }}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
              style={{ flex: 1 }}
            />
          </Animated.View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** Loops a slow drift (and gentle pulse) forever; used for background orbs. */
export function Float({
  children, style, dx = 14, dy = 10, duration = 6000, delay = 0,
}: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; dx?: number; dy?: number; duration?: number; delay?: number }) {
  const v = React.useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  React.useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduce]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[style, {
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-dx, dx] }) },
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [dy, -dy] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        ],
      }]}
    >
      {children}
    </Animated.View>
  );
}

/** Text that counts up/down to `value` whenever it changes. */
export function CountUp({
  value, format, duration = 900, style,
}: { value: number; format: (v: number) => string; duration?: number; style?: StyleProp<TextStyle> }) {
  const reduce = useReduceMotion();
  const [shown, setShown] = React.useState(reduce ? value : 0);
  const from = React.useRef(reduce ? value : 0);
  React.useEffect(() => {
    if (reduce) { setShown(value); from.current = value; return; }
    const start = from.current;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = start + (value - start) * eased;
      setShown(cur);
      from.current = cur;
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <Text style={style}>{format(Math.round(shown))}</Text>;
}

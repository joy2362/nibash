// Shared interaction/motion primitives: press-to-scale feedback, staggered
// fade-in on mount, and light haptics. Built on RN's core Animated API (no
// extra native deps) so it works the same in Expo Go, dev builds and web.
import React from 'react';
import { Animated, Easing, Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

const NATIVE = Platform.OS !== 'web';
const AnimatedPressable: any = Animated.createAnimatedComponent(Pressable);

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
  hapticKind?: 'light' | 'medium' | 'select' | null;
  children?: React.ReactNode;
};

/** Pressable that springs down slightly while held and back on release. */
export function PressableScale({
  style, scaleTo = 0.97, hapticKind = 'light', onPressIn, onPressOut, onPress, disabled, children, ...rest
}: PressableScaleProps) {
  const scale = React.useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, {
    toValue: v, useNativeDriver: NATIVE, speed: 40, bounciness: v === 1 ? 8 : 0,
  }).start();
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      style={[style, { transform: [{ scale }] }]}
      onPressIn={(e: any) => { to(scaleTo); onPressIn?.(e); }}
      onPressOut={(e: any) => { to(1); onPressOut?.(e); }}
      onPress={(e: any) => { if (hapticKind) haptic(hapticKind); onPress?.(e); }}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Fades + slides its children up on mount; `delay` lets lists stagger. */
export function FadeIn({
  children, delay = 0, distance = 14, style,
}: { children: React.ReactNode; delay?: number; distance?: number; style?: StyleProp<ViewStyle> }) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(v, {
      toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE,
    }).start();
  }, []);
  return (
    <Animated.View
      style={[style, {
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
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

import React from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Easing, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Line, Rect, Circle } from 'react-native-svg';
import { useStore } from '../store/useStore';
import { colors, fonts, blackAlpha, shadow, gradients, tint, textAlpha } from '../theme';
import { haptic, PressableScale, useReduceMotion } from './motion';
import type { DashKey } from '../store/types';

function navColor(active: boolean) {
  return active ? colors.accent : textAlpha(0.5);
}

function HomeIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M4 11.5L12 4l8 7.5V20a1 1 0 01-1 1h-4.5v-6h-5v6H5a1 1 0 01-1-1v-8.5z" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}
function ActivityIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Line x1={4} y1={7} x2={20} y2={7} stroke={color} strokeWidth={1.7} strokeLinecap="round" />
      <Line x1={4} y1={12} x2={20} y2={12} stroke={color} strokeWidth={1.7} strokeLinecap="round" />
      <Line x1={4} y1={17} x2={14} y2={17} stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}
function PlansIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x={4} y={4} width={7} height={7} rx={1.5} stroke={color} strokeWidth={1.6} />
      <Rect x={13} y={4} width={7} height={7} rx={1.5} stroke={color} strokeWidth={1.6} />
      <Rect x={4} y={13} width={7} height={7} rx={1.5} stroke={color} strokeWidth={1.6} />
      <Rect x={13} y={13} width={7} height={7} rx={1.5} stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}
function MoreIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={5} cy={12} r={1.6} fill={color} />
      <Circle cx={12} cy={12} r={1.6} fill={color} />
      <Circle cx={19} cy={12} r={1.6} fill={color} />
    </Svg>
  );
}

const NATIVE = Platform.OS !== 'web';

function NavItem({ label, active, onPress, Icon }: { label: string; active: boolean; onPress: () => void; Icon: React.ComponentType<{ color: string }> }) {
  const v = React.useRef(new Animated.Value(active ? 1 : 0)).current;
  React.useEffect(() => {
    Animated.spring(v, { toValue: active ? 1 : 0, useNativeDriver: NATIVE, speed: 16, bounciness: 10 }).start();
  }, [active]);
  return (
    <Pressable onPress={() => { if (!active) haptic('select'); onPress(); }} style={styles.navBtn}>
      <View style={styles.navIconWrap}>
        <Animated.View style={[styles.navActiveBg, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]} />
        <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) }] }}>
          <Icon color={navColor(active)} />
        </Animated.View>
      </View>
      <Text style={[styles.navLabel, { color: navColor(active), fontFamily: active ? fonts.headingSemibold : fonts.body }]}>{label}</Text>
    </Pressable>
  );
}

export function BottomNav() {
  const { dash, goHome, goActivity, goPlans, goMore, toggleFab, fabOpen } = useStore();
  const insets = useSafeAreaInsets();
  const isMoreGroup = dash.indexOf('more') === 0 || dash === 'more';
  const isPlansGroup = dash === 'plans' || dash === 'plansShoppingDetail';
  const rot = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.spring(rot, { toValue: fabOpen ? 1 : 0, useNativeDriver: NATIVE, speed: 14, bounciness: 8 }).start();
  }, [fabOpen]);
  const reduce = useReduceMotion();
  const pulse = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.delay(1400),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduce]);

  return (
    <View style={[styles.navWrap, { bottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      <View style={styles.navBar}>
        <NavItem label="Home" active={dash === 'home'} onPress={goHome} Icon={HomeIcon} />
        <NavItem label="Activity" active={dash === 'activity'} onPress={goActivity} Icon={ActivityIcon} />
        <View style={styles.fabSlot}>
          {!fabOpen && !reduce && (
            <Animated.View pointerEvents="none" style={[styles.fabRing, {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
            }]} />
          )}
          <PressableScale onPress={toggleFab} hapticKind="medium" scaleTo={0.9} style={styles.fab}>
            <LinearGradient colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 30 }]} />
            <Animated.View style={{ transform: [{ rotate: rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '135deg'] }) }] }}>
              <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                <Path d="M12 5v14M5 12h14" stroke={colors.onAccent} strokeWidth={2.4} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </PressableScale>
        </View>
        <NavItem label="Plans" active={isPlansGroup} onPress={goPlans} Icon={PlansIcon} />
        <NavItem label="More" active={isMoreGroup} onPress={goMore} Icon={MoreIcon} />
      </View>
    </View>
  );
}

// ---- FAB quick-action sheet ----
function ActionIcon({ kind, color }: { kind: string; color: string }) {
  const p = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      {kind === 'expense' && <Path d="M12 5v14M6 13l6 6 6-6" {...p} />}
      {kind === 'income' && <Path d="M12 19V5M6 11l6-6 6 6" {...p} />}
      {kind === 'transfer' && <Path d="M4 8h14l-3-3M20 16H6l3 3" {...p} />}
      {kind === 'debt' && <><Circle cx={9} cy={8} r={3.2} {...p} /><Path d="M3.5 19c.8-3 3-4.6 5.5-4.6S13.7 16 14.5 19M16 8h5M18.5 5.5v5" {...p} /></>}
      {kind === 'shop' && <Path d="M5 7h14l-1.4 10.2a2 2 0 01-2 1.8H8.4a2 2 0 01-2-1.8L5 7zM9 7a3 3 0 016 0" {...p} />}
    </Svg>
  );
}

export function FabMenu() {
  const {
    fabOpen, closeFab, openExpenseModal, openIncomeModal, openTransferModal, openDebtModal,
    openShoppingItemModalFromFab,
  } = useStore();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = React.useState(fabOpen);
  const v = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (fabOpen) {
      setMounted(true);
      Animated.spring(v, { toValue: 1, useNativeDriver: NATIVE, speed: 14, bounciness: 6 }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE })
        .start(() => setMounted(false));
    }
  }, [fabOpen]);

  if (!mounted) return null;
  const items: { label: string; kind: string; color: string; onPress: () => void }[] = [
    { label: 'Expense', kind: 'expense', color: colors.expense, onPress: openExpenseModal },
    { label: 'Income', kind: 'income', color: colors.income, onPress: openIncomeModal },
    { label: 'Transfer', kind: 'transfer', color: colors.info, onPress: openTransferModal },
    { label: 'Debt', kind: 'debt', color: colors.teal300, onPress: openDebtModal },
    { label: 'Shopping', kind: 'shop', color: colors.accent, onPress: openShoppingItemModalFromFab },
  ];
  return (
    <>
      <Animated.View style={[styles.fabBackdrop, { opacity: v }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeFab} />
      </Animated.View>
      <Animated.View
        pointerEvents={fabOpen ? 'auto' : 'none'}
        style={[styles.fabMenu, {
          bottom: Math.max(insets.bottom, 12) + 86,
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
          ],
        }]}
      >
        <Text style={styles.fabMenuTitle}>Quick add</Text>
        <View style={styles.fabGrid}>
          {items.map((it, i) => (
            <Animated.View
              key={it.label}
              style={{
                width: '30%',
                opacity: v,
                transform: [
                  { perspective: 700 },
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16 + i * 8, 0] }) },
                  { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: [`${60 + i * 6}deg`, '0deg'] }) },
                ],
              }}
            >
              <PressableScale onPress={it.onPress} scaleTo={0.92} tilt={16} style={styles.fabTile}>
                <View style={[styles.fabTileIcon, { backgroundColor: tint(it.color, 0.15), borderColor: tint(it.color, 0.3) }]}>
                  <ActionIcon kind={it.kind} color={it.color} />
                </View>
                <Text style={styles.fabTileLabel}>{it.label}</Text>
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  navWrap: { position: 'absolute', left: 14, right: 14, zIndex: 7 },
  navBar: {
    height: 68, borderRadius: 26, backgroundColor: 'rgba(28,22,41,0.97)',
    borderWidth: 1, borderColor: colors.hairline, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 6, ...shadow.lg,
  },
  navBtn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 2 },
  navIconWrap: { width: 46, height: 30, alignItems: 'center', justifyContent: 'center' },
  navActiveBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 15, backgroundColor: tint(colors.accent, 0.14) },
  navLabel: { fontSize: 10.5 },
  fabSlot: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  fabRing: {
    position: 'absolute', width: 60, height: 60, borderRadius: 30, top: '50%', marginTop: -45,
    borderWidth: 2, borderColor: colors.accent,
  },
  fab: {
    width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    marginTop: -30, borderWidth: 4, borderColor: colors.bg, ...shadow.glow,
  },
  fabBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: blackAlpha(0.6), zIndex: 5 },
  fabMenu: {
    position: 'absolute', left: 16, right: 16, zIndex: 6, backgroundColor: colors.surface,
    borderRadius: 28, borderWidth: 1, borderColor: colors.hairline, padding: 18, ...shadow.lg,
  },
  fabMenuTitle: { color: textAlpha(0.5), fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', fontFamily: fonts.bodyMedium, marginBottom: 14, textAlign: 'center' },
  fabGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 14, columnGap: '5%' as any },
  fabTile: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  fabTileIcon: { width: 54, height: 54, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  fabTileLabel: { color: colors.text, fontSize: 12.5, fontFamily: fonts.bodyMedium },
});

const UNDO_MS = 5000;

/** "Transaction deleted · Undo" — shown for a few seconds after a
 * transaction is deleted (see the store's `deleteTransaction`/`undoDelete`).
 * Sits just above the bottom nav. */
export function UndoSnackbar() {
  const undoTx = useStore((s) => s.undoTx);
  const undoDelete = useStore((s) => s.undoDelete);
  const dismissUndo = useStore((s) => s.dismissUndo);
  const insets = useSafeAreaInsets();
  React.useEffect(() => {
    if (!undoTx) return;
    const t = setTimeout(dismissUndo, UNDO_MS);
    return () => clearTimeout(t);
  }, [undoTx, dismissUndo]);
  if (!undoTx) return null;
  return (
    <View style={[undoStyles.wrap, { bottom: Math.max(insets.bottom, 12) + 84 }]} pointerEvents="box-none">
      <View style={undoStyles.bar}>
        <Text style={undoStyles.text} numberOfLines={1}>Deleted “{undoTx.title}”</Text>
        <Pressable onPress={() => { haptic('light'); undoDelete(); }} hitSlop={10}>
          <Text style={undoStyles.action}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}

const undoStyles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 8 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 16, alignSelf: 'stretch',
    backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.hairline, borderRadius: 14,
    paddingVertical: 12, paddingHorizontal: 16,
  },
  text: { flex: 1, color: colors.text, fontSize: 13.5 },
  action: { color: colors.accent, fontFamily: fonts.bodyMedium, fontSize: 14 },
});

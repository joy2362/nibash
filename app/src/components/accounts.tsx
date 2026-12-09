// Account presentation shared by Home's wallet stack and the Accounts screen:
// brand colors/icons per account, the hide-balance eye, and the stack itself.
import React from 'react';
import { View, Text, StyleSheet, Animated, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { accountBrands, AccountBrandKey, fonts, tint } from '../theme';
import { fmtAbs } from '../store/helpers';
import type { Account } from '../store/types';
import { PressableScale, haptic, useReduceMotion } from './motion';

const NATIVE = Platform.OS !== 'web';

export type AccountGroup = 'bank' | 'mobile' | 'cash' | 'card' | 'other';

/** Which group an account is listed under on the Accounts screen. */
export function accountGroup(a: Account): AccountGroup {
  if (a.type === 'Bank') return 'bank';
  if (a.type === 'Wallet') return 'mobile';
  if (a.type === 'Cash') return 'cash';
  if (a.type === 'Credit card') return 'card';
  return 'other';
}

export const GROUP_LABELS: Record<AccountGroup, string> = {
  bank: 'Bank', mobile: 'Mobile wallet', cash: 'Cash', card: 'Credit card', other: 'Other',
};
export const GROUP_ORDER: AccountGroup[] = ['bank', 'mobile', 'cash', 'card', 'other'];

/** Brand colors: known BD wallets by name, otherwise by account type. */
export function accountBrand(a: Account) {
  const n = a.name.toLowerCase();
  let key: AccountBrandKey;
  if (n.includes('bkash')) key = 'bkash';
  else if (n.includes('nagad')) key = 'nagad';
  else if (n.includes('rocket')) key = 'rocket';
  else if (a.type === 'Bank') key = 'bank';
  else if (a.type === 'Credit card') key = 'card';
  else if (a.type === 'Cash') key = 'cash';
  else if (a.type === 'Wallet') key = 'wallet';
  else key = 'other';
  return accountBrands[key];
}

export function AccountGlyph({ group, color, size = 20 }: { group: AccountGroup; color: string; size?: number }) {
  const sw = 1.8;
  const common = { stroke: color, strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {group === 'bank' && (<>
        <Path d="M3 10l9-6 9 6" {...common} />
        <Path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" {...common} />
      </>)}
      {group === 'mobile' && (<>
        <Rect x={3} y={6} width={18} height={13} rx={3} {...common} />
        <Path d="M16 12.5h2M3 9.5h13a2 2 0 0 0 2-2V6" {...common} />
      </>)}
      {group === 'cash' && (<>
        <Rect x={2.5} y={6.5} width={19} height={11} rx={2} {...common} />
        <Circle cx={12} cy={12} r={2.6} {...common} />
        <Path d="M6 9.5v5M18 9.5v5" {...common} />
      </>)}
      {group === 'card' && (<>
        <Rect x={2.5} y={5.5} width={19} height={13} rx={2.5} {...common} />
        <Path d="M2.5 10h19M6.5 15h4" {...common} />
      </>)}
      {group === 'other' && (<>
        <Circle cx={12} cy={12} r={8.5} {...common} />
        <Path d="M12 8v8M8 12h8" {...common} />
      </>)}
    </Svg>
  );
}

/** Tinted rounded tile holding an account's glyph, in its brand color. */
export function AccountIconTile({ account, size = 44 }: { account: Account; size?: number }) {
  const { fg } = accountBrand(account);
  return (
    <View style={{
      width: size, height: size, borderRadius: size * 0.3, backgroundColor: tint(fg, 0.16),
      borderWidth: 1, borderColor: tint(fg, 0.3), alignItems: 'center', justifyContent: 'center',
    }}>
      <AccountGlyph group={accountGroup(account)} color={fg} size={size * 0.5} />
    </View>
  );
}

export const MASK = '••••••';

/** "৳1,25,450" or a mask when the user has hidden balances. */
export function moneyText(amount: number, currency: string, hidden: boolean, signed = true) {
  if (hidden) return currency + MASK;
  return (signed && amount < 0 ? '−' : '') + currency + fmtAbs(amount);
}

/** Eye / eye-off toggle for hiding balances. */
export function EyeToggle({ hidden, onPress, color = 'rgba(255,255,255,0.8)', size = 20 }: {
  hidden: boolean; onPress: () => void; color?: string; size?: number;
}) {
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={12}
      scaleTo={0.85}
      hapticKind="select"
      accessibilityRole="button"
      accessibilityLabel={hidden ? 'Show balances' : 'Hide balances'}
      style={{ padding: 4 }}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
        <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={1.8} />
        {hidden && <Path d="M4 4l16 16" stroke={color} strokeWidth={1.8} strokeLinecap="round" />}
      </Svg>
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------
// Wallet stack

const FRONT_H = 168;
const PEEK_H = 54;
const MAX_STACK = 5;
const SWITCH_SETTLE_MS = 500;

/**
 * Accounts drawn as physical cards tucked into a wallet: the back cards show
 * only their name strip, the front card is fully visible. Tapping a back card
 * slides it to the front; tapping the front card opens it.
 *
 * Every card stays mounted in the same render order (stable keys, never
 * reordered) and is absolutely positioned by an Animated "slot" value — only
 * the slot changes when the front card changes. Reordering children under
 * LayoutAnimation was the original approach and broke on the New
 * Architecture: a moved card was treated as removed + re-created and could be
 * left invisible, leaving a gap in the stack.
 */
export function WalletStack({
  accounts, balances, currency, hidden, onOpen,
}: {
  accounts: Account[];
  balances: Record<string, number>;
  currency: string;
  hidden: boolean;
  onOpen: (id: string) => void;
}) {
  const shown = accounts.slice(0, MAX_STACK);
  const [frontId, setFrontId] = React.useState<string | undefined>(shown[shown.length - 1]?.id);
  const switchedAt = React.useRef(0);
  const front = shown.find((a) => a.id === frontId) ?? shown[shown.length - 1];
  if (!front) return null;
  // Slot 0 = furthest back ... slot n-1 = front. Back cards keep their
  // relative order; the chosen card always takes the last slot.
  const order = [...shown.filter((a) => a.id !== front.id), front];
  const slotOf = (id: string) => order.findIndex((a) => a.id === id);
  const n = shown.length;
  const height = FRONT_H + (n - 1) * PEEK_H;

  return (
    <View style={{ height }}>
      {shown.map((a) => (
        <StackCard
          key={a.id}
          account={a}
          slot={slotOf(a.id)}
          count={n}
          balance={balances[a.id] ?? 0}
          currency={currency}
          hidden={hidden}
          onPress={() => {
            if (a.id === front.id) {
              // A card that's still sliding forward sits on top of the stack
              // mid-flight, so a quick second tap would land on it and open
              // it by accident — ignore "open" until the switch settles.
              if (Date.now() - switchedAt.current < SWITCH_SETTLE_MS) return;
              onOpen(a.id);
            } else {
              haptic('select');
              switchedAt.current = Date.now();
              setFrontId(a.id);
            }
          }}
        />
      ))}
    </View>
  );
}

function StackCard({
  account: a, slot, count, balance, currency, hidden, onPress,
}: {
  account: Account; slot: number; count: number; balance: number; currency: string; hidden: boolean; onPress: () => void;
}) {
  const reduce = useReduceMotion();
  const v = React.useRef(new Animated.Value(slot)).current;
  React.useEffect(() => {
    if (reduce) { v.setValue(slot); return; }
    Animated.spring(v, { toValue: slot, useNativeDriver: NATIVE, speed: 12, bounciness: 6 }).start();
  }, [slot, reduce]);

  const isFront = slot === count - 1;
  const brand = accountBrand(a);
  const group = accountGroup(a);
  const last = Math.max(count - 1, 1);
  return (
    <Animated.View
      style={[styles.slot, {
        zIndex: slot,
        elevation: slot + 1,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, last], outputRange: [0, last * PEEK_H] }) },
          // a little narrower the further back it sits, for depth
          { scaleX: v.interpolate({ inputRange: [0, last], outputRange: [1 - last * 0.025, 1] }) },
        ],
      }]}
    >
      <PressableScale
        onPress={onPress}
        hapticKind={isFront ? 'light' : null}
        scaleTo={isFront ? 0.97 : 0.99}
        tilt={isFront ? 7 : 0}
        accessibilityRole="button"
        accessibilityLabel={`${a.name}, ${moneyText(balance, currency, hidden)}${isFront ? '' : ', bring to front'}`}
        style={styles.card}
      >
        <LinearGradient colors={brand.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {/* sheen along the top edge so stacked cards read as separate layers */}
        <View style={styles.topSheen} />
        {isFront && (
          <View style={styles.bigGlyph} pointerEvents="none">
            <AccountGlyph group={group} color="rgba(255,255,255,0.10)" size={130} />
          </View>
        )}
        <View style={styles.headRow}>
          <View style={styles.glyphChip}>
            <AccountGlyph group={group} color="#fff" size={17} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>{a.name}</Text>
            {isFront && <Text style={styles.type}>{GROUP_LABELS[group]}</Text>}
          </View>
          {!isFront && <Text style={styles.peekBal} numberOfLines={1}>{moneyText(balance, currency, hidden)}</Text>}
        </View>
        {isFront && (
          <View style={styles.footRow}>
            <Text style={styles.frontBal} numberOfLines={1} adjustsFontSizeToFit>{moneyText(balance, currency, hidden)}</Text>
            <View style={styles.openHint}>
              <Text style={styles.openHintText}>Open</Text>
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                <Path d="M9 6l6 6-6 6" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
          </View>
        )}
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', top: 0, left: 0, right: 0, height: FRONT_H },
  card: {
    flex: 1, borderRadius: 22, overflow: 'hidden', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 6,
  },
  topSheen: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.35)' },
  bigGlyph: { position: 'absolute', right: -14, top: -22 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 26 },
  glyphChip: {
    width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  name: { color: '#fff', fontFamily: fonts.headingSemibold, fontSize: 15.5 },
  type: { color: 'rgba(255,255,255,0.65)', fontSize: 11.5, marginTop: 1 },
  peekBal: { color: '#fff', fontFamily: fonts.headingSemibold, fontSize: 15, maxWidth: '45%' },
  footRow: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  frontBal: { color: '#fff', fontFamily: fonts.headingBold, fontSize: 30, letterSpacing: -0.6, flexShrink: 1 },
  openHint: {
    flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  openHintText: { color: '#fff', fontSize: 11.5, fontFamily: fonts.bodyMedium },
});


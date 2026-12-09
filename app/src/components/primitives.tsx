import React from 'react';
import {
  View, Text, TextInput, Pressable, ScrollView, StyleSheet, ViewStyle, TextStyle, Platform, Animated, StyleProp,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import Svg, { Path, Circle } from 'react-native-svg';
import { colors, fonts, radius, textAlpha, shadow, tint, gradients } from '../theme';
import { PressableScale, haptic, useAnimatedValue } from './motion';
import { parseCustomRepeat, isCustomRepeat, formatCustomRepeat, type CustomUnit } from '../store/recurrence';

export function resolveColor(key: string | undefined): string {
  if (!key) return colors.neutral500;
  return (colors as Record<string, string>)[key] || colors.neutral500;
}

// ---------- icons ----------
export function ChevronLeft({ size = 20, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
export function ChevronRight({ size = 16, color = textAlpha(0.4) }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M9 6l6 6-6 6" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
export function SearchIcon({ size = 16, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={10.5} cy={10.5} r={6.5} stroke={color} strokeWidth={1.7} />
      <Path d="M15.2 15.2L20 20" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}
export function CheckIcon({ size = 12, color = colors.bg }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 13l5 5L19 7" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
export function EditIcon({ size = 16, color = textAlpha(0.5) }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ---------- layout ----------
export function Screen({ children, contentContainerStyle }: { children: React.ReactNode; contentContainerStyle?: ViewStyle }) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.screenContent, contentContainerStyle]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <PressableScale onPress={onBack} hitSlop={10} style={styles.backBtn} scaleTo={0.9}>
          <ChevronLeft size={18} />
        </PressableScale>
      ) : null}
      <Text style={[styles.h1, { flex: 1 }]} numberOfLines={1}>{title}</Text>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <PressableScale onPress={onPress} style={[styles.card, style]} scaleTo={0.98} tilt={5}>
        {children}
      </PressableScale>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SmallLabel({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[styles.smallLabel, style]}>{children}</Text>;
}

/** Rounded square tile with a soft tint of `color` — used for row icons/initials. */
export function IconTile({ color, label, size = 38, children }: { color: string; label?: string; size?: number; children?: React.ReactNode }) {
  return (
    <View style={{
      width: size, height: size, borderRadius: size * 0.32, backgroundColor: tint(color, 0.16),
      borderWidth: 1, borderColor: tint(color, 0.28), alignItems: 'center', justifyContent: 'center',
    }}>
      {children ?? <Text style={{ color, fontFamily: fonts.headingSemibold, fontSize: size * 0.4 }}>{label}</Text>}
    </View>
  );
}

export function ListRow({
  title, subtitle, right, onPress, dot, avatar,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  dot?: string;
  avatar?: string;
}) {
  const [pressed, setPressed] = React.useState(false);
  return (
    <Pressable
      onPress={onPress ? () => { haptic('select'); onPress(); } : undefined}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[styles.listRow, pressed && onPress ? { backgroundColor: colors.surface3 } : null]}
      disabled={!onPress}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: resolveColor(dot), shadowColor: resolveColor(dot) }]} /> : null}
      {avatar ? <IconTile color={colors.accent} label={avatar} size={36} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right}
      {onPress && !right ? <ChevronRight /> : null}
    </Pressable>
  );
}

const EMPTY_ICON_PATHS = {
  bag: 'M5 7h14l-1.4 10.2a2 2 0 01-2 1.8H8.4a2 2 0 01-2-1.8L5 7zM9 7a3 3 0 016 0',
  budget: 'M12 3v9l6.4 3.7M21 12a9 9 0 11-9-9',
  goal: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01',
  wallet: 'M3 7a2 2 0 012-2h13v4M3 7v10a2 2 0 002 2h15V9H5a2 2 0 01-2-2zM16 14h.01',
  tag: 'M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01',
  people: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-3.9 3.1-6 7-6s7 2.1 7 6M17 11a3 3 0 000-6M22 21c0-2.8-1.6-4.6-4-5.4',
  debt: 'M17 7l4 4-4 4M21 11H9M7 17l-4-4 4-4M3 13h12',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6',
  repeat: 'M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4',
  note: 'M6 3h9l4 4v14H6V3zM14 3v5h5M9 13h7M9 17h5',
  search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.2 15.2L20 20',
  activity: 'M4 7h16M4 12h16M4 17h10',
  chart: 'M5 19V11M12 19V5M19 19v-6',
  calendar: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z',
  cash: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  checklist: 'M9 11l3 3 8-8M20 12v7a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1h11',
} as const;
export type EmptyIconName = keyof typeof EMPTY_ICON_PATHS;

/** Lavender outline glyph for empty states — one shared set so every empty
 * screen speaks the same visual language. */
export function EmptyIcon({ name, size = 30 }: { name: EmptyIconName; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={EMPTY_ICON_PATHS[name]} stroke={colors.accent} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Empty-list placeholder. Plain `text` keeps the compact form; pass `title`,
 * an `icon`, and `children` (action buttons) for a fuller first-use state. */
export function EmptyState({
  text, title, icon, iconName, children, compact,
}: {
  text: string; title?: string; icon?: React.ReactNode; iconName?: EmptyIconName; children?: React.ReactNode;
  /** Smaller variant for an empty sub-section inside a populated screen. */
  compact?: boolean;
}) {
  if (iconName && !icon) icon = <EmptyIcon name={iconName} size={compact ? 22 : 30} />;
  return (
    <View style={[styles.emptyWrap, compact ? { paddingVertical: 20 } : null]}>
      <View style={[styles.emptyIcon, title && !compact ? styles.emptyIconLarge : null, icon && compact ? styles.emptyIconCompact : null]}>
        {icon ?? (
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
            <Path d="M4 7h16M4 12h10M4 17h6" stroke={textAlpha(0.4)} strokeWidth={1.7} strokeLinecap="round" />
          </Svg>
        )}
      </View>
      {title ? <Text style={[styles.emptyTitle, compact ? { fontSize: 15 } : null]}>{title}</Text> : null}
      <Text style={[styles.emptyState, title ? styles.emptyBody : null]}>{text}</Text>
      {children ? <View style={styles.emptyActions}>{children}</View> : null}
    </View>
  );
}

// ---------- controls ----------
/** Pill segmented control with a sliding, springy selection indicator. */
export function SegmentedTabs<T extends string>({
  options, value, onChange,
}: { options: { label: string; value: T }[]; value: T; onChange: (v: T) => void }) {
  const [layouts, setLayouts] = React.useState<Record<string, { x: number; width: number }>>({});
  const x = React.useRef(new Animated.Value(0)).current;
  const w = React.useRef(new Animated.Value(0)).current;
  const ready = React.useRef(false);

  React.useEffect(() => {
    const l = layouts[value];
    if (!l) return;
    if (!ready.current) {
      x.setValue(l.x); w.setValue(l.width); ready.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: l.x, useNativeDriver: false, speed: 18, bounciness: 6 }),
      Animated.spring(w, { toValue: l.width, useNativeDriver: false, speed: 18, bounciness: 6 }),
    ]).start();
  }, [value, layouts]);

  return (
    <View style={styles.seg}>
      {layouts[value] ? <Animated.View style={[styles.segIndicator, { left: x, width: w }]} /> : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onLayout={(e) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setLayouts((prev) => (prev[o.value]?.x === lx && prev[o.value]?.width === width ? prev : { ...prev, [o.value]: { x: lx, width } }));
            }}
            onPress={() => { if (!selected) { haptic('select'); onChange(o.value); } }}
            style={styles.segOpt}
          >
            <Text style={[styles.segLabel, { color: selected ? colors.onAccent : textAlpha(0.65), fontFamily: selected ? fonts.headingSemibold : fonts.bodyMedium }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, flex }: { label: string; selected: boolean; onPress: () => void; flex?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      hapticKind="select"
      scaleTo={0.94}
      style={[
        styles.chip,
        flex && { flex: 1, alignItems: 'center' },
        selected
          ? { borderColor: tint(colors.accent, 0.6), backgroundColor: tint(colors.accent, 0.14) }
          : { borderColor: colors.divider, backgroundColor: colors.surface2 },
      ]}
    >
      <Text style={{ fontSize: 12.5, color: selected ? colors.accent300 : textAlpha(0.78), fontFamily: selected ? fonts.bodyMedium : fonts.body }}>{label}</Text>
    </PressableScale>
  );
}

export function ChipGroup<T extends string>({
  options, value, onChange, flexItems,
}: { options: { label: string; value: T }[]; value: T | null; onChange: (v: T) => void; flexItems?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} flex={flexItems} />
      ))}
    </View>
  );
}

const REPEAT_CHOICES = ['One-time', 'Weekly', 'Bi-weekly', 'Monthly', 'Yearly', 'Custom'];
const CUSTOM_UNITS: { label: string; value: CustomUnit }[] = [
  { label: 'Days', value: 'days' }, { label: 'Weeks', value: 'weeks' }, { label: 'Months', value: 'months' },
];

/** The one shared Repeat control (PRD §20 / principle 5) — Bills,
 * Subscriptions, Recurring Transactions and Shopping Lists all render this,
 * same options in the same order. Picking "Custom" reveals an "Every N
 * days/weeks/months" input; the value is stored as that readable string
 * (see `recurrence.ts`'s `parseCustomRepeat`). */
export function RepeatField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const custom = parseCustomRepeat(value);
  const isCustom = isCustomRepeat(value);
  const [nText, setNText] = React.useState(custom ? String(custom.n) : '2');
  const unit: CustomUnit = custom?.unit ?? 'weeks';
  const commit = (text: string, u: CustomUnit) => {
    setNText(text);
    const n = parseInt(text, 10);
    // Keep the last valid interval while the field is briefly empty mid-edit.
    if (n >= 1) onChange(formatCustomRepeat(Math.min(n, 999), u));
  };
  return (
    <View>
      <ChipGroup
        options={REPEAT_CHOICES.map((r) => ({ label: r, value: r }))}
        value={isCustom ? 'Custom' : value}
        onChange={(v) => {
          if (v === 'Custom') { if (!custom) onChange(formatCustomRepeat(parseInt(nText, 10) || 2, unit)); }
          else onChange(v);
        }}
      />
      {isCustom && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <Text style={{ color: textAlpha(0.7), fontSize: 13 }}>Every</Text>
          <TextInput
            value={nText}
            onChangeText={(t) => commit(t.replace(/[^0-9]/g, ''), unit)}
            keyboardType="number-pad"
            maxLength={3}
            style={[styles.input, { width: 64, textAlign: 'center', paddingVertical: 8 }]}
          />
          <View style={{ flex: 1 }}>
            <ChipGroup options={CUSTOM_UNITS} value={unit} onChange={(u) => commit(nText, u)} />
          </View>
        </View>
      )}
    </View>
  );
}

/** Animated progress bar; turns red automatically once over 100%. */
export function ProgressBar({ pct, color = colors.accent400 }: { pct: number; color?: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const v = useAnimatedValue(clamped, 800);
  const fill = pct > 100 ? colors.expense : color;
  return (
    <View style={styles.progressTrack}>
      <Animated.View
        style={[styles.progressFill, {
          backgroundColor: fill,
          width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
        }]}
      />
    </View>
  );
}

export function ToggleSwitch({ value, onToggle }: { value: boolean; onToggle: () => void }) {
  const v = useAnimatedValue(value ? 1 : 0, 220);
  return (
    <Pressable onPress={() => { haptic('select'); onToggle(); }} hitSlop={6}>
      <Animated.View style={[styles.toggleTrack, {
        backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.neutral700, colors.accent] }),
      }]}>
        <Animated.View style={[styles.toggleThumb, {
          transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }],
        }]} />
      </Animated.View>
    </Pressable>
  );
}

export function CheckBox({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      hapticKind={checked ? 'select' : 'medium'}
      scaleTo={0.8}
      hitSlop={6}
      style={[styles.checkbox, { borderColor: checked ? colors.accent : colors.neutral600, backgroundColor: checked ? colors.accent : 'transparent' }]}
    >
      {checked ? <CheckIcon /> : null}
    </PressableScale>
  );
}

export function RadioDot({ selected, onPress, label }: { selected: boolean; onPress: () => void; label?: string }) {
  return (
    <Pressable onPress={() => { haptic('select'); onPress(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={[styles.radioOuter, { borderColor: selected ? colors.accent : colors.neutral600 }]}>
        {selected ? <View style={styles.radioInner} /> : null}
      </View>
      {label ? <Text style={{ fontSize: 13, color: colors.text }}>{label}</Text> : null}
    </Pressable>
  );
}

export function TextField({
  label, value, onChangeText, placeholder, keyboardType, secureTextEntry, multiline, editable = true,
}: {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'phone-pad';
  secureTextEntry?: boolean;
  multiline?: boolean;
  editable?: boolean;
}) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ marginBottom: 16 }}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={textAlpha(0.32)}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        editable={editable}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          focused && { borderColor: tint(colors.accent, 0.7), backgroundColor: colors.surface3 },
          multiline && { minHeight: 80, textAlignVertical: 'top' },
          !editable && { opacity: 0.5 },
        ]}
      />
    </View>
  );
}

const DATE_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function isoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  const valid = y && m && d && !Number.isNaN(y);
  return valid ? new Date(y, m - 1, d) : new Date();
}

function localDateToIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Shared date-picker field — one component behind Bills' due date and
 * Subscriptions' next billing date, in the same "build the shared control
 * once" spirit as `ChipGroup`'s Repeat options (PRD §20). Wraps the native
 * `@react-native-community/datetimepicker`: tapping the field opens it — a
 * one-shot native dialog on Android (closes itself), an inline spinner on
 * iOS (which has no built-in dismiss, hence the "Done" button below it).
 * `value`/`onChange` are a real `YYYY-MM-DD` string, matching how the date is
 * actually stored — this component never deals in free text. */
export function DateField({
  label, value, onChange, optional, placeholder = 'Not set',
}: { label?: string; value: string; onChange: (iso: string) => void; optional?: boolean; placeholder?: string }) {
  const [open, setOpen] = React.useState(false);
  const isSet = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = isoToLocalDate(value);
  const display = `${date.getDate()} ${DATE_MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
  const empty = optional && !isSet;

  return (
    <View style={{ marginBottom: 16 }}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <Pressable
        onPress={() => {
          // An optional field opening empty commits today straight away —
          // the iOS spinner only fires onChange on an actual scroll, so
          // otherwise "open, Done" would leave it unset.
          if (empty) onChange(localDateToIso(date));
          setOpen(true);
        }}
        style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
      >
        <Text style={{ fontSize: 14.5, color: empty ? textAlpha(0.32) : colors.text }}>{empty ? placeholder : display}</Text>
        {optional && isSet && !open ? (
          <Pressable onPress={() => onChange('')} hitSlop={10}>
            <Text style={{ color: textAlpha(0.55), fontSize: 12.5 }}>Clear</Text>
          </Pressable>
        ) : (
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
          <Path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" stroke={colors.accent} strokeWidth={1.6} strokeLinecap="round" />
        </Svg>
        )}
      </Pressable>
      {open && (
        <View style={{ marginTop: 8 }}>
          <DateTimePicker
            value={date}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, selected) => {
              if (Platform.OS === 'android') setOpen(false);
              if (event.type === 'dismissed') return;
              if (selected) onChange(localDateToIso(selected));
            }}
          />
          {Platform.OS === 'ios' && (
            <Pressable onPress={() => setOpen(false)} style={{ alignSelf: 'flex-end', paddingVertical: 8, paddingHorizontal: 4 }}>
              <Text style={{ color: colors.accent, fontSize: 13, fontFamily: fonts.bodyMedium }}>Done</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

export function AmountField({
  value, onChangeText, currency, suffix,
}: { value: string; onChangeText: (v: string) => void; currency: string; suffix?: string }) {
  return (
    <View style={styles.amountWrap}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 }}>
        <Text style={{ fontFamily: fonts.headingSemibold, fontSize: 28, color: colors.accent }}>{currency}</Text>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="0"
          placeholderTextColor={textAlpha(0.25)}
          keyboardType="decimal-pad"
          style={{ minWidth: 60, color: colors.text, fontFamily: fonts.headingSemibold, fontSize: 44, letterSpacing: -1, textAlign: 'center', padding: 0 }}
        />
        {suffix ? <Text style={{ fontSize: 13, color: textAlpha(0.55) }}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled, style }: { label: string; onPress: () => void; disabled?: boolean; style?: ViewStyle }) {
  return (
    <PressableScale onPress={onPress} disabled={disabled} hapticKind="medium" style={[styles.btnPrimary, disabled && { opacity: 0.4 }, style]}>
      <LinearGradient colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Text style={styles.btnPrimaryLabel}>{label}</Text>
    </PressableScale>
  );
}

export function SecondaryButton({ label, onPress, style, color }: { label: string; onPress: () => void; style?: ViewStyle; color?: string }) {
  return (
    <PressableScale onPress={onPress} style={[styles.btnSecondary, color ? { borderColor: tint(color.startsWith('#') ? color : colors.accent, 0.35) } : null, style]}>
      <Text style={[styles.btnSecondaryLabel, color ? { color } : null]}>{label}</Text>
    </PressableScale>
  );
}

export function DashedButton({ label, onPress, style }: { label: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <PressableScale onPress={onPress} style={[styles.btnDashed, style]}>
      <Text style={styles.btnDashedLabel}>{label}</Text>
    </PressableScale>
  );
}

export function GhostButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} scaleTo={0.92} hitSlop={8}>
      <Text style={styles.ghostLabel}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { padding: 20, paddingTop: 20, paddingBottom: 120 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, gap: 12 },
  backBtn: {
    width: 38, height: 38, borderRadius: 13, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center',
  },
  h1: { fontFamily: fonts.headingBold, fontSize: 22, color: colors.text, letterSpacing: -0.4 },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg - 4, padding: 16,
    borderWidth: 1, borderColor: colors.hairline,
  },
  smallLabel: { fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: textAlpha(0.5), fontFamily: fonts.bodyMedium },
  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14,
  },
  dot: {
    width: 9, height: 9, borderRadius: 5,
    shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 },
  },
  rowTitle: { fontSize: 14.5, color: colors.text, fontFamily: fonts.bodyMedium },
  rowSubtitle: { fontSize: 12, color: textAlpha(0.5), marginTop: 2 },
  emptyWrap: { alignItems: 'center', paddingVertical: 36, gap: 12 },
  emptyIcon: {
    width: 52, height: 52, borderRadius: 18, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center',
  },
  emptyState: { textAlign: 'center', color: textAlpha(0.45), fontSize: 13 },
  emptyIconCompact: { backgroundColor: tint(colors.accent, 0.1), borderColor: tint(colors.accent, 0.25) },
  emptyIconLarge: {
    width: 72, height: 72, borderRadius: 24, backgroundColor: tint(colors.accent, 0.12), borderColor: tint(colors.accent, 0.3),
  },
  emptyTitle: { fontFamily: fonts.headingBold, fontSize: 18, color: colors.text, letterSpacing: -0.3, marginTop: 4 },
  emptyBody: { color: textAlpha(0.55), fontSize: 13.5, lineHeight: 20, maxWidth: 280, marginTop: -4 },
  emptyActions: { alignSelf: 'stretch', gap: 10, marginTop: 10 },
  seg: {
    flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4,
    borderWidth: 1, borderColor: colors.hairline, alignSelf: 'flex-start',
  },
  segIndicator: {
    position: 'absolute', top: 4, bottom: 4, borderRadius: radius.pill, backgroundColor: colors.accent, ...shadow.glow,
  },
  segOpt: { paddingVertical: 8, paddingHorizontal: 15, borderRadius: radius.pill },
  segLabel: { fontSize: 13 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.neutral800, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  toggleTrack: { width: 46, height: 26, borderRadius: 13, padding: 3 },
  toggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', ...shadow.sm },
  checkbox: {
    width: 22, height: 22, borderRadius: 7, borderWidth: 1.6, alignItems: 'center', justifyContent: 'center',
  },
  radioOuter: {
    width: 18, height: 18, borderRadius: 9, borderWidth: 1.6, alignItems: 'center', justifyContent: 'center',
  },
  radioInner: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  fieldLabel: { fontSize: 12, color: textAlpha(0.6), marginBottom: 6, fontFamily: fonts.bodyMedium, letterSpacing: 0.2 },
  input: {
    minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14.5, color: colors.text, justifyContent: 'center',
    backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.divider, borderRadius: 14,
  },
  amountWrap: {
    marginBottom: 22, paddingVertical: 18, borderRadius: 20, backgroundColor: colors.bg,
    borderWidth: 1, borderColor: colors.hairline,
  },
  btnPrimary: {
    height: 50, borderRadius: 16, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', width: '100%', ...shadow.glow,
  },
  btnPrimaryLabel: { color: colors.onAccent, fontFamily: fonts.headingSemibold, fontSize: 15, letterSpacing: 0.2 },
  btnSecondary: {
    height: 50, borderRadius: 16, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center', width: '100%',
  },
  btnSecondaryLabel: { color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 14.5 },
  btnDashed: {
    borderWidth: 1.2, borderStyle: 'dashed', borderColor: tint(colors.accent, 0.4), borderRadius: 16,
    backgroundColor: tint(colors.accent, 0.05), paddingVertical: 14, alignItems: 'center', width: '100%',
  },
  btnDashedLabel: { color: colors.accent, fontSize: 13.5, fontFamily: fonts.bodyMedium },
  ghostLabel: { color: colors.accent, fontSize: 13, fontFamily: fonts.bodyMedium },
});

export { styles as sharedStyles };

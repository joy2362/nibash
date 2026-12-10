import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Animated } from 'react-native';
import { useStore } from '../store/useStore';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts, textAlpha, tint, gradients } from '../theme';
import { FadeIn, PressableScale, Tilt3D, Float, CountUp, useAnimatedValue } from '../components/motion';
import {
  monthLabel, monthShort, monthKey, monthTotals, dueRecurringTransactions, fmtAbs, fmtSigned, dayFmt, computePie, catById, txDelta, budgetAmountFor, accountBalances, activeAccounts, txCategoryLabel,
} from '../store/helpers';
import { today, toDateStr } from '../store/now';
import { Card, ChevronLeft, ChevronRight, ProgressBar, resolveColor, SearchIcon, IconTile, EmptyState } from '../components/primitives';
import { Sparkline, Donut } from '../components/charts';
import { WalletStack, EyeToggle, moneyText, MASK } from '../components/accounts';
import type { Transaction } from '../store/types';
import { monthlyFactor } from '../store/recurrence';

function txView(state: ReturnType<typeof useStore.getState>, t: Transaction) {
  const cat = catById(state, t.catId);
  return {
    id: t.id,
    type: t.type,
    title: t.title,
    category: txCategoryLabel(state, t),
    color: cat.color,
    initial: t.title.charAt(0).toUpperCase(),
    date: dayFmt(t.date),
    amountColor: txDelta(t) >= 0 ? colors.income : colors.expense,
    amountLabel: (txDelta(t) >= 0 ? '+' : '−') + state.currency + fmtAbs(t.amount),
  };
}

export function HomeScreen() {
  const s = useStore();
  const off = s.monthOffset;
  const totals = monthTotals(s, off);
  const prevTotals = monthTotals(s, off - 1);
  const netThis = totals.income - totals.expense;
  const netPrev = prevTotals.income - prevTotals.expense;
  // Direction comes from the actual change, not the percentage — with no
  // net last month a % is meaningless, so show the amount instead.
  const netDiff = netThis - netPrev;
  const netUp = netDiff >= 0;
  const netDeltaText = netPrev !== 0
    ? `${Math.abs(Math.round((netDiff / Math.abs(netPrev)) * 100))}%`
    : `${s.currency}${fmtAbs(netDiff)}`;
  const balances = accountBalances(s);
  const totalBalance = activeAccounts(s).filter((a) => a.includeInTotal).reduce((sum, a) => sum + (balances[a.id] ?? 0), 0);

  const budgetRows = s.budgets.map((b) => {
    const spent = s.transactions.filter((t) => t.type === 'expense' && t.catId === b.catId && t.date.slice(0, 7) === monthKey(off)).reduce((sum, t) => sum + t.amount, 0);
    return { spent, amount: budgetAmountFor(s, b, off) };
  });
  const budgetSpent = budgetRows.reduce((sum, b) => sum + b.spent, 0);
  const budgetTotal = budgetRows.reduce((sum, b) => sum + b.amount, 0);

  const upcomingBills = s.bills.filter((b) => !b.paid).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const todayIso = toDateStr(today());
  const dueRecurring = dueRecurringTransactions(s);
  /** Money text that respects the hide-balances toggle. */
  const money = (n: number) => (s.hideBalances ? s.currency + MASK : s.currency + fmtAbs(n));
  const iOweTotal = s.debts.filter((d) => d.direction === 'owe').reduce((sum, d) => sum + (d.original - d.payments.reduce((a, p) => a + p.amount, 0)), 0);
  const owedToMeTotal = s.debts.filter((d) => d.direction === 'owed').reduce((sum, d) => sum + (d.original - d.payments.reduce((a, p) => a + p.amount, 0)), 0);
  const topList = s.shoppingLists[0];
  const topChecked = topList ? topList.items.filter((i) => i.checked).length : 0;
  const topGoal = s.goals[0];
  const subsMonthly = s.subscriptions.reduce((sum, sub) => sum + sub.amount * monthlyFactor(sub.cycle), 0);
  const profileRows = s.profiles.map((p) => ({
    name: p.name,
    amountFormatted: fmtAbs(s.transactions.filter((t) => t.type === 'expense' && t.profileId === p.id && t.date.slice(0, 7) === monthKey(off)).reduce((sum, t) => sum + t.amount, 0)),
  }));

  const now = today();
  const last7 = [-6, -5, -4, -3, -2, -1, 0].map((offsetDays) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
    return toDateStr(dt);
  });
  const dayTotals = last7.map((ds) => s.transactions.filter((t) => t.date === ds && t.type === 'expense').reduce((sum, t) => sum + t.amount, 0));
  const trendLabels = last7.map((ds) => String(parseInt(ds.slice(8, 10), 10)));

  const pieLegend = computePie(s, off);
  // Newest first, and within a day the most recently added first (ledger
  // order) — same ordering as Activity.
  const ledgerPos = new Map(s.transactions.map((t, i) => [t.id, i]));
  const recentTx = s.transactions
    .filter((t) => t.date.slice(0, 7) === monthKey(off))
    .sort((a, b) => b.date.localeCompare(a.date) || ledgerPos.get(b.id)! - ledgerPos.get(a.id)!)
    .slice(0, 6)
    .map((t) => txView(s, t));

  const meName = s.profiles.find((p) => p.id === 'me')?.name || s.profiles[0]?.name || 'there';
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const weekTotal = dayTotals.reduce((sum, v) => sum + v, 0);
  const expenseTotal = pieLegend.length ? totals.expense : 0;
  const [chartW, setChartW] = React.useState(0);
  let d = 0;
  const next = () => (d += 60);

  const quick: { label: string; color: string; icon: string; onPress: () => void }[] = [
    { label: 'Expense', color: colors.expense, icon: 'M12 5v14M6 13l6 6 6-6', onPress: s.openExpenseModal },
    { label: 'Income', color: colors.income, icon: 'M12 19V5M6 11l6-6 6 6', onPress: s.openIncomeModal },
    { label: 'Transfer', color: colors.info, icon: 'M4 8h14l-3-3M20 16H6l3 3', onPress: s.openTransferModal },
    { label: 'Reports', color: colors.accent, icon: 'M5 19V11M12 19V5M19 19v-6', onPress: () => s.setDash('moreReports') },
  ];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <FadeIn delay={0}>
        <View style={styles.greetingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>{greeting} 👋</Text>
            <Text style={styles.meName} numberOfLines={1}>{meName}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PressableScale onPress={s.openSearch} style={styles.iconBtn} scaleTo={0.9}>
              <SearchIcon size={18} />
            </PressableScale>
            <PressableScale onPress={() => s.setDash('moreProfiles')} scaleTo={0.9}>
              <LinearGradient colors={gradients.accent} style={styles.avatar}>
                <Text style={styles.avatarText}>{meName.charAt(0).toUpperCase()}</Text>
              </LinearGradient>
            </PressableScale>
          </View>
        </View>

        <View style={styles.monthRow}>
          <PressableScale onPress={s.monthPrev} hitSlop={8} scaleTo={0.85} hapticKind="select" style={styles.monthArrow}>
            <ChevronLeft size={15} color={textAlpha(0.7)} />
          </PressableScale>
          <PressableScale onPress={s.openMonthPicker} style={styles.monthPill} scaleTo={0.95}>
            <Text style={styles.monthLabel}>{monthLabel(off)}</Text>
          </PressableScale>
          <PressableScale onPress={s.monthNext} hitSlop={8} scaleTo={0.85} hapticKind="select" style={styles.monthArrow}>
            <ChevronRight size={15} color={textAlpha(0.7)} />
          </PressableScale>
          {off !== 0 && (
            <PressableScale onPress={s.monthToday} style={styles.todayPill} scaleTo={0.9}>
              <Text style={styles.todayPillLabel}>Today</Text>
            </PressableScale>
          )}
        </View>
      </FadeIn>

      {s.widgets.balance && (
        <FadeIn delay={next()}>
          <Tilt3D style={{ marginBottom: 20 }} radius={28} maxTilt={9}>
          <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <Float style={styles.heroOrb} dx={18} dy={12} duration={7000} />
            <Float style={styles.heroOrb2} dx={-14} dy={-10} duration={5200} delay={800} />
            <View style={styles.heroLabelRow}>
              <Text style={styles.heroLabel}>Total balance</Text>
              <EyeToggle hidden={s.hideBalances} onPress={s.toggleHideBalances} size={18} />
            </View>
            <Text style={styles.balanceValue} numberOfLines={1} adjustsFontSizeToFit>
              <Text style={styles.balanceCurrency}>{s.currency}</Text>
              {s.hideBalances ? MASK : <CountUp value={totalBalance} format={fmtSigned} />}
            </Text>
            <View style={[styles.deltaChip, { backgroundColor: netUp ? tint(colors.income, 0.18) : tint(colors.expense, 0.18) }]}>
              <Text style={[styles.deltaText, { color: netUp ? '#8fe0a4' : '#ffa59a' }]}>
                {netUp ? '▲' : '▼'} {netDeltaText} net vs. {monthShort(off - 1)}
              </Text>
            </View>
            {s.widgets.incomeExpense && (
              <View style={styles.heroStats}>
                <View style={styles.heroStat}>
                  <View style={[styles.heroStatIcon, { backgroundColor: tint(colors.income, 0.22) }]}>
                    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none"><Path d="M12 19V5M6 11l6-6 6 6" stroke={colors.income} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroStatLabel}>Income</Text>
                    <Text style={styles.heroStatValue} numberOfLines={1}>{s.hideBalances ? s.currency + MASK : `+${s.currency}${fmtAbs(totals.income)}`}</Text>
                  </View>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <View style={[styles.heroStatIcon, { backgroundColor: tint(colors.expense, 0.22) }]}>
                    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none"><Path d="M12 5v14M6 13l6 6 6-6" stroke={colors.expense} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroStatLabel}>Expense</Text>
                    <Text style={styles.heroStatValue} numberOfLines={1}>{s.hideBalances ? s.currency + MASK : `−${s.currency}${fmtAbs(totals.expense)}`}</Text>
                  </View>
                </View>
              </View>
            )}
            {s.widgets.incomeExpense && <SpendBar income={totals.income} expense={totals.expense} />}
          </LinearGradient>
          </Tilt3D>
        </FadeIn>
      )}

      <FadeIn delay={next()}>
        <View style={styles.quickRow}>
          {quick.map((q) => (
            <PressableScale key={q.label} onPress={q.onPress} style={styles.quickBtn} scaleTo={0.9} tilt={16}>
              <View style={[styles.quickIcon, { backgroundColor: tint(q.color, 0.14), borderColor: tint(q.color, 0.28) }]}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                  <Path d={q.icon} stroke={q.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
              <Text style={styles.quickLabel}>{q.label}</Text>
            </PressableScale>
          ))}
        </View>
      </FadeIn>

      {dueRecurring.length > 0 && (
        <FadeIn delay={next()}>
          <Card onPress={() => s.setDash('moreRecurring')} style={[styles.widget, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <IconTile color={colors.warning} size={34}><GlyphPath d="M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4" color={colors.warning} /></IconTile>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{dueRecurring.length === 1 ? `${dueRecurring[0].title} is due` : `${dueRecurring.length} recurring items are due`}</Text>
              <Text style={styles.mutedTiny}>Tap to add or skip</Text>
            </View>
          </Card>
        </FadeIn>
      )}

      {activeAccounts(s).length > 0 && (
        <FadeIn delay={next()}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Accounts</Text>
            <PressableScale onPress={() => s.setDash('moreAccounts')} scaleTo={0.92}><Text style={styles.ghostLink}>See all</Text></PressableScale>
          </View>
          <View style={{ marginBottom: 24 }}>
            <WalletStack
              accounts={activeAccounts(s)}
              balances={balances}
              currency={s.currency}
              hidden={s.hideBalances}
              onOpen={s.openAccountDetail}
            />
          </View>
        </FadeIn>
      )}

      {s.widgets.budget && (
        <FadeIn delay={next()}>
          <Card onPress={s.goBudgets} style={styles.widget}>
            <View style={styles.widgetHead}>
              <IconTile color={colors.accent} size={34}><GlyphPath d="M4 12a8 8 0 1016 0 8 8 0 00-16 0zM12 4v8l5 3" color={colors.accent} /></IconTile>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Monthly budget</Text>
                <Text style={styles.mutedTiny}>{money(Math.max(0, budgetTotal - budgetSpent))} left · {s.budgets.length} budgets</Text>
              </View>
              <Text style={styles.widgetPct}>{budgetTotal ? Math.round((budgetSpent / budgetTotal) * 100) : 0}%</Text>
            </View>
            <ProgressBar pct={budgetTotal ? (budgetSpent / budgetTotal) * 100 : 0} />
            <View style={[styles.rowBetween, { marginTop: 8, marginBottom: 0 }]}>
              <Text style={styles.mutedTiny}>Spent {money(budgetSpent)}</Text>
              <Text style={styles.mutedTiny}>of {money(budgetTotal)}</Text>
            </View>
          </Card>
        </FadeIn>
      )}

      {(s.widgets.debts || s.widgets.subscriptions) && (
        <FadeIn delay={next()} style={styles.grid2}>
          {s.widgets.debts && (
            <Card onPress={s.goDebts} style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>I owe</Text>
              <Text style={[styles.gridValue, { color: colors.expense }]} numberOfLines={1}>{money(iOweTotal)}</Text>
              <View style={styles.miniDivider} />
              <Text style={styles.smallLabel}>Owed to me</Text>
              <Text style={[styles.gridValue, { color: colors.income }]} numberOfLines={1}>{money(owedToMeTotal)}</Text>
            </Card>
          )}
          {s.widgets.subscriptions && (
            <Card onPress={s.goSubscriptions} style={{ flex: 1, justifyContent: 'space-between' }}>
              <IconTile color={colors.info} size={34}><GlyphPath d="M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4" color={colors.info} /></IconTile>
              <View style={{ marginTop: 14 }}>
                <Text style={styles.smallLabel}>Subscriptions</Text>
                <Text style={styles.gridValue} numberOfLines={1}>{money(subsMonthly)}<Text style={styles.mutedSmall}>/mo</Text></Text>
                <Text style={styles.mutedTiny}>{s.subscriptions.length} active</Text>
              </View>
            </Card>
          )}
        </FadeIn>
      )}

      {s.widgets.bills && (
        <FadeIn delay={next()}>
          <Card onPress={s.goBills} style={styles.widget}>
            <View style={styles.widgetHead}>
              <IconTile color={colors.warning} size={34}><GlyphPath d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6" color={colors.warning} /></IconTile>
              <Text style={[styles.cardTitle, { flex: 1 }]}>Upcoming bills</Text>
              <View style={styles.countBadge}><Text style={styles.countBadgeText}>{upcomingBills.length}</Text></View>
            </View>
            {upcomingBills.slice(0, 3).map((b) => (
              <View key={b.id} style={styles.billRow}>
                <View style={styles.billDate}>
                  <Text style={[styles.billDateText, b.dueDate < todayIso && { color: colors.expense }]}>{/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate) ? dayFmt(b.dueDate) : '—'}</Text>
                </View>
                <Text style={[styles.rowSmall, { flex: 1 }]} numberOfLines={1}>{b.name}{b.dueDate < todayIso ? ' · overdue' : ''}</Text>
                <Text style={styles.rowSmallHeading}>{b.amountVaries ? 'Varies' : money(b.amount)}</Text>
              </View>
            ))}
            {upcomingBills.length === 0 && <Text style={styles.mutedTiny}>Nothing due soon. 🎉</Text>}
          </Card>
        </FadeIn>
      )}

      {((s.widgets.shopping && topList) || (s.widgets.goals && topGoal)) && (
        <FadeIn delay={next()} style={styles.grid2}>
          {s.widgets.goals && topGoal && (
            <Card onPress={s.goGoals} style={{ flex: 1 }}>
              <View style={{ alignItems: 'center', marginBottom: 10 }}>
                <Donut legend={[{ name: topGoal.name, color: 'accent', pct: topGoal.target > 0 ? Math.min(100, (topGoal.saved / topGoal.target) * 100) : 0 }]} size={78} stroke={9}>
                  <Text style={styles.ringPct}>{topGoal.target > 0 ? Math.min(100, Math.round((topGoal.saved / topGoal.target) * 100)) : 0}%</Text>
                </Donut>
              </View>
              <Text style={[styles.cardTitle, { textAlign: 'center' }]} numberOfLines={1}>{topGoal.name}</Text>
              <Text style={[styles.mutedTiny, { textAlign: 'center' }]} numberOfLines={1}>{s.currency}{fmtAbs(topGoal.saved)} saved</Text>
            </Card>
          )}
          {s.widgets.shopping && topList && (
            <Card onPress={s.goShopping} style={{ flex: 1, justifyContent: 'space-between' }}>
              <IconTile color={colors.teal300} size={34}><GlyphPath d="M5 7h14l-1.4 10.2a2 2 0 01-2 1.8H8.4a2 2 0 01-2-1.8L5 7zM9 7a3 3 0 016 0" color={colors.teal300} /></IconTile>
              <View style={{ marginTop: 14 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{topList.name}</Text>
                <Text style={[styles.mutedTiny, { marginBottom: 8 }]}>{topChecked} of {topList.items.length} picked</Text>
                <ProgressBar pct={topList.items.length ? (topChecked / topList.items.length) * 100 : 0} color={colors.teal300} />
              </View>
            </Card>
          )}
        </FadeIn>
      )}

      {s.widgets.profile && (
        <FadeIn delay={next()}>
          <Card style={styles.widget}>
            <Text style={[styles.cardTitle, { marginBottom: 12 }]}>Spending by profile</Text>
            {profileRows.map((row) => (
              <View key={row.name} style={styles.billRow}>
                <IconTile color={colors.accent} label={row.name.charAt(0).toUpperCase()} size={28} />
                <Text style={[styles.rowSmall, { flex: 1 }]}>{row.name}</Text>
                <Text style={styles.rowSmallHeading}>{s.currency}{row.amountFormatted}</Text>
              </View>
            ))}
          </Card>
        </FadeIn>
      )}

      <FadeIn delay={next()}>
        <Card style={styles.widget}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.smallLabel}>Last 7 days</Text>
              <Text style={styles.gridValue}>{s.currency}{fmtAbs(weekTotal)}</Text>
            </View>
            <View style={styles.liveChip}><View style={styles.liveDot} /><Text style={styles.liveText}>Spending</Text></View>
          </View>
          <View onLayout={(e) => setChartW(e.nativeEvent.layout.width)} style={{ marginTop: 6 }}>
            {chartW > 0 && <Sparkline values={dayTotals} width={chartW} height={96} />}
          </View>
          <View style={[styles.rowBetween, { marginBottom: 0, marginTop: 4 }]}>
            {trendLabels.map((lbl, i) => (
              <Text key={i} style={[styles.trendLabel, i === trendLabels.length - 1 && { color: colors.accent, fontFamily: fonts.headingSemibold }]}>{lbl}</Text>
            ))}
          </View>
        </Card>
      </FadeIn>

      <FadeIn delay={next()}>
        <Card style={[styles.widget, { flexDirection: 'row', gap: 18, alignItems: 'center' }]}>
          <Donut legend={pieLegend} size={120} stroke={14}>
            <Text style={styles.donutCaption}>Spent</Text>
            <Text style={styles.donutValue} numberOfLines={1} adjustsFontSizeToFit>{s.currency}{fmtCompact(expenseTotal)}</Text>
          </Donut>
          <View style={{ flex: 1, gap: 9 }}>
            <Text style={styles.cardTitle}>Where it went</Text>
            {pieLegend.slice(0, 5).map((row) => (
              <View key={row.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 3, backgroundColor: resolveColor(row.color) }} />
                <Text style={styles.legendName} numberOfLines={1}>{row.name}</Text>
                <Text style={styles.legendPct}>{row.pct}%</Text>
              </View>
            ))}
            {pieLegend.length === 0 && <Text style={styles.mutedTiny}>No expenses this month.</Text>}
          </View>
        </Card>
      </FadeIn>

      {s.widgets.recent && (
        <FadeIn delay={next()}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Recent activity</Text>
            <PressableScale onPress={s.viewAllActivity} scaleTo={0.92}><Text style={styles.ghostLink}>View all</Text></PressableScale>
          </View>
          <View style={styles.txList}>
            {recentTx.map((tx, i) => {
              return (
                <PressableScale
                  key={tx.id}
                  onPress={() => s.openTxDetail(tx.id)}
                  style={[styles.txRow, i > 0 && styles.txRowBorder]}
                  scaleTo={0.98}
                >
                  <IconTile color={resolveColor(tx.color)} label={tx.initial} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{tx.title}</Text>
                    <Text style={styles.mutedTiny} numberOfLines={1}>{tx.category} · {tx.date}</Text>
                  </View>
                  <Text style={[styles.txAmount, { color: tx.amountColor }]}>{tx.amountLabel}</Text>
                </PressableScale>
              );
            })}
            {recentTx.length === 0 && <EmptyState text="No transactions this month yet." />}
          </View>
        </FadeIn>
      )}
    </ScrollView>
  );
}

/**
 * Expense-vs-income bar: red share = what this month's spending ate of the
 * month's money in; the rest (green) is what's left. Paired with a text label
 * so it never relies on color alone.
 */
function SpendBar({ income, expense }: { income: number; expense: number }) {
  const total = income + expense;
  const spentPct = income > 0 ? Math.round((expense / income) * 100) : expense > 0 ? 100 : 0;
  const share = total > 0 ? expense / total : 0;
  const v = useAnimatedValue(share, 900);
  const label = total === 0
    ? 'No income or spending yet this month'
    : income === 0 ? 'Spending with no income this month'
    : spentPct > 100 ? `Spent ${spentPct}% of income — over by ${spentPct - 100}%`
    : `Spent ${spentPct}% of income · ${100 - spentPct}% left`;
  return (
    <View style={{ marginTop: 14 }}>
      <View style={styles.spendTrack} accessibilityLabel={label}>
        {total > 0 && (
          <>
            <Animated.View style={[styles.spendSeg, { backgroundColor: colors.expense, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
            <View style={[styles.spendSeg, { flex: 1, backgroundColor: colors.income }]} />
          </>
        )}
      </View>
      <Text style={styles.spendLabel}>{label}</Text>
    </View>
  );
}

function GlyphPath({ d, color }: { d: string; color: string }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Short label for the donut centre (৳12.4k) — display only, lists still use fmtAbs. */
function fmtCompact(n: number) {
  const a = Math.abs(n);
  if (a >= 10000000) return (a / 10000000).toFixed(1).replace(/\.0$/, '') + 'Cr';
  if (a >= 100000) return (a / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
  if (a >= 1000) return (a / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return fmtAbs(a);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 16, paddingBottom: 130 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  greeting: { fontSize: 13, color: textAlpha(0.55), marginBottom: 2 },
  meName: { fontFamily: fonts.headingBold, fontSize: 24, color: colors.text, letterSpacing: -0.5 },
  iconBtn: {
    width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center',
  },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.onAccent, fontFamily: fonts.headingBold, fontSize: 16 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  monthArrow: {
    width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.hairline,
  },
  monthPill: {
    height: 32, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.hairline, justifyContent: 'center',
  },
  monthLabel: { color: colors.text, fontFamily: fonts.headingSemibold, fontSize: 13 },
  todayPill: {
    height: 32, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', marginLeft: 'auto',
    backgroundColor: tint(colors.accent, 0.14), borderWidth: 1, borderColor: tint(colors.accent, 0.35),
  },
  todayPillLabel: { color: colors.accent, fontSize: 12, fontFamily: fonts.headingSemibold },

  hero: { borderRadius: 28, padding: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  heroOrb: { position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -70, top: -90, backgroundColor: 'rgba(240,171,252,0.16)' },
  heroOrb2: { position: 'absolute', width: 140, height: 140, borderRadius: 70, left: -50, bottom: -60, backgroundColor: 'rgba(196,181,253,0.14)' },
  spendTrack: { height: 8, borderRadius: 999, flexDirection: 'row', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)', gap: 2 },
  spendSeg: { height: '100%', borderRadius: 999 },
  spendLabel: { fontSize: 11.5, color: 'rgba(255,255,255,0.7)', marginTop: 8 },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  heroLabel: { fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', color: 'rgba(255,255,255,0.65)', fontFamily: fonts.bodyMedium },
  balanceValue: { fontFamily: fonts.headingBold, fontSize: 38, color: '#fff', letterSpacing: -1 },
  balanceCurrency: { fontFamily: fonts.headingSemibold, fontSize: 26, color: 'rgba(255,255,255,0.75)' },
  deltaChip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 10 },
  deltaText: { fontSize: 12, fontFamily: fonts.headingSemibold },
  heroStats: {
    flexDirection: 'row', alignItems: 'center', marginTop: 20, padding: 12, borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.22)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  heroStat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroStatIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  heroStatLabel: { fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  heroStatValue: { fontSize: 15, color: '#fff', fontFamily: fonts.headingSemibold },
  heroDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.1)', marginHorizontal: 10 },

  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 24 },
  quickBtn: { alignItems: 'center', gap: 8, width: '23%' },
  quickIcon: { width: 56, height: 56, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { color: textAlpha(0.8), fontSize: 12, fontFamily: fonts.bodyMedium },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontFamily: fonts.headingBold, fontSize: 17, color: colors.text, letterSpacing: -0.2 },

  widget: { marginBottom: 12 },
  widgetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  widgetPct: { fontFamily: fonts.headingBold, fontSize: 18, color: colors.accent },
  grid2: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  gridValue: { fontFamily: fonts.headingBold, fontSize: 19, color: colors.text, letterSpacing: -0.3, marginTop: 2 },
  miniDivider: { height: 1, backgroundColor: colors.divider, marginVertical: 10 },
  countBadge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: tint(colors.warning, 0.16), alignItems: 'center', justifyContent: 'center' },
  countBadgeText: { color: colors.warning, fontSize: 12, fontFamily: fonts.headingSemibold },
  billRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  billDate: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.surface3 },
  billDateText: { fontSize: 11, color: textAlpha(0.7), fontFamily: fonts.bodyMedium },
  ringPct: { fontFamily: fonts.headingBold, fontSize: 16, color: colors.text },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cardTitle: { fontFamily: fonts.headingSemibold, fontSize: 14.5, color: colors.text },
  smallLabel: { fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: textAlpha(0.5), fontFamily: fonts.bodyMedium },
  mutedSmall: { fontSize: 12, color: textAlpha(0.5), fontFamily: fonts.body },
  mutedTiny: { fontSize: 12, color: textAlpha(0.48), marginTop: 2 },
  rowSmall: { fontSize: 13.5, color: colors.text },
  rowSmallHeading: { fontFamily: fonts.headingSemibold, fontSize: 13.5, color: colors.text },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: tint(colors.accent, 0.12) },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  liveText: { fontSize: 11, color: colors.accent, fontFamily: fonts.bodyMedium },
  trendLabel: { fontSize: 11, color: textAlpha(0.4), flex: 1, textAlign: 'center' },
  donutCaption: { fontSize: 10, color: textAlpha(0.5), textTransform: 'uppercase', letterSpacing: 0.6 },
  donutValue: { fontFamily: fonts.headingBold, fontSize: 17, color: colors.text, maxWidth: 80 },
  legendName: { flex: 1, color: textAlpha(0.8), fontSize: 12.5 },
  legendPct: { fontSize: 12, color: colors.text, fontFamily: fonts.headingSemibold },
  ghostLink: { color: colors.accent, fontSize: 13, fontFamily: fonts.bodyMedium },
  txList: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.hairline, paddingHorizontal: 14, paddingVertical: 4 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  txRowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowTitle: { fontSize: 14.5, color: colors.text, fontFamily: fonts.bodyMedium },
  txAmount: { fontFamily: fonts.headingSemibold, fontSize: 14.5 },
});

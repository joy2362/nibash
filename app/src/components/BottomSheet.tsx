import React from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet, Modal, Animated, Easing, Platform, Dimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts, blackAlpha, shadow, textAlpha } from '../theme';
import { PressableScale } from './motion';

const NATIVE = Platform.OS !== 'web';

export function BottomSheet({
  visible, title, onClose, children, footer,
}: {
  visible: boolean; title: string; onClose: () => void; children: React.ReactNode;
  /** Rendered below the scrollable form area, outside the ScrollView, so the
   * primary action (Save/Add, and Delete/Cancel) is always on screen and
   * reachable without scrolling — a long form (e.g. Edit subscription: name,
   * amount, billing cycle, date, category, account, cancel) would otherwise
   * push it below the visible area of the `maxHeight`-capped sheet. */
  footer?: React.ReactNode;
}) {
  const v = React.useRef(new Animated.Value(0)).current;
  const h = Dimensions.get('window').height;

  React.useEffect(() => {
    if (visible) {
      v.setValue(0);
      Animated.spring(v, { toValue: 1, useNativeDriver: NATIVE, speed: 14, bounciness: 4 }).start();
    }
  }, [visible]);

  const close = () => {
    Animated.timing(v, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE })
      .start(() => onClose());
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close}>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: v }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        </Animated.View>
        <Animated.View
          style={[styles.sheet, {
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [h * 0.6, 0] }) }],
          }]}
        >
          <View style={styles.grabber} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>{title}</Text>
            <PressableScale onPress={close} hitSlop={10} scaleTo={0.88} style={styles.closeBtn}>
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Path d="M6 6l12 12M18 6L6 18" stroke={textAlpha(0.7)} strokeWidth={2.2} strokeLinecap="round" />
              </Svg>
            </PressableScale>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: blackAlpha(0.6) },
  sheet: {
    maxHeight: '90%', backgroundColor: colors.surface, borderTopLeftRadius: 28,
    borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30,
    borderWidth: 1, borderBottomWidth: 0, borderColor: colors.hairline, ...shadow.lg,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.neutral700, marginBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { fontFamily: fonts.headingBold, fontSize: 20, color: colors.text, letterSpacing: -0.3 },
  closeBtn: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface3,
    alignItems: 'center', justifyContent: 'center',
  },
});

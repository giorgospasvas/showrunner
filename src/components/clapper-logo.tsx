import { StyleSheet, View } from 'react-native';

import { Cinema } from '@/constants/theme';

/**
 * Showrunner logo — a plain, simplistic clapperboard:
 * thin outline, striped slate on top, empty board below.
 */
export function ClapperLogo({ size = 64 }: { size?: number }) {
  return (
    <View
      style={[
        styles.board,
        {
          width: size,
          height: size * 0.84,
          borderRadius: size * 0.16,
          borderWidth: Math.max(1.5, size * 0.035),
        },
      ]}>
      {/* Slate strip — three stripes, nothing else */}
      <View
        style={[
          styles.slate,
          { height: size * 0.24, gap: size * 0.11, paddingHorizontal: size * 0.15 },
        ]}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.stripe,
              { width: size * 0.13, height: size * 0.55, transform: [{ rotate: '24deg' }] },
            ]}
          />
        ))}
      </View>
      {/* Empty board with one subtle line */}
      <View style={styles.body}>
        <View style={[styles.line, { width: size * 0.52, borderRadius: size * 0.03 }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundColor: Cinema.cardAlt,
    borderColor: Cinema.blue,
    overflow: 'hidden',
  },
  slate: {
    backgroundColor: '#0A0F1C',
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  stripe: {
    backgroundColor: Cinema.sky,
    opacity: 0.9,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    height: 3,
    backgroundColor: Cinema.border,
  },
});

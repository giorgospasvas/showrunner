import { Pressable, StyleSheet, View } from 'react-native';

import { Cinema } from '@/constants/theme';

/**
 * 10-clapperboard rating control. Each slot is a miniature of the
 * Showrunner logo (outlined board, striped slate) so the rating
 * matches the app icon/branding.
 * Values: 0, 0.5, 1, ... 10. Left half tap = x.5, right half = x+1.
 * Tap the current value again to clear (when editable).
 */
interface StarRatingProps {
  value: number; // 0, 0.5, 1, ... 10
  onChange?: (value: number) => void;
  size?: number;
  editable?: boolean;
}

export const MAX_RATING = 10;

/** Tiny clapperboard drawn like the logo; `filled` uses the logo colors. */
export function MiniClapper({ size, filled }: { size: number; filled: boolean }) {
  const height = size * 0.84;
  return (
    <View
      style={[
        styles.miniBoard,
        {
          width: size,
          height,
          borderRadius: size * 0.18,
          borderWidth: Math.max(1.2, size * 0.06),
          borderColor: filled ? Cinema.blue : '#2A3A5C',
          backgroundColor: filled ? Cinema.cardAlt : 'transparent',
        },
      ]}>
      <View
        style={[
          styles.miniSlate,
          {
            height: height * 0.28,
            gap: size * 0.12,
            paddingHorizontal: size * 0.16,
            backgroundColor: filled ? '#0A0F1C' : 'transparent',
          },
        ]}>
        {[0, 1].map((i) => (
          <View
            key={i}
            style={{
              width: size * 0.14,
              height: size * 0.5,
              backgroundColor: filled ? Cinema.sky : '#2A3A5C',
              opacity: filled ? 0.9 : 0.55,
              transform: [{ rotate: '24deg' }],
            }}
          />
        ))}
      </View>
    </View>
  );
}

export function StarRating({ value, onChange, size = 24, editable = true }: StarRatingProps) {
  const slots = Array.from({ length: MAX_RATING }, (_, i) => i + 1);

  const handlePress = (slot: number, half: 'left' | 'right') => {
    if (!editable || !onChange) return;
    const next = half === 'left' ? slot - 0.5 : slot;
    if (next === value) onChange(0);
    else onChange(next);
  };

  return (
    <View style={styles.row}>
      {slots.map((slot) => {
        const fill = Math.min(1, Math.max(0, value - (slot - 1)));
        return (
          <View key={slot} style={[styles.slot, { width: size, height: size }]}>
            {/* empty clapperboard (dimmed base) */}
            <MiniClapper size={size} filled={false} />
            {/* filled portion (clipped) */}
            {fill > 0 && (
              <View
                style={[
                  styles.fillClip,
                  { width: size * fill, height: size },
                ]}>
                <View style={{ width: size, alignItems: 'center', justifyContent: 'center', height: size }}>
                  <MiniClapper size={size} filled />
                </View>
              </View>
            )}
            {/* touch targets */}
            <Pressable
              disabled={!editable}
              onPress={() => handlePress(slot, 'left')}
              style={[styles.half, styles.halfLeft]}
              accessibilityLabel={`Rate ${slot - 0.5} out of 10 clapperboards`}
            />
            <Pressable
              disabled={!editable}
              onPress={() => handlePress(slot, 'right')}
              style={[styles.half, styles.halfRight]}
              accessibilityLabel={`Rate ${slot} out of 10 clapperboards`}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 1,
  },
  slot: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBoard: {
    overflow: 'hidden',
  },
  miniSlate: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  fillClip: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
  },
  half: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '50%',
    zIndex: 2,
  },
  halfLeft: { left: 0 },
  halfRight: { right: 0 },
});

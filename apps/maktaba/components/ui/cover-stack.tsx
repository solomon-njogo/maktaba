import { Image, StyleSheet, Text, View } from 'react-native';

import { BORDER, MUTED, PAPER } from '@/constants/MaktabaPalette';

type CoverSource = {
  uri?: string | null;
  key?: string;
};

type Props = {
  covers: CoverSource[];
  max?: number;
  size?: 'sm' | 'md';
};

export function CoverStack({ covers, max = 3, size = 'md' }: Props) {
  const visible = covers.slice(0, max);
  const coverW = size === 'sm' ? 36 : 44;
  const coverH = size === 'sm' ? 54 : 66;
  const overlap = size === 'sm' ? 14 : 18;

  if (visible.length === 0) {
    return (
      <View
        style={[
          styles.placeholder,
          { width: coverW, height: coverH, borderRadius: 6 },
        ]}>
        <Text style={styles.placeholderText}>—</Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.stack,
        {
          width: coverW + overlap * (visible.length - 1),
          height: coverH,
        },
      ]}>
      {visible.map((cover, index) => {
        const style = [
          styles.cover,
          {
            width: coverW,
            height: coverH,
            left: index * overlap,
            zIndex: index + 1,
          },
        ];
        if (cover.uri) {
          return (
            <Image
              key={cover.key ?? `${cover.uri}-${index}`}
              source={{ uri: cover.uri }}
              style={style}
              resizeMode="cover"
            />
          );
        }
        return (
          <View
            key={cover.key ?? `empty-${index}`}
            style={[style, styles.placeholder]}>
            <Text style={styles.placeholderText}>Book</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: 'relative',
  },
  cover: {
    position: 'absolute',
    top: 0,
    borderRadius: 6,
    backgroundColor: PAPER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
  },
  placeholderText: {
    fontSize: 8,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
  },
});

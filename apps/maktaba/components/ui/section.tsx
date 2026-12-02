import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { INK } from '@/constants/MaktabaPalette';

type Props = {
  title: string;
  children: ReactNode;
  trailing?: ReactNode;
};

export function Section({ title, children, trailing }: Props) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {trailing}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: INK,
    letterSpacing: -0.3,
  },
});

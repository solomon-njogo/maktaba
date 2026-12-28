import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/design-system';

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
    marginBottom: theme.space.section,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.space.row,
    paddingHorizontal: theme.space.gutter,
  },
  title: {
    ...theme.type.title,
    fontWeight: '700',
  },
});

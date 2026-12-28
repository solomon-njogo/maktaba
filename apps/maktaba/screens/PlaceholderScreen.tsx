import { StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { theme } from '@/constants/design-system';

type Props = {
  title: string;
  description: string;
};

export default function PlaceholderScreen({ title, description }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text
        style={styles.description}
        lightColor={theme.color.muted}>
        {description}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...theme.presets.surface.screen,
    paddingHorizontal: theme.space.gutter,
    paddingTop: 24,
    gap: theme.space.sm,
  },
  title: {
    ...theme.type.title,
    fontSize: 28,
  },
  description: {
    ...theme.type.body,
    fontSize: 16,
    lineHeight: 24,
  },
});

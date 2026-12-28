import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  vertical?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Hairline({ vertical = false, style }: Props) {
  return (
    <View
      style={[
        vertical ? styles.vertical : styles.horizontal,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  horizontal: {
    height: 1,
    width: '100%',
    backgroundColor: colors.hairline,
  },
  vertical: {
    width: 1,
    height: '100%',
    backgroundColor: colors.hairline,
  },
});

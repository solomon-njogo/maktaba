import { Image, StyleSheet, View } from 'react-native';

const WORDMARK_ASPECT = 40 / 180;

type Props = {
  height?: number;
};

export function BrandWordmark({ height = 28 }: Props) {
  const width = Math.max(8, Math.round(height * WORDMARK_ASPECT));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Maktaba"
      style={styles.wrap}>
      <Image
        source={require('../../assets/brand/wordmark.png')}
        style={{ width, height }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
  },
});

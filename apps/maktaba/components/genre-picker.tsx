import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { theme } from "@/constants/design-system";
import { CURATED_GENRES } from "@/lib/genres";

const { color, radius, presets } = theme;

type Props = {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
};

export function GenrePicker({
  value,
  onChange,
  placeholder = "Select or type a genre",
}: Props) {
  const normalized = value.trim().toLowerCase();

  return (
    <View style={styles.container}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={color.muted}
        style={styles.input}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        keyboardShouldPersistTaps="handled"
      >
        {CURATED_GENRES.map((genre) => {
          const active = normalized === genre.toLowerCase();
          return (
            <Pressable
              key={genre}
              onPress={() => onChange(active ? "" : genre)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {genre}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  input: {
    ...presets.control.field,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 6,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.card,
  },
  chipActive: {
    backgroundColor: color.accent,
    borderColor: color.accent,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
    color: color.ink,
  },
  chipTextActive: {
    color: color.onAccent,
  },
});

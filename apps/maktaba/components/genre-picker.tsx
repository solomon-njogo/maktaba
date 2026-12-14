import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  ON_ACCENT,
} from "@/constants/MaktabaPalette";
import { CURATED_GENRES } from "@/lib/genres";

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
        placeholderTextColor={MUTED}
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
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 6,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD,
  },
  chipActive: {
    backgroundColor: ACCENT,
    borderColor: ACCENT,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
    color: INK,
  },
  chipTextActive: {
    color: ON_ACCENT,
  },
});

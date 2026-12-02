import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLibrary, usePendingQueue } from "@/components/library-provider";
import {
  BORDER,
  CARD,
  INK,
  MUTED,
  PAPER,
} from "@/constants/MaktabaPalette";
import { countDestinations, pickReadingCard, shelfCounts } from "@/lib/shelf";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books, ready } = useLibrary();
  const { status } = usePendingQueue();
  const pendingCount = status.pendingCount;
  const counts = shelfCounts(books);
  const reading = pickReadingCard(books);

  const countByKey: Record<string, number> = {
    shelf: counts.shelf,
    borrowed: counts.borrowed,
    tbr: counts.tbr,
    toBuy: counts.toBuy,
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 16 }]}>
      <Text style={styles.brand}>Maktaba</Text>

      {pendingCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/pending")}
          style={({ pressed }) => [
            styles.pendingBanner,
            pressed && styles.cardPressed,
          ]}>
          <Text style={styles.pendingBannerTitle}>
            {pendingCount} change{pendingCount === 1 ? "" : "s"} waiting to sync
          </Text>
          <Text style={styles.pendingBannerHint}>Tap to review the queue</Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={!reading?.ISBN}
        onPress={() => {
          if (reading?.ISBN) router.push(`/books/${reading.ISBN}`);
        }}
        style={({ pressed }) => [
          styles.readingCard,
          pressed && reading?.ISBN && styles.cardPressed,
        ]}>
        <Text style={styles.sectionLabel}>Currently reading</Text>
        {reading ? (
          <>
            <Text style={styles.bookTitle} numberOfLines={2}>
              {reading.Title}
            </Text>
            <Text style={styles.bookAuthor} numberOfLines={1}>
              {reading.Author}
            </Text>
          </>
        ) : (
          <Text style={styles.placeholder}>
            {ready ? "No book in progress" : "Loading your library…"}
          </Text>
        )}
      </Pressable>

      <Text style={styles.sectionLabel}>Your library</Text>
      <View style={styles.tiles}>
        {countDestinations.map((dest) => (
          <Pressable
            key={dest.key}
            accessibilityRole="button"
            onPress={() => router.push(dest.href)}
            style={({ pressed }) => [styles.tile, pressed && styles.cardPressed]}>
            <Text style={styles.tileCount}>{countByKey[dest.key] ?? 0}</Text>
            <Text style={styles.tileLabel}>{dest.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.footer}>
        <Link href="/design-system" asChild>
          <Pressable accessibilityRole="link" hitSlop={8}>
            <Text style={styles.footerLink}>Design system</Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  brand: {
    fontSize: 32,
    fontWeight: "700",
    color: INK,
    letterSpacing: -0.5,
    marginBottom: 24,
  },
  pendingBanner: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: MUTED,
  },
  pendingBannerTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: INK,
    marginBottom: 4,
  },
  pendingBannerHint: {
    fontSize: 14,
    color: MUTED,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: MUTED,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  readingCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    marginBottom: 28,
    minHeight: 100,
    justifyContent: "center",
  },
  bookTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: INK,
    marginBottom: 4,
  },
  bookAuthor: {
    fontSize: 15,
    color: MUTED,
  },
  placeholder: {
    fontSize: 16,
    color: MUTED,
    fontStyle: "italic",
  },
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  tile: {
    width: "47%",
    flexGrow: 1,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  tileCount: {
    fontSize: 28,
    fontWeight: "700",
    color: INK,
    marginBottom: 4,
  },
  tileLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: MUTED,
  },
  cardPressed: {
    opacity: 0.92,
  },
  footer: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingTop: 24,
  },
  footerLink: {
    fontSize: 13,
    color: MUTED,
    textDecorationLine: "underline",
  },
});
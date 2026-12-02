import { useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLibrary, usePendingQueue } from "@/components/library-provider";
import {
  ACCENT,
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
  const { books, ready, syncNow } = useLibrary();
  const { status } = usePendingQueue();
  const [refreshing, setRefreshing] = useState(false);
  const pendingCount = status.pendingCount;
  const counts = shelfCounts(books);
  const reading = pickReadingCard(books);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }

  const countByKey: Record<string, number> = {
    shelf: counts.shelf,
    borrowed: counts.borrowed,
    tbr: counts.tbr,
    toBuy: counts.toBuy,
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing || status.syncing}
          onRefresh={() => void handleRefresh()}
          tintColor={ACCENT}
          colors={[ACCENT]}
        />
      }>
      <Text style={styles.brand}>Maktaba</Text>

      {status.lastError && pendingCount === 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleRefresh()}
          style={({ pressed }) => [
            styles.errorBanner,
            pressed && styles.cardPressed,
          ]}>
          <Text style={styles.errorBannerTitle}>Couldn’t sync library</Text>
          <Text style={styles.errorBannerHint}>
            {status.lastError} · Tap to retry
          </Text>
        </Pressable>
      ) : null}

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
          <View style={styles.readingRow}>
            {reading.coverUrl || reading.Thumbnail ? (
              <Image
                source={{ uri: reading.coverUrl ?? reading.Thumbnail }}
                style={styles.readingCover}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.readingCover, styles.coverPlaceholder]}>
                <Text style={styles.coverPlaceholderText}>Book</Text>
              </View>
            )}
            <View style={styles.readingMeta}>
              <Text style={styles.bookTitle} numberOfLines={2}>
                {reading.Title}
              </Text>
              <Text style={styles.bookAuthor} numberOfLines={1}>
                {reading.Author}
              </Text>
            </View>
          </View>
        ) : (
          <Text style={styles.placeholder}>
            {!ready || (status.syncing && books.length === 0)
              ? "Loading your library…"
              : "No book in progress"}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  brand: {
    fontSize: 32,
    fontWeight: "700",
    color: INK,
    letterSpacing: -0.5,
    marginBottom: 24,
  },
  errorBanner: {
    backgroundColor: "#FDF5F5",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5C4C4",
    padding: 14,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: "#8B3A3A",
  },
  errorBannerTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#8B3A3A",
    marginBottom: 4,
  },
  errorBannerHint: {
    fontSize: 13,
    color: MUTED,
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
  readingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  readingCover: {
    width: 64,
    height: 96,
    borderRadius: 8,
    backgroundColor: PAPER,
  },
  coverPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverPlaceholderText: {
    fontSize: 11,
    fontWeight: "600",
    color: MUTED,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  readingMeta: {
    flex: 1,
    minWidth: 0,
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
});
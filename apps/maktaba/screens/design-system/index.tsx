import { useState, type ReactNode } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ACCENT,
  ACCENT_SOFT,
  BORDER,
  CARD,
  INK,
  MUTED,
  ON_ACCENT,
  PAPER,
  STATUS_COLORS,
} from '@/constants/MaktabaPalette';
import { BOOK_STATUSES, STATUS_META } from '@/lib/status';
import type { BookStatus } from '@/types/books';

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {description ? (
          <Text style={styles.sectionDescription}>{description}</Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Swatch({ name, color }: { name: string; color: string }) {
  return (
    <View style={styles.swatch}>
      <View style={[styles.swatchChip, { backgroundColor: color }]} />
      <Text style={styles.swatchLabel} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.swatchHex} numberOfLines={1}>
        {color}
      </Text>
    </View>
  );
}

function StatusSwatch({
  name,
  background,
  foreground,
}: {
  name: string;
  background: string;
  foreground: string;
}) {
  return (
    <View style={styles.swatch}>
      <View style={[styles.swatchChip, { backgroundColor: background }]}>
        <Text style={[styles.swatchStatusLabel, { color: foreground }]}>
          {name}
        </Text>
      </View>
      <Text style={styles.swatchLabel} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

function StatusChip({ status }: { status: BookStatus }) {
  const { background, foreground } = STATUS_COLORS[status];
  return (
    <View style={[styles.statusChip, { backgroundColor: background, borderColor: background }]}>
      <Text style={[styles.statusChipText, { color: foreground }]}>
        {STATUS_META[status].label}
      </Text>
    </View>
  );
}

function BookRowSample() {
  const status: BookStatus = 'Reading';
  const { background, foreground } = STATUS_COLORS[status];
  return (
    <View style={styles.bookRow}>
      <View style={styles.bookRowText}>
        <Text style={styles.bookRowTitle} numberOfLines={2}>
          Piranesi
        </Text>
        <Text style={styles.bookRowAuthor} numberOfLines={1}>
          Susanna Clarke
        </Text>
      </View>
      <View
        style={[
          styles.bookRowPill,
          { backgroundColor: background, borderColor: background },
        ]}>
        <Text style={[styles.bookRowStatus, { color: foreground }]}>{status}</Text>
      </View>
    </View>
  );
}

export default function DesignSystemScreen() {
  const insets = useSafeAreaInsets();
  const [isbn, setIsbn] = useState('');

  const surfaceSwatches = [
    { name: 'PAPER', color: PAPER },
    { name: 'INK', color: INK },
    { name: 'MUTED', color: MUTED },
    { name: 'CARD', color: CARD },
    { name: 'BORDER', color: BORDER },
    { name: 'ACCENT', color: ACCENT },
    { name: 'ACCENT_SOFT', color: ACCENT_SOFT },
    { name: 'ON_ACCENT', color: ON_ACCENT },
  ] as const;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 },
      ]}
      keyboardShouldPersistTaps="handled">
      <View style={styles.pageHeader}>
        <Text style={styles.brand}>Maktaba</Text>
        <Text style={styles.h1}>Design system</Text>
        <Text style={styles.lead}>
          Native token lab for the warm light shell — palette, type, controls, and
          library composites. Use MaktabaPalette and STATUS_COLORS instead of ad hoc
          hex values.
        </Text>
      </View>

      <View style={styles.divider} />

      <Section
        title="Color"
        description="Canvas, ink, surfaces, and status chips.">
        <Text style={styles.subLabel}>Surfaces</Text>
        <View style={styles.swatchGrid}>
          {surfaceSwatches.map((item) => (
            <Swatch key={item.name} name={item.name} color={item.color} />
          ))}
        </View>
        <Text style={[styles.subLabel, styles.subLabelSpaced]}>Status</Text>
        <View style={styles.swatchGrid}>
          {BOOK_STATUSES.map((status) => {
            const tokens = STATUS_COLORS[status];
            return (
              <StatusSwatch
                key={status}
                name={STATUS_META[status].label}
                background={tokens.background}
                foreground={tokens.foreground}
              />
            );
          })}
          <StatusSwatch
            name="Borrowed"
            background={STATUS_COLORS.Borrowed.background}
            foreground={STATUS_COLORS.Borrowed.foreground}
          />
        </View>
      </Section>

      <Section title="Type" description="System UI type; Space Mono for ISBNs.">
        <View style={styles.typeCard}>
          <Text style={styles.h1Sample}>Heading 1 — Library titles</Text>
          <Text style={styles.h2Sample}>Heading 2 — Screen headers</Text>
          <Text style={styles.bodySample}>
            Body copy on PAPER. Use MUTED for supporting lines and keep tap targets
            at least 44pt on primary actions.
          </Text>
          <Text style={styles.monoSample}>ISBN 978-0-00-000000-0</Text>
        </View>
      </Section>

      <Section title="Controls" description="Buttons, chips, fields, and alerts.">
        <Text style={styles.subLabel}>Buttons</Text>
        <View style={styles.buttonRow}>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              styles.buttonPrimary,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.buttonPrimaryText}>Primary</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              styles.buttonSecondary,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.buttonSecondaryText}>Secondary</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              styles.buttonOutline,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.buttonOutlineText}>Outline</Text>
          </Pressable>
        </View>

        <Text style={[styles.subLabel, styles.subLabelSpaced]}>Status chips</Text>
        <View style={styles.chipRow}>
          {BOOK_STATUSES.map((status) => (
            <StatusChip key={status} status={status} />
          ))}
          <View
            style={[
              styles.statusChip,
              {
                backgroundColor: STATUS_COLORS.Borrowed.background,
                borderColor: STATUS_COLORS.Borrowed.background,
              },
            ]}>
            <Text
              style={[
                styles.statusChipText,
                { color: STATUS_COLORS.Borrowed.foreground },
              ]}>
              Borrowed
            </Text>
          </View>
        </View>

        <Text style={[styles.subLabel, styles.subLabelSpaced]}>Field</Text>
        <Text style={styles.fieldLabel}>ISBN</Text>
        <TextInput
          value={isbn}
          onChangeText={setIsbn}
          placeholder="978…"
          placeholderTextColor={MUTED}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />

        <Text style={[styles.subLabel, styles.subLabelSpaced]}>Alert</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(
              'Remove this title?',
              'Soft-deleted books stay hidden for 30 days, then are removed permanently.',
              [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive' }]
            )
          }
          style={({ pressed }) => [
            styles.button,
            styles.buttonOutline,
            styles.buttonAlert,
            pressed && styles.buttonPressed,
          ]}>
          <Text style={styles.buttonOutlineText}>Show confirm alert</Text>
        </Pressable>
      </Section>

      <Section
        title="Components"
        description="Library list row — title, author, status pill.">
        <BookRowSample />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  content: {
    paddingHorizontal: 20,
    gap: 36,
  },
  pageHeader: {
    gap: 8,
  },
  brand: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  h1: {
    fontSize: 32,
    fontWeight: '700',
    color: INK,
    letterSpacing: -0.5,
  },
  lead: {
    fontSize: 15,
    lineHeight: 22,
    color: MUTED,
    maxWidth: 480,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: BORDER,
    marginTop: -20,
  },
  section: {
    gap: 14,
  },
  sectionHeader: {
    gap: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: INK,
  },
  sectionDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: MUTED,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subLabelSpaced: {
    marginTop: 4,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  swatch: {
    width: '30%',
    minWidth: 96,
    flexGrow: 1,
    gap: 6,
  },
  swatchChip: {
    height: 56,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  swatchStatusLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  swatchLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: INK,
  },
  swatchHex: {
    fontSize: 10,
    fontFamily: 'SpaceMono',
    color: MUTED,
  },
  typeCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    gap: 12,
  },
  h1Sample: {
    fontSize: 28,
    fontWeight: '700',
    color: INK,
  },
  h2Sample: {
    fontSize: 22,
    fontWeight: '700',
    color: INK,
  },
  bodySample: {
    fontSize: 16,
    lineHeight: 24,
    color: INK,
  },
  monoSample: {
    fontSize: 14,
    fontFamily: 'SpaceMono',
    color: MUTED,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  button: {
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: ACCENT,
  },
  buttonSecondary: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
  },
  buttonOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: BORDER,
  },
  buttonAlert: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  buttonPrimaryText: {
    color: ON_ACCENT,
    fontSize: 15,
    fontWeight: '600',
  },
  buttonSecondaryText: {
    color: INK,
    fontSize: 15,
    fontWeight: '600',
  },
  buttonOutlineText: {
    color: INK,
    fontSize: 15,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.88,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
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
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
  },
  bookRowText: {
    flex: 1,
    minWidth: 0,
  },
  bookRowTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: INK,
    marginBottom: 2,
  },
  bookRowAuthor: {
    fontSize: 14,
    color: MUTED,
  },
  bookRowPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  bookRowStatus: {
    fontSize: 12,
    fontWeight: '600',
  },
});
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

import { BrandWordmark } from '@/components/ui/brand-wordmark';
import { theme } from '@/constants/design-system';
import { BOOK_STATUSES, STATUS_META } from '@/lib/status';
import type { BookStatus } from '@/types/books';

const { color, type, space, radius, presets, STATUS_COLORS } = theme;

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

function Swatch({ name, swatch }: { name: string; swatch: string }) {
  return (
    <View style={styles.swatch}>
      <View style={[styles.swatchChip, { backgroundColor: swatch }]} />
      <Text style={styles.swatchLabel} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.swatchHex} numberOfLines={1}>
        {swatch}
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
  const tokens = STATUS_COLORS[status];
  return (
    <View
      style={[
        styles.statusChip,
        { backgroundColor: tokens.background, borderColor: tokens.background },
      ]}>
      <Text style={[styles.statusChipText, { color: tokens.foreground }]}>
        {STATUS_META[status].label}
      </Text>
    </View>
  );
}

function BookRowSample() {
  const status: BookStatus = 'Reading';
  const tokens = STATUS_COLORS[status];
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
          { backgroundColor: tokens.background, borderColor: tokens.background },
        ]}>
        <Text style={[styles.bookRowStatus, { color: tokens.foreground }]}>
          {status}
        </Text>
      </View>
    </View>
  );
}

export default function DesignSystemScreen() {
  const insets = useSafeAreaInsets();
  const [isbn, setIsbn] = useState('');

  const surfaceSwatches = [
    { name: 'paper', swatch: color.paper },
    { name: 'ink', swatch: color.ink },
    { name: 'muted', swatch: color.muted },
    { name: 'card', swatch: color.card },
    { name: 'border', swatch: color.border },
    { name: 'accent', swatch: color.accent },
    { name: 'accentSoft', swatch: color.accentSoft },
    { name: 'onAccent', swatch: color.onAccent },
  ] as const;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + 32,
        },
      ]}
      keyboardShouldPersistTaps="handled">
      <View style={styles.pageHeader}>
        <BrandWordmark />
        <Text style={styles.h1}>Design system</Text>
        <Text style={styles.lead}>
          Parent tokens live in constants/design-system. Screens and components
          inherit by spreading theme.type, theme.space, and theme.presets.
        </Text>
      </View>

      <View style={styles.divider} />

      <Section
        title="Color"
        description="White canvas, black ink, system gray fills. Status is fill weight.">
        <Text style={styles.subLabel}>Surfaces</Text>
        <View style={styles.swatchGrid}>
          {surfaceSwatches.map((item) => (
            <Swatch key={item.name} name={item.name} swatch={item.swatch} />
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

      <Section
        title="Type"
        description="theme.type — largeTitle, title, body, footnote. Mono for ISBNs.">
        <View style={styles.typeCard}>
          <Text style={styles.h1Sample}>Large title</Text>
          <Text style={styles.h2Sample}>Title</Text>
          <Text style={styles.bodySample}>
            Body sits on white. Secondary lines use system gray. Primary actions
            are black fills with white type, at least 44pt tall.
          </Text>
          <Text style={styles.monoSample}>ISBN 978-0-00-000000-0</Text>
        </View>
      </Section>

      <Section title="Controls" description="theme.presets.control">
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
          placeholderTextColor={color.muted}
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
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive' },
              ]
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
    ...presets.surface.screen,
  },
  content: {
    paddingHorizontal: space.gutter,
    gap: 36,
  },
  pageHeader: {
    gap: space.sm,
  },
  h1: {
    ...type.largeTitle,
  },
  lead: {
    ...type.body,
    color: color.muted,
    maxWidth: 480,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.border,
    marginTop: -space.gutter,
  },
  section: {
    gap: space.row,
  },
  sectionHeader: {
    gap: space.xs,
  },
  sectionTitle: {
    ...type.title,
  },
  sectionDescription: {
    ...type.secondary,
  },
  subLabel: {
    ...type.caption,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subLabelSpaced: {
    marginTop: space.xs,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  swatch: {
    width: '30%',
    minWidth: 96,
    flexGrow: 1,
    gap: 6,
  },
  swatchChip: {
    height: 56,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  swatchStatusLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  swatchLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: color.ink,
  },
  swatchHex: {
    fontSize: 10,
    fontFamily: 'SpaceMono',
    color: color.muted,
  },
  typeCard: {
    ...presets.surface.card,
    padding: space.lg,
    gap: space.md,
  },
  h1Sample: {
    ...type.largeTitle,
  },
  h2Sample: {
    ...type.title,
  },
  bodySample: {
    ...type.body,
  },
  monoSample: {
    ...type.footnote,
    fontFamily: 'SpaceMono',
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  button: {
    ...presets.control.base,
  },
  buttonPrimary: {
    ...presets.control.primary,
  },
  buttonSecondary: {
    ...presets.control.secondary,
  },
  buttonOutline: {
    ...presets.control.outline,
  },
  buttonAlert: {
    alignSelf: 'flex-start',
    marginTop: space.xs,
  },
  buttonPrimaryText: {
    ...presets.control.primaryText,
  },
  buttonSecondaryText: {
    ...presets.control.secondaryText,
  },
  buttonOutlineText: {
    ...presets.control.outlineText,
  },
  buttonPressed: {
    opacity: 0.88,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  statusChip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.chip,
    borderWidth: 1,
  },
  statusChipText: {
    ...type.label,
  },
  fieldLabel: {
    ...type.label,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    ...presets.control.field,
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    ...presets.surface.card,
    padding: space.row,
  },
  bookRowText: {
    flex: 1,
    minWidth: 0,
  },
  bookRowTitle: {
    ...type.body,
    fontWeight: '600',
    marginBottom: 2,
  },
  bookRowAuthor: {
    ...type.footnote,
  },
  bookRowPill: {
    paddingHorizontal: 10,
    paddingVertical: space.xs,
    borderRadius: radius.chip,
    borderWidth: 1,
  },
  bookRowStatus: {
    ...type.caption,
  },
});

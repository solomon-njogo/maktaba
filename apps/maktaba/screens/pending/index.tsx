import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePendingQueue } from '@/components/library-provider';
import { theme } from '@/constants/design-system';
import {
  clearQueuedOps,
  dropQueuedOp,
  moveQueuedOp,
} from '@/lib/offline/books-repository';
import { retryOutboxNow } from '@/lib/offline/sync';
import type { BookCreatePayload, OutboxOp, OutboxOpType } from '@/lib/offline/types';

const { color, type, space, radius, presets } = theme;

const OP_LABEL: Record<OutboxOpType, string> = {
  create: 'Add',
  update: 'Update',
  delete: 'Remove',
};

const FIELD_LABEL: Record<keyof BookCreatePayload, string> = {
  ISBN: 'ISBN',
  Title: 'Title',
  Author: 'Author',
  Genre: 'Genre',
  Description: 'Synopsis',
  Thumbnail: 'Cover',
  Status: 'Status',
  StartDate: 'Started',
  EndDate: 'Finished',
  Borrowed: 'Borrowed',
  BorrowedBy: 'Borrowed by',
  BorrowedOn: 'Borrowed on',
  BorrowedUntil: 'Borrowed until',
};

function formatTimestamp(ms: number) {
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatTimeOnly(ms: number) {
  return new Date(ms).toLocaleTimeString(undefined, {
    timeStyle: 'short',
  });
}

function payloadSummary(payload?: BookCreatePayload) {
  if (!payload) return null;
  const parts = (Object.keys(payload) as Array<keyof BookCreatePayload>)
    .filter((key) => payload[key] !== undefined && payload[key] !== '')
    .map((key) => `${FIELD_LABEL[key]}: ${payload[key]}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

type QueueItemProps = {
  op: OutboxOp;
  title?: string;
  author?: string;
  index: number;
  total: number;
  busy: boolean;
  onMove: (id: string, direction: -1 | 1) => void;
  onRetry: (id: string) => void;
  onDrop: (id: string) => void;
  onOpenBook?: (isbn: string) => void;
};

function QueueItem({
  op,
  title,
  author,
  index,
  total,
  busy,
  onMove,
  onRetry,
  onDrop,
  onOpenBook,
}: QueueItemProps) {
  const summary = payloadSummary(op.payload);
  const heading = title || op.isbn;
  const canOpen = op.type !== 'delete' && onOpenBook;
  const needsTitle =
    Boolean(op.paused) && op.type === 'create' && !op.payload?.Title?.trim();

  return (
    <View style={styles.itemCard}>
      <View style={styles.itemHeader}>
        <View style={styles.itemHeading}>
          {canOpen ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => onOpenBook(op.isbn)}>
              <Text style={styles.itemTitleLink} numberOfLines={2}>
                {heading}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.itemTitle} numberOfLines={2}>
              {heading}
            </Text>
          )}
          <Text style={styles.itemAuthor} numberOfLines={1}>
            {author || 'Unknown author'}
          </Text>
        </View>
        <View style={styles.badges}>
          {op.paused ? (
            <View style={[styles.badge, styles.badgeDanger]}>
              <Text style={styles.badgeDangerText}>Needs attention</Text>
            </View>
          ) : null}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{OP_LABEL[op.type]}</Text>
          </View>
        </View>
      </View>

      <View style={styles.itemMeta}>
        <Text style={styles.metaLine}>ISBN {op.isbn}</Text>
        <Text style={styles.metaLine}>
          Queued {formatTimestamp(op.queuedAt ?? op.createdAt)}
        </Text>
        {summary ? <Text style={styles.metaLine}>{summary}</Text> : null}
        {!op.paused && (op.attempts ?? 0) > 0 ? (
          <Text style={styles.metaLine}>
            Attempts: {op.attempts}
            {op.nextRetryAt
              ? ` · Next retry ${formatTimeOnly(op.nextRetryAt)}`
              : ''}
          </Text>
        ) : null}
        {op.lastError ? (
          <Text style={styles.errorLine}>{op.lastError}</Text>
        ) : null}
      </View>

      <View style={styles.itemActions}>
        <Pressable
          accessibilityLabel={`Move ${heading} up`}
          disabled={busy || index === 0}
          onPress={() => onMove(op.id, -1)}
          style={({ pressed }) => [
            styles.iconBtn,
            (busy || index === 0) && styles.btnDisabled,
            pressed && !busy && index !== 0 && styles.btnPressed,
          ]}>
          <Text style={styles.iconBtnText}>↑</Text>
        </Pressable>
        <Pressable
          accessibilityLabel={`Move ${heading} down`}
          disabled={busy || index === total - 1}
          onPress={() => onMove(op.id, 1)}
          style={({ pressed }) => [
            styles.iconBtn,
            (busy || index === total - 1) && styles.btnDisabled,
            pressed && !busy && index !== total - 1 && styles.btnPressed,
          ]}>
          <Text style={styles.iconBtnText}>↓</Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => onRetry(op.id)}
          style={({ pressed }) => [
            styles.actionBtn,
            busy && styles.btnDisabled,
            pressed && !busy && styles.btnPressed,
          ]}>
          <Text style={styles.actionBtnText}>Retry</Text>
        </Pressable>
        {needsTitle && canOpen ? (
          <Pressable
            onPress={() => onOpenBook(op.isbn)}
            style={({ pressed }) => [
              styles.actionBtn,
              pressed && styles.btnPressed,
            ]}>
            <Text style={styles.actionBtnText}>Add title</Text>
          </Pressable>
        ) : null}
        <Pressable
          disabled={busy}
          onPress={() => onDrop(op.id)}
          style={({ pressed }) => [
            styles.actionBtn,
            styles.dropBtn,
            busy && styles.btnDisabled,
            pressed && !busy && styles.btnPressed,
          ]}>
          <Text style={styles.dropBtnText}>Drop</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function PendingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { ops, ready, status, bookFor } = usePendingQueue();
  const [busy, setBusy] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);

  const disabled = busy || syncingNow || status.syncing;
  const hasOpErrors = ops.some((op) => Boolean(op.lastError));
  const syncing = syncingNow || status.syncing;

  async function handleMove(id: string, direction: -1 | 1) {
    setBusy(true);
    try {
      await moveQueuedOp(id, direction);
    } catch {
      Alert.alert('Could not reorder', 'Could not reorder the queue.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncNow() {
    setSyncingNow(true);
    try {
      await retryOutboxNow();
    } catch {
      Alert.alert('Sync failed', 'Could not sync the queue.');
    } finally {
      setSyncingNow(false);
    }
  }

  async function handleRetryItem(id: string) {
    setBusy(true);
    try {
      await retryOutboxNow(id);
    } catch {
      Alert.alert('Retry failed', 'Could not retry that item.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDrop(id: string) {
    setBusy(true);
    try {
      await dropQueuedOp(id);
    } catch {
      Alert.alert('Drop failed', 'Could not drop that item.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    setBusy(true);
    try {
      await clearQueuedOps();
    } catch {
      Alert.alert('Clear failed', 'Could not clear the queue.');
    } finally {
      setBusy(false);
    }
  }

  function confirmDrop(id: string) {
    Alert.alert(
      'Drop this change?',
      'This item will be removed from the queue and will not sync.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Drop',
          style: 'destructive',
          onPress: () => void handleDrop(id),
        },
      ]
    );
  }

  function confirmClear() {
    Alert.alert(
      'Clear the pending queue?',
      'These changes will not sync. Unsynced new titles are removed from this device. Other books keep their last saved library state after the next sync.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear queue',
          style: 'destructive',
          onPress: () => void handleClear(),
        },
      ]
    );
  }

  const listHeader = (
    <View style={styles.headerBlock}>
      <Text style={styles.subtitle}>
        Local changes waiting to sync
        {ops.length > 0 ? ` · ${ops.length}` : ''}.
      </Text>
      {status.syncing || status.pendingCount > 0 ? (
        <View style={styles.statusRow}>
          {syncing ? (
            <View style={styles.statusChip}>
              <ActivityIndicator color={color.muted} size="small" />
              <Text style={styles.statusText}>Syncing…</Text>
            </View>
          ) : null}
          {status.pendingCount > 0 && !syncing ? (
            <Text style={styles.statusText}>
              {status.pendingCount} pending
              {status.pausedCount
                ? ` · ${status.pausedCount} need attention`
                : ''}
            </Text>
          ) : null}
        </View>
      ) : null}
      {status.lastError && !hasOpErrors ? (
        <Text style={styles.globalError}>{status.lastError}</Text>
      ) : null}
      {ops.length > 0 ? (
        <View style={styles.headerActions}>
          <Pressable
            disabled={disabled}
            onPress={() => void handleSyncNow()}
            style={({ pressed }) => [
              styles.primaryBtn,
              disabled && styles.btnDisabled,
              pressed && !disabled && styles.btnPressed,
            ]}>
            {syncing ? (
              <>
                <ActivityIndicator color={color.onAccent} size="small" />
                <Text style={styles.primaryBtnText}>Syncing…</Text>
              </>
            ) : (
              <Text style={styles.primaryBtnText}>Retry all</Text>
            )}
          </Pressable>
          <Pressable
            disabled={disabled}
            onPress={confirmClear}
            style={({ pressed }) => [
              styles.secondaryBtn,
              disabled && styles.btnDisabled,
              pressed && !disabled && styles.btnPressed,
            ]}>
            <Text style={styles.secondaryBtnText}>Clear all</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      {!ready ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={color.muted} />
          <Text style={styles.loadingText}>Loading queue…</Text>
        </View>
      ) : ops.length === 0 ? (
        <View style={styles.emptyWrap}>
          {listHeader}
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing waiting to sync</Text>
            <Text style={styles.emptyBody}>
              Changes you make offline show up here until they reach the library.
            </Text>
          </View>
        </View>
      ) : (
        <FlatList
          data={ops}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 24 },
          ]}
          ListHeaderComponent={listHeader}
          renderItem={({ item, index }) => {
            const book = bookFor(item.isbn);
            return (
              <QueueItem
                op={item}
                title={book?.Title}
                author={book?.Author}
                index={index}
                total={ops.length}
                busy={disabled}
                onMove={handleMove}
                onRetry={(id) => void handleRetryItem(id)}
                onDrop={confirmDrop}
                onOpenBook={(isbn) => router.push(`/books/${isbn}`)}
              />
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...presets.surface.screen,
  },
  listContent: {
    paddingHorizontal: space.gutter,
  },
  headerBlock: {
    paddingHorizontal: space.gutter,
    paddingBottom: space.lg,
    gap: space.sm,
  },
  subtitle: {
    ...type.secondary,
    lineHeight: 22,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  statusText: {
    ...type.footnote,
  },
  globalError: {
    ...type.footnote,
    color: color.ink,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: space.xs,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    ...presets.control.primary,
    paddingVertical: 10,
    paddingHorizontal: space.lg,
    borderRadius: 10,
    minHeight: undefined,
  },
  primaryBtnText: {
    ...presets.control.primaryText,
  },
  secondaryBtn: {
    ...presets.control.secondary,
    paddingVertical: 10,
    paddingHorizontal: space.lg,
    borderRadius: 10,
    minHeight: undefined,
  },
  secondaryBtnText: {
    ...presets.control.secondaryText,
    fontWeight: '500',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space.gutter,
    paddingTop: space.lg,
  },
  loadingText: {
    ...type.secondary,
  },
  emptyWrap: {
    flex: 1,
    paddingHorizontal: 0,
  },
  emptyCard: {
    marginHorizontal: space.gutter,
    borderWidth: 1,
    borderColor: color.border,
    borderStyle: 'dashed',
    borderRadius: radius.control,
    padding: 24,
    backgroundColor: color.card,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: color.ink,
    marginBottom: space.sm,
    textAlign: 'center',
  },
  emptyBody: {
    ...type.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  itemCard: {
    ...presets.surface.card,
    padding: space.row,
    marginBottom: space.md,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
    marginBottom: 10,
  },
  itemHeading: {
    flex: 1,
    minWidth: 0,
  },
  itemTitle: {
    ...type.body,
    fontWeight: '600',
    marginBottom: space.xs,
  },
  itemTitleLink: {
    ...type.body,
    fontWeight: '600',
    color: color.ink,
    textDecorationLine: 'underline',
    marginBottom: space.xs,
  },
  itemAuthor: {
    ...type.footnote,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    maxWidth: '45%',
  },
  badge: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 6,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  badgeText: {
    ...type.caption,
    fontWeight: '500',
  },
  badgeDanger: {
    borderColor: color.ink,
    backgroundColor: color.paper,
  },
  badgeDangerText: {
    ...type.caption,
    color: color.ink,
  },
  itemMeta: {
    gap: space.xs,
    marginBottom: space.md,
  },
  metaLine: {
    ...type.caption,
    fontWeight: '500',
    lineHeight: 18,
  },
  errorLine: {
    ...type.caption,
    fontWeight: '500',
    color: color.ink,
    lineHeight: 18,
  },
  itemActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
  },
  iconBtn: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.paper,
  },
  iconBtnText: {
    fontSize: 18,
    color: color.ink,
  },
  actionBtn: {
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.paper,
  },
  actionBtnText: {
    ...type.footnote,
    fontWeight: '500',
    color: color.ink,
  },
  dropBtn: {
    marginLeft: 'auto',
    borderColor: color.ink,
    backgroundColor: color.paper,
  },
  dropBtnText: {
    ...type.footnote,
    fontWeight: '600',
    color: color.ink,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnPressed: {
    opacity: 0.88,
  },
});
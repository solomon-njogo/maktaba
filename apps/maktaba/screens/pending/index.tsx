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
import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  PAPER,
} from '@/constants/MaktabaPalette';
import {
  clearQueuedOps,
  dropQueuedOp,
  moveQueuedOp,
} from '@/lib/offline/books-repository';
import { retryOutboxNow } from '@/lib/offline/sync';
import type { BookCreatePayload, OutboxOp, OutboxOpType } from '@/lib/offline/types';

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
  TotalPages: 'Total pages',
  CurrentPage: 'Current page',
  Format: 'Format',
  Notes: 'Notes',
  RereadCount: 'Rereads',
  RereadDates: 'Reread dates',
  LoanHistory: 'Loan history',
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
              <ActivityIndicator color={MUTED} size="small" />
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
                <ActivityIndicator color={PAPER} size="small" />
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
          <ActivityIndicator color={MUTED} />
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
    flex: 1,
    backgroundColor: PAPER,
  },
  listContent: {
    paddingHorizontal: 20,
  },
  headerBlock: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 8,
  },
  subtitle: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    fontSize: 14,
    color: MUTED,
  },
  globalError: {
    fontSize: 14,
    color: '#8B3A3A',
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ACCENT,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: PAPER,
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD,
  },
  secondaryBtnText: {
    color: INK,
    fontSize: 15,
    fontWeight: '500',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  loadingText: {
    fontSize: 15,
    color: MUTED,
  },
  emptyWrap: {
    flex: 1,
    paddingHorizontal: 0,
  },
  emptyCard: {
    marginHorizontal: 20,
    borderWidth: 1,
    borderColor: BORDER,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 24,
    backgroundColor: CARD,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: INK,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 15,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 22,
  },
  itemCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  itemHeading: {
    flex: 1,
    minWidth: 0,
  },
  itemTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: INK,
    marginBottom: 4,
  },
  itemTitleLink: {
    fontSize: 17,
    fontWeight: '600',
    color: INK,
    textDecorationLine: 'underline',
    marginBottom: 4,
  },
  itemAuthor: {
    fontSize: 14,
    color: MUTED,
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
    borderColor: BORDER,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: MUTED,
  },
  badgeDanger: {
    borderColor: '#E5C4C4',
    backgroundColor: '#FDF5F5',
  },
  badgeDangerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8B3A3A',
  },
  itemMeta: {
    gap: 4,
    marginBottom: 12,
  },
  metaLine: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 18,
  },
  errorLine: {
    fontSize: 12,
    color: '#8B3A3A',
    lineHeight: 18,
  },
  itemActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PAPER,
  },
  iconBtnText: {
    fontSize: 18,
    color: INK,
  },
  actionBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: PAPER,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '500',
    color: INK,
  },
  dropBtn: {
    marginLeft: 'auto',
    borderColor: '#E5C4C4',
    backgroundColor: '#FDF5F5',
  },
  dropBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8B3A3A',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnPressed: {
    opacity: 0.88,
  },
});
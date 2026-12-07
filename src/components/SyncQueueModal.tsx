import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { computeAttendanceSummary } from "@/lib/attendanceService";
import type { SyncJobStatus, SyncQueueItem } from "@/lib/offlineStorage";
import { useClasses } from "@/context/classes-context";

interface SyncQueueModalProps {
  visible: boolean;
  onClose: () => void;
}

export function formatRelativeSyncTime(timestamp: number | null): string {
  if (!timestamp) {
    return "Not synced yet";
  }

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) {
    return "Just now";
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  return new Date(timestamp).toLocaleDateString();
}

function getJobStatusMeta(status: SyncJobStatus): {
  label: string;
  bg: string;
  text: string;
} {
  switch (status) {
    case "syncing":
      return { label: "Syncing...", bg: "#EEF2FF", text: "#4F46E5" };
    case "conflict_locked":
      return { label: "Locked by Admin", bg: "#FEF2F2", text: "#B91C1C" };
    case "failed":
      return { label: "Sync Failed", bg: "#FEF2F2", text: "#B91C1C" };
    case "pending":
    default:
      return { label: "Queued Offline", bg: "#FFFBEB", text: "#B45309" };
  }
}

export function SyncQueueModal({ visible, onClose }: SyncQueueModalProps) {
  const {
    isOnline,
    isSyncing,
    outboxItems,
    lastSyncedAt,
    recentSessions,
    syncNow,
    retrySyncItem,
    discardSyncItem,
  } = useClasses();

  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const handleManualSync = async () => {
    setSyncNotice(null);
    const result = await syncNow(true);
    if (result.stoppedOffline) {
      setSyncNotice("Still offline. Items will sync automatically when connected.");
    } else if (result.syncedCount > 0 && result.remainingCount === 0) {
      setSyncNotice(`Synced ${result.syncedCount} queued item(s) successfully.`);
    } else if (result.conflictCount > 0 || result.failedCount > 0) {
      setSyncNotice(
        "Some items need attention (e.g., locked by Admin). Review below."
      );
    } else if (result.remainingCount === 0) {
      setSyncNotice("Everything is up to date.");
    }
  };

  const renderQueueItem = (item: SyncQueueItem) => {
    const statusMeta = getJobStatusMeta(item.status);
    const showActions =
      item.status === "failed" || item.status === "conflict_locked";

    let title = "Profile Display Name";
    let subtitle = "";

    if (item.type === "attendance") {
      const summary = computeAttendanceSummary(item.records);
      title = `${item.classDoc.name} (${item.classDoc.subject})`;
      subtitle = `${item.date} · ${summary.present} Present · ${summary.absent} Absent${
        summary.late > 0 ? ` · ${summary.late} Late` : ""
      }`;
    } else {
      subtitle = `Update teacher name to "${item.name}"`;
    }

    return (
      <View key={item.id} style={styles.itemCard}>
        <View style={styles.itemTopRow}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {title}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusMeta.text }]}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        <Text style={styles.itemSubtitle}>{subtitle}</Text>

        {item.lastError ? (
          <View style={styles.itemErrorBox}>
            <Ionicons name="alert-circle-outline" size={14} color="#B91C1C" />
            <Text style={styles.itemErrorText}>{item.lastError}</Text>
          </View>
        ) : null}

        {showActions && (
          <View style={styles.itemActionsRow}>
            <Pressable
              style={({ pressed }) => [
                styles.retryBtn,
                pressed && styles.pressed,
              ]}
              onPress={() => void retrySyncItem(item.id)}
            >
              <Ionicons name="refresh" size={14} color="#4F46E5" />
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.discardBtn,
                pressed && styles.pressed,
              ]}
              onPress={() => void discardSyncItem(item.id)}
            >
              <Ionicons name="trash-outline" size={14} color="#B91C1C" />
              <Text style={styles.discardBtnText}>Discard</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Offline Sync Center</Text>
            <View style={styles.connRow}>
              <View
                style={[
                  styles.connDot,
                  { backgroundColor: isOnline ? "#10B981" : "#F59E0B" },
                ]}
              />
              <Text style={styles.connText}>
                {isOnline ? "Online" : "Offline"} · Last sync:{" "}
                {formatRelativeSyncTime(lastSyncedAt)}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && styles.pressed,
            ]}
            accessibilityLabel="Close sync center"
          >
            <Ionicons name="close" size={20} color="#334155" />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          {/* Action Card */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryInfo}>
              <Text style={styles.summaryTitle}>
                {outboxItems.length === 0
                  ? "All Changes Synced"
                  : `${outboxItems.length} Pending Update${
                      outboxItems.length === 1 ? "" : "s"
                    }`}
              </Text>
              <Text style={styles.summarySubtitle}>
                {outboxItems.length === 0
                  ? "All saved attendance and profile changes are uploaded."
                  : isOnline
                    ? "Tap Sync Now to upload queued items immediately."
                    : "Items are safely stored on this device and will upload automatically once online."}
              </Text>
            </View>

            <Pressable
              onPress={() => void handleManualSync()}
              disabled={isSyncing}
              style={({ pressed }) => [
                styles.syncNowBtn,
                isSyncing && styles.syncNowBtnDisabled,
                pressed && !isSyncing && styles.pressed,
              ]}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
              )}
              <Text style={styles.syncNowBtnText}>
                {isSyncing
                  ? "Syncing..."
                  : isOnline
                    ? "Sync Now"
                    : "Check & Sync Now"}
              </Text>
            </Pressable>
          </View>

          {syncNotice ? (
            <View style={styles.noticeBox}>
              <Ionicons
                name="information-circle-outline"
                size={16}
                color="#4F46E5"
              />
              <Text style={styles.noticeText}>{syncNotice}</Text>
            </View>
          ) : null}

          {/* Outbox Items */}
          <Text style={styles.sectionHeader}>PENDING OUTBOX QUEUE</Text>
          {outboxItems.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="checkmark-done-circle" size={24} color="#10B981" />
              <Text style={styles.emptyText}>No queued items waiting.</Text>
            </View>
          ) : (
            <View style={styles.listGap}>
              {outboxItems.map(renderQueueItem)}
            </View>
          )}

          {/* Cached Attendance History (14-Day Window) */}
          <Text style={[styles.sectionHeader, { marginTop: 22 }]}>
            RECENT CACHED ATTENDANCE (OFFLINE VIEW)
          </Text>
          {recentSessions.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="calendar-outline" size={22} color="#94A3B8" />
              <Text style={styles.emptyText}>
                No cached attendance sessions available yet.
              </Text>
            </View>
          ) : (
            <View style={styles.listGap}>
              {recentSessions.slice(0, 12).map((session) => (
                <View key={session.id} style={styles.historyCard}>
                  <View style={styles.itemTopRow}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {session.className} ({session.subject})
                    </Text>
                    <Text style={styles.historyDate}>{session.date}</Text>
                  </View>
                  <Text style={styles.itemSubtitle}>
                    Present: {session.summary.present} · Absent:{" "}
                    {session.summary.absent}
                    {session.summary.late > 0
                      ? ` · Late: ${session.summary.late}`
                      : ""}
                    {session.isLocked ? " · Locked" : ""}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },
  connRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  connDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  connText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.78,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 36,
  },
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 16,
    gap: 12,
  },
  summaryInfo: {
    gap: 4,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  summarySubtitle: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
  },
  syncNowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    paddingVertical: 11,
    gap: 8,
  },
  syncNowBtnDisabled: {
    opacity: 0.55,
  },
  syncNowBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#4338CA",
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  emptyBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  listGap: {
    gap: 10,
  },
  itemCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 6,
  },
  historyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 4,
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  historyDate: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4F46E5",
  },
  itemSubtitle: {
    fontSize: 12,
    color: "#64748B",
  },
  statusBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  itemErrorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: "#FEF2F2",
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
  },
  itemErrorText: {
    flex: 1,
    fontSize: 12,
    color: "#B91C1C",
  },
  itemActionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4F46E5",
  },
  discardBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  discardBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#B91C1C",
  },
});

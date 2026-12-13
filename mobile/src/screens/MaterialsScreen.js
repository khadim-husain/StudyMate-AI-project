import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { DocumentCard } from '../components/DocumentCard';
import { EmptyState } from '../components/EmptyState';
import { formatFileSize } from '../utils/formatters';

const FILTERS = ['All', 'Processing', 'Completed', 'Failed'];
const SORT_OPTIONS = [
  { key: 'newest', label: 'Newest' },
  { key: 'oldest', label: 'Oldest' },
  { key: 'name', label: 'Name' },
];
const MAX_PDF_BYTES = 20 * 1024 * 1024;

export const MaterialsScreen = ({ navigation }) => {
  const {
    documents,
    refreshDocuments,
    addDocument,
    renameDocument,
    retryDocument,
    removeDocument,
    setActiveDocumentContext,
    themeColors,
    isDark,
  } = useApp();

  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const [activeFilter, setActiveFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [retryingIds, setRetryingIds] = useState({});

  // Action menu & Rename / Delete Modals
  const [actionDoc, setActionDoc] = useState(null);
  const [renameDocTarget, setRenameDocTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameError, setRenameError] = useState('');

  const [deleteDocTarget, setDeleteDocTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Upload Bottom Sheet Modal State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedPdf, setSelectedPdf] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const uploadAbortRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const statusCounts = useMemo(() => {
    const counts = { All: documents.length, Processing: 0, Completed: 0, Failed: 0 };
    documents.forEach((doc) => {
      const s = (doc.status || '').toLowerCase();
      if (s === 'completed') counts.Completed += 1;
      else if (s === 'failed') counts.Failed += 1;
      else counts.Processing += 1;
    });
    return counts;
  }, [documents]);

  const filteredAndSortedDocs = useMemo(() => {
    const list = documents.filter((doc) => {
      const statusLower = (doc.status || '').toLowerCase();
      let matchesFilter = true;
      if (activeFilter === 'Completed') {
        matchesFilter = statusLower === 'completed';
      } else if (activeFilter === 'Processing') {
        matchesFilter = statusLower.includes('process') || statusLower === 'pending';
      } else if (activeFilter === 'Failed') {
        matchesFilter = statusLower === 'failed';
      }

      const matchesQuery =
        !debouncedQuery ||
        (doc.title || '').toLowerCase().includes(debouncedQuery) ||
        (doc.subject && doc.subject.toLowerCase().includes(debouncedQuery));
      return matchesFilter && matchesQuery;
    });

    const sorted = [...list];
    if (sortBy === 'name') {
      sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sortBy === 'oldest') {
      sorted.sort((a, b) => {
        const ta = a.createdAtRaw ? new Date(a.createdAtRaw).getTime() : 0;
        const tb = b.createdAtRaw ? new Date(b.createdAtRaw).getTime() : 0;
        return ta - tb;
      });
    } else {
      sorted.sort((a, b) => {
        const ta = a.createdAtRaw ? new Date(a.createdAtRaw).getTime() : 0;
        const tb = b.createdAtRaw ? new Date(b.createdAtRaw).getTime() : 0;
        return tb - ta;
      });
    }
    return sorted;
  }, [documents, activeFilter, debouncedQuery, sortBy]);

  const handleDocumentPress = (doc) => {
    setActiveDocumentContext(doc);
    navigation.navigate(ROUTES.DOCUMENT_DETAILS, { documentId: doc.id });
  };

  const handleRefresh = async () => {
    if (!refreshDocuments) return;
    setRefreshing(true);
    try {
      await refreshDocuments();
    } finally {
      setRefreshing(false);
    }
  };

  const handleRetryDoc = async (doc) => {
    if (!doc?.id || retryingIds[doc.id]) return;
    setRetryingIds((prev) => ({ ...prev, [doc.id]: true }));
    try {
      await retryDocument(doc.id);
    } finally {
      setRetryingIds((prev) => {
        const next = { ...prev };
        delete next[doc.id];
        return next;
      });
    }
  };

  // Upload Bottom Sheet Handlers
  const openUploadModal = () => {
    setSelectedPdf(null);
    setUploadError('');
    setUploadProgress(0);
    setIsUploadModalOpen(true);
  };

  const closeUploadModal = () => {
    if (isUploading && uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    setIsUploading(false);
    setIsUploadModalOpen(false);
    setSelectedPdf(null);
    setUploadError('');
    setUploadProgress(0);
  };

  const handlePickPdfForSheet = async () => {
    if (isUploading) return;
    setUploadError('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets?.length > 0) {
        const file = result.assets[0];
        const fileName = file.name || file.fileName || 'Study_Document.pdf';
        const mimeType = (file.mimeType || '').toLowerCase();
        const fileSize = Number(file.size ?? file.file?.size ?? 0);

        if (!fileName.toLowerCase().endsWith('.pdf') && !mimeType.includes('pdf')) {
          setUploadError('Only PDF (.pdf) documents are supported.');
          return;
        }
        if (fileSize > MAX_PDF_BYTES) {
          setUploadError('PDF file exceeds the maximum limit of 20 MB.');
          return;
        }

        setSelectedPdf({
          uri: file.uri,
          name: fileName,
          size: fileSize,
          type: file.mimeType || 'application/pdf',
          file: file.file,
        });
      }
    } catch (err) {
      setUploadError(err.message || 'Unable to select PDF file.');
    }
  };

  const handleConfirmUpload = async () => {
    if (!selectedPdf || isUploading) return;
    setUploadError('');
    setIsUploading(true);
    setUploadProgress(8);

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const uploadedDoc = await api.documents.upload(selectedPdf, {
        signal: controller.signal,
        onProgress: (pct) => setUploadProgress(pct),
      });
      setUploadProgress(100);
      addDocument(uploadedDoc);
      setActiveDocumentContext(uploadedDoc);
      await refreshDocuments();
      setIsUploading(false);
      setIsUploadModalOpen(false);
      setSelectedPdf(null);
      navigation.navigate(ROUTES.DOCUMENT_DETAILS, { documentId: uploadedDoc.id });
    } catch (err) {
      if (err?.isCallerAborted || err?.name === 'AbortError') {
        setUploadError('Upload cancelled.');
      } else {
        setUploadError(err.message || 'Failed to upload PDF. Please check your connection and try again.');
      }
      setIsUploading(false);
      setUploadProgress(0);
    } finally {
      uploadAbortRef.current = null;
    }
  };

  // Rename Handlers
  const startRename = (doc) => {
    setActionDoc(null);
    setRenameDocTarget(doc);
    setRenameValue(doc.title || '');
    setRenameError('');
  };

  const handleSubmitRename = async () => {
    const clean = renameValue.trim();
    if (!clean) {
      setRenameError('Document name cannot be empty.');
      return;
    }
    setIsRenaming(true);
    const res = await renameDocument(renameDocTarget.id, clean);
    setIsRenaming(false);
    if (res.success) {
      setRenameDocTarget(null);
    } else {
      setRenameError(res.error || 'Could not rename document.');
    }
  };

  // Delete Handlers
  const startDelete = (doc) => {
    setActionDoc(null);
    setDeleteDocTarget(doc);
  };

  const handleConfirmDelete = async () => {
    if (!deleteDocTarget || isDeleting) return;
    setIsDeleting(true);
    const res = await removeDocument(deleteDocTarget.id);
    setIsDeleting(false);
    if (res?.success !== false) {
      setDeleteDocTarget(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.navigate(ROUTES.TAB_HOME);
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Study Materials</Text>
            <Text style={styles.headerCount}>
              {documents.length} {documents.length === 1 ? 'document' : 'documents'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={handleRefresh}
            disabled={refreshing}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <Ionicons name="refresh-outline" size={22} color={themeColors.textPrimary} />
            )}
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchBar, !isDark && SHADOWS.subtle]}>
          <Ionicons name="search-outline" size={18} color={themeColors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search study PDFs by title..."
            placeholderTextColor={themeColors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            autoCapitalize="none"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={themeColors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          {FILTERS.map((item) => {
            const isActive = activeFilter === item;
            const count = statusCounts[item] ?? 0;
            return (
              <TouchableOpacity
                key={item}
                style={[styles.filterPill, isActive && styles.filterPillActive]}
                onPress={() => setActiveFilter(item)}
                activeOpacity={0.75}
              >
                <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                  {item} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Sort & Result Count Bar */}
        <View style={styles.sortRow}>
          <Text style={styles.showingText}>
            Showing {filteredAndSortedDocs.length}
          </Text>
          <View style={styles.sortChips}>
            {SORT_OPTIONS.map((opt) => {
              const selected = sortBy === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.sortPill, selected && styles.sortPillActive]}
                  onPress={() => setSortBy(opt.key)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.sortPillText, selected && styles.sortPillTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Document List */}
        <FlatList
          data={filteredAndSortedDocs}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <DocumentCard
              document={item}
              retrying={Boolean(retryingIds[item.id])}
              onPress={() => handleDocumentPress(item)}
              onRetry={handleRetryDoc}
              onMorePress={(doc) => setActionDoc(doc)}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon={debouncedQuery || activeFilter !== 'All' ? 'search-outline' : 'document-text-outline'}
              title={
                debouncedQuery || activeFilter !== 'All'
                  ? 'No Matching Documents'
                  : 'No Study Materials Yet'
              }
              subtitle={
                debouncedQuery || activeFilter !== 'All'
                  ? 'Try adjusting your search query or status filter.'
                  : "Tap '+' below to upload your first textbook, lecture notes, or PDF."
              }
              actionLabel={
                debouncedQuery || activeFilter !== 'All' ? 'Clear Filters' : 'Upload PDF'
              }
              onAction={() => {
                if (debouncedQuery || activeFilter !== 'All') {
                  setSearchQuery('');
                  setActiveFilter('All');
                } else {
                  openUploadModal();
                }
              }}
            />
          }
        />

        {/* Floating Action Button (+) */}
        <TouchableOpacity
          style={[styles.fab, SHADOWS.glow]}
          onPress={openUploadModal}
          activeOpacity={0.85}
          accessibilityLabel="Upload PDF"
        >
          <Ionicons name="add" size={28} color={COLORS.textWhite} />
        </TouchableOpacity>
      </View>

      {/* Upload PDF Bottom Sheet Modal */}
      <Modal
        visible={isUploadModalOpen}
        transparent
        animationType="slide"
        onRequestClose={closeUploadModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.sheetContainer}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Upload Study PDF</Text>
              <TouchableOpacity onPress={closeUploadModal} style={styles.closeModalBtn}>
                <Ionicons name="close" size={22} color={themeColors.textSecondary} />
              </TouchableOpacity>
            </View>

            {!selectedPdf ? (
              <TouchableOpacity
                style={styles.sheetDropzone}
                onPress={handlePickPdfForSheet}
                activeOpacity={0.8}
              >
                <View style={styles.sheetIconCircle}>
                  <Ionicons name="cloud-upload-outline" size={32} color={COLORS.primary} />
                </View>
                <Text style={styles.sheetDropTitle}>Select PDF Document</Text>
                <Text style={styles.sheetDropSub}>
                  Supported format: .pdf up to 20 MB
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.selectedPdfCard}>
                <View style={styles.pdfIconBox}>
                  <Ionicons name="document-text" size={24} color="#EF4444" />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.selectedPdfName} numberOfLines={1}>
                    {selectedPdf.name}
                  </Text>
                  <Text style={styles.selectedPdfSize}>
                    {formatFileSize(selectedPdf.size)}
                  </Text>
                </View>
                {!isUploading ? (
                  <TouchableOpacity onPress={handlePickPdfForSheet}>
                    <Text style={styles.changePdfText}>Change</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}

            {isUploading ? (
              <View style={styles.uploadProgressBox}>
                <View style={styles.uploadProgressRow}>
                  <Text style={styles.uploadProgressLabel}>
                    {uploadProgress < 95 ? 'Uploading PDF...' : 'Indexing & processing pages...'}
                  </Text>
                  <Text style={styles.uploadProgressPct}>{uploadProgress}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${uploadProgress}%` }]} />
                </View>
              </View>
            ) : null}

            {uploadError ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={COLORS.danger} style={{ marginRight: 6 }} />
                <Text style={styles.errorText}>{uploadError}</Text>
              </View>
            ) : null}

            <View style={styles.sheetActionsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={closeUploadModal}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelBtnText}>
                  {isUploading ? 'Cancel Upload' : 'Cancel'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.uploadSubmitBtn,
                  (!selectedPdf || isUploading) && { opacity: 0.55 },
                ]}
                onPress={handleConfirmUpload}
                disabled={!selectedPdf || isUploading}
                activeOpacity={0.85}
              >
                {isUploading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.uploadSubmitText}>Upload & Analyze</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Quick Actions Modal */}
      <Modal
        visible={Boolean(actionDoc)}
        transparent
        animationType="fade"
        onRequestClose={() => setActionDoc(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setActionDoc(null)}
        >
          <View style={styles.actionSheet}>
            <Text style={styles.actionSheetTitle} numberOfLines={1}>
              {actionDoc?.title}
            </Text>

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                const target = actionDoc;
                setActionDoc(null);
                if (target) handleDocumentPress(target);
              }}
            >
              <Ionicons name="open-outline" size={19} color={themeColors.textPrimary} />
              <Text style={styles.actionRowText}>Open Document Details</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => startRename(actionDoc)}
            >
              <Ionicons name="pencil-outline" size={19} color={COLORS.primary} />
              <Text style={styles.actionRowText}>Rename Document</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                const target = actionDoc;
                setActionDoc(null);
                if (target) handleRetryDoc(target);
              }}
            >
              <Ionicons name="refresh-outline" size={19} color="#0EA5E9" />
              <Text style={styles.actionRowText}>Reprocess & Index PDF</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionRow, { borderBottomWidth: 0 }]}
              onPress={() => startDelete(actionDoc)}
            >
              <Ionicons name="trash-outline" size={19} color={COLORS.danger} />
              <Text style={[styles.actionRowText, { color: COLORS.danger }]}>Delete Document</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Rename Modal */}
      <Modal
        visible={Boolean(renameDocTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameDocTarget(null)}
      >
        <View style={styles.centerModalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Rename Document</Text>
            <TextInput
              style={styles.dialogInput}
              value={renameValue}
              onChangeText={(txt) => {
                setRenameValue(txt);
                setRenameError('');
              }}
              placeholder="Document title"
              placeholderTextColor={themeColors.textMuted}
              autoFocus
            />
            {renameError ? <Text style={styles.dialogError}>{renameError}</Text> : null}
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.dialogCancelBtn}
                onPress={() => setRenameDocTarget(null)}
                disabled={isRenaming}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dialogConfirmBtn}
                onPress={handleSubmitRename}
                disabled={isRenaming}
              >
                {isRenaming ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.dialogConfirmText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={Boolean(deleteDocTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteDocTarget(null)}
      >
        <View style={styles.centerModalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Delete Document?</Text>
            <Text style={styles.dialogSub}>
              "{deleteDocTarget?.title}" and its extracted chunks will be permanently removed.
            </Text>
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.dialogCancelBtn}
                onPress={() => setDeleteDocTarget(null)}
                disabled={isDeleting}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogConfirmBtn, { backgroundColor: COLORS.danger }]}
                onPress={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.dialogConfirmText}>Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    container: {
      flex: 1,
      paddingHorizontal: 20,
      paddingTop: 10,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 52,
      marginBottom: 10,
    },
    backBtn: {
      padding: 4,
    },
    headerCenter: {
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: SIZES.fontLg,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    headerCount: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      marginTop: 1,
    },
    refreshBtn: {
      padding: 4,
      width: 30,
      alignItems: 'flex-end',
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      paddingHorizontal: 14,
      height: 46,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
    },
    searchInput: {
      flex: 1,
      fontSize: SIZES.fontSm,
      color: colors.textPrimary,
      marginLeft: 8,
    },
    filterRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 10,
    },
    filterPill: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: SIZES.radiusFull,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterPillActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    filterText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterTextActive: {
      color: COLORS.textWhite,
    },
    sortRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    showingText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    sortChips: {
      flexDirection: 'row',
      gap: 6,
    },
    sortPill: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: isDark ? colors.surface : '#F1F5F9',
    },
    sortPillActive: {
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
    },
    sortPillText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    sortPillTextActive: {
      color: isDark ? '#A5B4FC' : COLORS.primary,
      fontWeight: '700',
    },
    listContent: {
      paddingBottom: 96,
      flexGrow: 1,
    },
    fab: {
      position: 'absolute',
      bottom: 24,
      right: 20,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: COLORS.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      justifyContent: 'flex-end',
    },
    sheetContainer: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: Platform.OS === 'ios' ? 32 : 24,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    sheetHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: 'center',
      marginBottom: 12,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    sheetTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    closeModalBtn: {
      padding: 4,
    },
    sheetDropzone: {
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: COLORS.primary,
      borderRadius: SIZES.radiusLg,
      backgroundColor: isDark ? '#1E1B4B' : '#F5F3FF',
      paddingVertical: 28,
      alignItems: 'center',
      marginBottom: 14,
    },
    sheetIconCircle: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: isDark ? '#312E81' : '#EDE9FE',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 10,
    },
    sheetDropTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 4,
    },
    sheetDropSub: {
      fontSize: 12,
      color: colors.textMuted,
    },
    selectedPdfCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderRadius: SIZES.radiusMd,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 14,
    },
    pdfIconBox: {
      width: 42,
      height: 42,
      borderRadius: 10,
      backgroundColor: '#FEE2E2',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    selectedPdfName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    selectedPdfSize: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    changePdfText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.primary,
    },
    uploadProgressBox: {
      marginBottom: 14,
    },
    uploadProgressRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    uploadProgressLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    uploadProgressPct: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: isDark ? '#1E293B' : '#E2E8F0',
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: COLORS.primary,
      borderRadius: 999,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
      borderRadius: 10,
      padding: 10,
      marginBottom: 12,
    },
    errorText: {
      flex: 1,
      fontSize: 12,
      color: COLORS.danger,
      fontWeight: '500',
    },
    sheetActionsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
    },
    cancelBtn: {
      flex: 1,
      height: 46,
      borderRadius: SIZES.radiusMd,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    uploadSubmitBtn: {
      flex: 1.4,
      height: 46,
      borderRadius: SIZES.radiusMd,
      backgroundColor: COLORS.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    uploadSubmitText: {
      fontSize: 14,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    actionSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: Platform.OS === 'ios' ? 32 : 20,
    },
    actionSheetTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 12,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
    actionRowText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    centerModalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    dialogCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dialogTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 10,
    },
    dialogSub: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
      marginBottom: 16,
    },
    dialogInput: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: SIZES.radiusMd,
      paddingHorizontal: 12,
      height: 44,
      fontSize: 14,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      marginBottom: 10,
    },
    dialogError: {
      fontSize: 12,
      color: COLORS.danger,
      marginBottom: 10,
    },
    dialogActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
      marginTop: 4,
    },
    dialogCancelBtn: {
      paddingHorizontal: 14,
      height: 40,
      borderRadius: SIZES.radiusSm,
      justifyContent: 'center',
    },
    dialogCancelText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    dialogConfirmBtn: {
      backgroundColor: COLORS.primary,
      paddingHorizontal: 18,
      height: 40,
      borderRadius: SIZES.radiusSm,
      justifyContent: 'center',
      alignItems: 'center',
    },
    dialogConfirmText: {
      fontSize: 14,
      fontWeight: '700',
      color: '#FFFFFF',
    },
  });

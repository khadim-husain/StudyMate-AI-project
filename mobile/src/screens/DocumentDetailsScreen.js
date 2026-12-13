import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Badge } from '../components/Badge';
import { PrimaryButton } from '../components/PrimaryButton';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { formatPageCount } from '../utils/formatters';

const TABS = ['Overview', 'Chunks', 'Q&A'];

export const DocumentDetailsScreen = ({ route, navigation }) => {
  const { documentId, initialTab } = route?.params || {};
  const {
    documents,
    renameDocument,
    retryDocument,
    removeDocument,
    setActiveDocumentContext,
    sendChatMessage,
    themeColors,
    isDark,
  } = useApp();

  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const [activeTab, setActiveTab] = useState(initialTab || 'Overview');
  const [chunks, setChunks] = useState([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  const [cachedSummary, setCachedSummary] = useState(null);
  const [loadingSummaryPreview, setLoadingSummaryPreview] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  // Rename & Delete Modals
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [renameError, setRenameError] = useState('');
  const [isSavingRename, setIsSavingRename] = useState(false);

  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // PDF Preview Modal State
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null);
  const previewBlobRef = useRef(null);

  const doc = documents.find((d) => d.id === documentId) || documents[0];

  useEffect(() => {
    if (!doc?.id) return;

    let active = true;
    setLoadingChunks(true);
    api.documents
      .getChunks(doc.id)
      .then((data) => {
        if (active && Array.isArray(data)) {
          setChunks(data);
        }
      })
      .finally(() => {
        if (active) setLoadingChunks(false);
      });

    setLoadingSummaryPreview(true);
    api.ai
      .getSummaries(doc.id)
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          const preferred =
            list.find((s) => s.summaryType === 'short') ||
            list.find((s) => s.summaryType === 'medium') ||
            list[0];
          setCachedSummary(preferred || null);
        } else if (active) {
          setCachedSummary(null);
        }
      })
      .catch(() => {
        if (active) setCachedSummary(null);
      })
      .finally(() => {
        if (active) setLoadingSummaryPreview(false);
      });

    return () => {
      active = false;
    };
  }, [doc?.id]);

  // Revoke any Web blob URL on unmount
  useEffect(() => {
    return () => {
      if (Platform.OS === 'web' && previewBlobRef.current && typeof URL !== 'undefined') {
        URL.revokeObjectURL(previewBlobRef.current);
        previewBlobRef.current = null;
      }
    };
  }, []);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_MATERIALS });
    }
  };

  const handleConfirmDelete = async () => {
    if (!doc || isDeleting) return;
    setIsDeleting(true);
    const res = await removeDocument(doc.id);
    setIsDeleting(false);
    if (res?.success !== false) {
      setIsDeleteConfirmOpen(false);
      handleBack();
    }
  };

  const handleOpenRename = () => {
    if (!doc) return;
    setRenameText(doc.title || '');
    setRenameError('');
    setIsRenameOpen(true);
  };

  const handleSaveRename = async () => {
    const clean = renameText.trim();
    if (!clean) {
      setRenameError('Document title cannot be empty.');
      return;
    }
    setIsSavingRename(true);
    const res = await renameDocument(doc.id, clean);
    setIsSavingRename(false);
    if (res.success) {
      setIsRenameOpen(false);
    } else {
      setRenameError(res.error || 'Failed to rename document.');
    }
  };

  const handleRetryProcessing = async () => {
    if (!doc || isRetrying) return;
    setIsRetrying(true);
    try {
      const res = await retryDocument(doc.id);
      if (res.success) {
        const refreshedChunks = await api.documents.getChunks(doc.id);
        setChunks(refreshedChunks);
      }
    } finally {
      setIsRetrying(false);
    }
  };

  const handleOpenPreview = async () => {
    if (!doc) return;
    setPreviewError('');
    setIsPreviewOpen(true);

    if (Platform.OS === 'web') {
      if (previewBlobRef.current && typeof URL !== 'undefined') {
        URL.revokeObjectURL(previewBlobRef.current);
        previewBlobRef.current = null;
      }
      setPreviewBlobUrl(null);
      setLoadingPreview(true);
      try {
        const { blob } = await api.documents.fetchFileBlob(doc.id);
        const objUrl = URL.createObjectURL(blob);
        previewBlobRef.current = objUrl;
        setPreviewBlobUrl(objUrl);
      } catch (err) {
        setPreviewError(err.message || 'Could not load PDF preview. Showing extracted pages below.');
      } finally {
        setLoadingPreview(false);
      }
    }
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    if (Platform.OS === 'web' && previewBlobRef.current && typeof URL !== 'undefined') {
      URL.revokeObjectURL(previewBlobRef.current);
      previewBlobRef.current = null;
      setPreviewBlobUrl(null);
    }
  };

  const handleAskAQuestion = (customQuestion) => {
    if (!doc) return;
    setActiveDocumentContext(doc);
    if (customQuestion) {
      sendChatMessage(`Regarding "${doc.title}": ${customQuestion}`);
    }
    navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_CHAT });
  };

  if (!doc) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Document Details</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={60} color={themeColors.textMuted} />
          <Text style={styles.emptyTitle}>No Document Selected</Text>
          <PrimaryButton
            title="Upload Document"
            onPress={() => navigation.navigate(ROUTES.PDF_UPLOAD)}
            style={{ marginTop: 16 }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const docStatus = doc.status || 'Completed';
  const isFailed = docStatus.toLowerCase() === 'failed';
  const isProcessing = docStatus.toLowerCase().includes('process') || isRetrying;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Document Details</Text>
        <View style={styles.headerRightActions}>
          <TouchableOpacity onPress={handleOpenRename} style={styles.headerActionBtn}>
            <Ionicons name="pencil-outline" size={19} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setIsDeleteConfirmOpen(true)} style={styles.headerActionBtn}>
            <Ionicons name="trash-outline" size={19} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Document Hero Card */}
        <View style={[styles.docTopCard, !isDark && SHADOWS.subtle]}>
          <View style={styles.docIconBox}>
            <Ionicons name="document-text" size={28} color={COLORS.primary} />
          </View>
          <Text style={styles.docTitle} numberOfLines={2}>
            {doc.title}
          </Text>
          <Text style={styles.docMeta}>
            {formatPageCount(doc.pages || 1)} • {doc.size || '0.1 MB'} • {doc.uploadedAt || 'Recently'}
          </Text>
          <View style={styles.heroActionsRow}>
            <Badge
              label={isRetrying ? 'Retrying...' : docStatus}
              variant={isRetrying ? 'Processing' : docStatus}
              size="sm"
            />
            <TouchableOpacity
              style={styles.previewPdfChip}
              onPress={handleOpenPreview}
              activeOpacity={0.8}
            >
              <Ionicons
                name="eye-outline"
                size={14}
                color={isDark ? '#A5B4FC' : COLORS.primary}
                style={{ marginRight: 5 }}
              />
              <Text style={styles.previewPdfText}>Preview PDF</Text>
            </TouchableOpacity>
          </View>

          {isFailed ? (
            <TouchableOpacity
              style={styles.retryBanner}
              onPress={handleRetryProcessing}
              disabled={isRetrying}
              activeOpacity={0.85}
            >
              <Ionicons name="alert-circle" size={18} color={COLORS.danger} style={{ marginRight: 8 }} />
              <Text style={styles.retryBannerText} numberOfLines={2}>
                {doc.processingError || 'Processing failed.'} Tap to retry indexing.
              </Text>
              <Text style={styles.retryCta}>{isRetrying ? '...' : 'Retry'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Tabs */}
        <View style={styles.tabsRow}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[styles.tabButton, activeTab === tab && styles.tabButtonActive]}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab: Overview */}
        {activeTab === 'Overview' && (
          <View style={styles.overviewContainer}>
            <View style={styles.metaFieldRow}>
              <View style={styles.metaFieldLeft}>
                <Ionicons name="layers-outline" size={16} color={themeColors.textMuted} />
                <Text style={styles.metaLabel}>Total Pages</Text>
              </View>
              <Text style={styles.metaValue}>{formatPageCount(doc.pages || 1)}</Text>
            </View>

            <View style={styles.metaFieldRow}>
              <View style={styles.metaFieldLeft}>
                <Ionicons name="calendar-outline" size={16} color={themeColors.textMuted} />
                <Text style={styles.metaLabel}>Uploaded</Text>
              </View>
              <Text style={styles.metaValue}>{doc.uploadedAt || 'Recently'}</Text>
            </View>

            <View style={styles.metaFieldRow}>
              <View style={styles.metaFieldLeft}>
                <Ionicons name="cube-outline" size={16} color={themeColors.textMuted} />
                <Text style={styles.metaLabel}>Indexed Sections</Text>
              </View>
              <Text style={styles.metaValue}>
                {chunks.length || doc.extractedChunksCount || 0} chunks
              </Text>
            </View>

            {/* AI Summary Snippet */}
            <View style={styles.descSection}>
              <View style={styles.summaryPreviewHeader}>
                <Text style={styles.descHeading}>AI Summary</Text>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate(ROUTES.AI_SUMMARY, { docId: doc.id, docTitle: doc.title })
                  }
                >
                  <Text style={styles.readMoreLink}>
                    {cachedSummary ? 'Read Full' : 'Generate'}
                  </Text>
                </TouchableOpacity>
              </View>
              {loadingSummaryPreview ? (
                <ActivityIndicator size="small" color={COLORS.primary} style={{ alignSelf: 'flex-start' }} />
              ) : cachedSummary?.summary ? (
                <View style={styles.summaryPreviewBox}>
                  <MarkdownRenderer
                    content={cachedSummary.summary.slice(0, 320) + (cachedSummary.summary.length > 320 ? '...' : '')}
                    isDark={isDark}
                  />
                </View>
              ) : (
                <Text style={styles.descBody}>
                  {isProcessing
                    ? 'Document is currently processing. Once completed, generate an AI summary, quizzes, and flashcards.'
                    : `Generate a structured AI summary for "${doc.title}" or start studying right away with quizzes and flashcards.`}
                </Text>
              )}
            </View>

            {/* AI Action Buttons */}
            <TouchableOpacity
              style={styles.summaryNavBtn}
              onPress={() =>
                navigation.navigate(ROUTES.AI_SUMMARY, { docId: doc.id, docTitle: doc.title })
              }
              activeOpacity={0.8}
            >
              <Ionicons name="sparkles" size={18} color={COLORS.primary} />
              <Text style={styles.summaryNavText}>View AI Summary & Key Concepts</Text>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={COLORS.primary}
                style={{ marginLeft: 'auto' }}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.summaryNavBtn,
                {
                  backgroundColor: isDark ? '#2E1065' : '#F3E8FF',
                  borderColor: isDark ? '#581C87' : '#E9D5FF',
                },
              ]}
              onPress={() => navigation.navigate(ROUTES.QUIZ, { docId: doc.id, docTitle: doc.title })}
              activeOpacity={0.8}
            >
              <Ionicons name="help-circle" size={18} color="#9333EA" />
              <Text style={[styles.summaryNavText, { color: isDark ? '#D8B4FE' : '#9333EA' }]}>
                Generate Quiz from Document
              </Text>
              <Ionicons
                name="chevron-forward"
                size={18}
                color="#9333EA"
                style={{ marginLeft: 'auto' }}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.summaryNavBtn,
                {
                  backgroundColor: isDark ? '#042F2E' : '#CCFBF1',
                  borderColor: isDark ? '#115E59' : '#99F6E4',
                },
              ]}
              onPress={() =>
                navigation.navigate(ROUTES.FLASHCARDS, { docId: doc.id, docTitle: doc.title })
              }
              activeOpacity={0.8}
            >
              <Ionicons name="albums" size={18} color="#0D9488" />
              <Text style={[styles.summaryNavText, { color: isDark ? '#5EEAD4' : '#0D9488' }]}>
                Generate Flashcards from Document
              </Text>
              <Ionicons
                name="chevron-forward"
                size={18}
                color="#0D9488"
                style={{ marginLeft: 'auto' }}
              />
            </TouchableOpacity>

            <PrimaryButton
              title="Ask AI About This Document"
              onPress={() => handleAskAQuestion()}
              style={styles.askBtn}
            />
          </View>
        )}

        {/* Tab: Chunks */}
        {activeTab === 'Chunks' && (
          <View style={styles.tabContent}>
            {loadingChunks ? (
              <View style={{ padding: 24, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={{ marginTop: 8, color: themeColors.textMuted, fontSize: 13 }}>
                  Loading extracted document chunks...
                </Text>
              </View>
            ) : chunks.length > 0 ? (
              chunks.map((chunk) => (
                <View key={chunk.id} style={[styles.chunkCard, !isDark && SHADOWS.subtle]}>
                  <View style={styles.chunkTopRow}>
                    <View style={styles.chunkBadge}>
                      <Text style={styles.chunkBadgeText}>Page {chunk.page || 1}</Text>
                    </View>
                    <Text style={styles.chunkTitle}>{chunk.heading}</Text>
                  </View>
                  <Text style={styles.chunkSnippet}>{chunk.text}</Text>
                  <TouchableOpacity
                    style={styles.chunkAsk}
                    onPress={() => handleAskAQuestion(`Explain this section: "${chunk.heading}"`)}
                  >
                    <Ionicons name="chatbubble-outline" size={13} color={COLORS.primary} />
                    <Text style={styles.chunkAskText}>Ask about this section</Text>
                  </TouchableOpacity>
                </View>
              ))
            ) : (
              <View style={[styles.chunkCard, !isDark && SHADOWS.subtle, { alignItems: 'center' }]}>
                <Text style={styles.descBody}>
                  No extracted text chunks available yet. Try retrying document processing.
                </Text>
                <TouchableOpacity
                  style={styles.previewPdfChip}
                  onPress={handleRetryProcessing}
                  disabled={isRetrying}
                >
                  <Text style={styles.previewPdfText}>
                    {isRetrying ? 'Reprocessing...' : 'Retry Processing'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Tab: Q&A */}
        {activeTab === 'Q&A' && (
          <View style={styles.tabContent}>
            <Text style={styles.qaHint}>Select a prompt to ask AI with direct citations:</Text>
            {[
              'Summarize the core concepts and main takeaways in this document.',
              'List important definitions, key terms, and formulas from this PDF.',
              'Create 3 practice quiz questions with an answer key from this material.',
            ].map((q, idx) => (
              <TouchableOpacity
                key={idx}
                style={[styles.qaItem, !isDark && SHADOWS.subtle]}
                onPress={() => handleAskAQuestion(q)}
                activeOpacity={0.8}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={COLORS.primary} />
                <Text style={styles.qaItemText}>{q}</Text>
                <Ionicons name="arrow-forward" size={16} color={themeColors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* PDF Preview Modal */}
      <Modal
        visible={isPreviewOpen}
        animationType="slide"
        onRequestClose={handleClosePreview}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.previewModalHeader}>
            <TouchableOpacity onPress={handleClosePreview} style={styles.backBtn}>
              <Ionicons name="close" size={24} color={themeColors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.previewModalTitle} numberOfLines={1}>
              {doc.title}
            </Text>
            {Platform.OS === 'web' && previewBlobUrl ? (
              <TouchableOpacity
                onPress={() => typeof window !== 'undefined' && window.open(previewBlobUrl, '_blank')}
                style={styles.headerActionBtn}
              >
                <Ionicons name="open-outline" size={20} color={COLORS.primary} />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 28 }} />
            )}
          </View>

          {Platform.OS === 'web' && loadingPreview ? (
            <View style={styles.previewLoadingBox}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <Text style={styles.previewLoadingText}>Loading PDF document...</Text>
            </View>
          ) : Platform.OS === 'web' && previewBlobUrl ? (
            <View style={styles.webIframeContainer}>
              <iframe
                src={previewBlobUrl}
                title={doc.title}
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.readerContainer}>
              {previewError ? (
                <Text style={styles.previewErrorNote}>{previewError}</Text>
              ) : null}
              {chunks.length > 0 ? (
                chunks.map((c) => (
                  <View key={c.id} style={styles.readerPageCard}>
                    <Text style={styles.readerPageBadge}>
                      Page {c.page || 1} • {c.heading}
                    </Text>
                    <Text style={styles.readerPageBody}>{c.text}</Text>
                  </View>
                ))
              ) : (
                <View style={styles.emptyContainer}>
                  <Ionicons name="document-text-outline" size={48} color={themeColors.textMuted} />
                  <Text style={styles.emptyTitle}>No extracted pages available</Text>
                </View>
              )}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Rename Modal */}
      <Modal
        visible={isRenameOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRenameOpen(false)}
      >
        <View style={styles.centerModalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Rename Document</Text>
            <TextInput
              style={styles.dialogInput}
              value={renameText}
              onChangeText={(txt) => {
                setRenameText(txt);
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
                onPress={() => setIsRenameOpen(false)}
                disabled={isSavingRename}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dialogConfirmBtn}
                onPress={handleSaveRename}
                disabled={isSavingRename}
              >
                {isSavingRename ? (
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
        visible={isDeleteConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsDeleteConfirmOpen(false)}
      >
        <View style={styles.centerModalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Delete Document?</Text>
            <Text style={styles.dialogSub}>
              "{doc.title}" and all extracted chunks will be removed from your account.
            </Text>
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.dialogCancelBtn}
                onPress={() => setIsDeleteConfirmOpen(false)}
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      height: 52,
    },
    backBtn: {
      padding: 4,
    },
    headerTitle: {
      fontSize: SIZES.fontLg,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    headerRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerActionBtn: {
      padding: 6,
    },
    container: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 36,
    },
    docTopCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      paddingVertical: 20,
      paddingHorizontal: 16,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 16,
    },
    docIconBox: {
      width: 54,
      height: 54,
      borderRadius: 14,
      backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 10,
    },
    docTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 4,
      textAlign: 'center',
    },
    docMeta: {
      fontSize: SIZES.fontXs,
      color: colors.textSecondary,
      marginBottom: 10,
    },
    heroActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    previewPdfChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#C7D2FE',
    },
    previewPdfText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    retryBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
      borderRadius: SIZES.radiusMd,
      padding: 10,
      marginTop: 12,
      borderWidth: 1,
      borderColor: isDark ? '#7F1D1D' : '#FECACA',
      width: '100%',
    },
    retryBannerText: {
      flex: 1,
      fontSize: 12,
      color: COLORS.danger,
    },
    retryCta: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.danger,
      marginLeft: 8,
    },
    tabsRow: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 4,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabButton: {
      flex: 1,
      paddingVertical: 10,
      alignItems: 'center',
      borderRadius: SIZES.radiusSm,
    },
    tabButtonActive: {
      backgroundColor: COLORS.primary,
    },
    tabText: {
      fontSize: SIZES.fontSm,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tabTextActive: {
      color: COLORS.textWhite,
      fontWeight: '700',
    },
    overviewContainer: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
      ...(isDark ? {} : SHADOWS.subtle),
    },
    metaFieldRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    metaFieldLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    metaLabel: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    metaValue: {
      fontSize: 13,
      color: colors.textPrimary,
      fontWeight: '700',
    },
    descSection: {
      marginTop: 14,
      marginBottom: 16,
    },
    summaryPreviewHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    descHeading: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    readMoreLink: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    summaryPreviewBox: {
      backgroundColor: colors.background,
      borderRadius: SIZES.radiusMd,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    descBody: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    summaryNavBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#C7D2FE',
      borderRadius: SIZES.radiusMd,
      paddingHorizontal: 14,
      paddingVertical: 13,
      marginBottom: 10,
      gap: 10,
    },
    summaryNavText: {
      fontSize: SIZES.fontSm,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    askBtn: {
      marginTop: 6,
    },
    tabContent: {
      gap: 10,
    },
    chunkCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chunkTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
      gap: 8,
    },
    chunkBadge: {
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    chunkBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    chunkTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    chunkSnippet: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    chunkAsk: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 10,
    },
    chunkAskText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    qaHint: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 4,
    },
    qaItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    qaItemText: {
      flex: 1,
      fontSize: 13,
      color: colors.textPrimary,
      fontWeight: '500',
      lineHeight: 19,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 32,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      marginTop: 12,
    },
    previewModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      height: 54,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    previewModalTitle: {
      flex: 1,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
      marginHorizontal: 8,
    },
    previewLoadingBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    previewLoadingText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    webIframeContainer: {
      flex: 1,
      backgroundColor: '#525659',
    },
    readerContainer: {
      padding: 18,
      gap: 12,
    },
    previewErrorNote: {
      fontSize: 12,
      color: COLORS.danger,
      marginBottom: 4,
    },
    readerPageCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    readerPageBadge: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.primary,
      marginBottom: 6,
    },
    readerPageBody: {
      fontSize: 14,
      color: colors.textPrimary,
      lineHeight: 22,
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

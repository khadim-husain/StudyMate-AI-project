import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  Animated,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { EmptyState } from '../components/EmptyState';
import { PrimaryButton } from '../components/PrimaryButton';
import { copyToClipboard, formatDocumentTitle } from '../utils/formatters';

const LENGTH_OPTIONS = [
  { key: 'short', label: 'Short', hint: 'Quick brief' },
  { key: 'medium', label: 'Medium', hint: 'Balanced notes' },
  { key: 'detailed', label: 'Detailed', hint: 'Deep guide' },
];

const LOADING_MESSAGES = [
  'Reading document...',
  'Analyzing key concepts...',
  'Preparing your summary...',
];

const SummarySkeleton = ({ statusMessage, colors, isDark }) => {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const barBg = isDark ? '#334155' : '#E2E8F0';
  const softBarBg = isDark ? '#1E293B' : '#EEF2F7';

  return (
    <View
      style={[
        skeletonStyles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderLight,
        },
        SHADOWS.subtle,
      ]}
    >
      <View style={skeletonStyles.statusHeader}>
        <Animated.View
          style={[
            skeletonStyles.sparkBadge,
            {
              opacity: pulse,
              backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
            },
          ]}
        >
          <Ionicons name="sparkles" size={16} color={isDark ? '#A5B4FC' : COLORS.primary} />
        </Animated.View>
        <View style={skeletonStyles.statusTextCol}>
          <Text style={[skeletonStyles.statusTitle, { color: colors.textPrimary }]}>
            {statusMessage}
          </Text>
          <Text style={[skeletonStyles.statusSub, { color: colors.textSecondary }]}>
            Extracting structured headings, terms, and exam takeaways
          </Text>
        </View>
      </View>

      <Animated.View style={[skeletonStyles.sectionGap, { opacity: pulse }]}>
        <View style={[skeletonStyles.headingBar, { backgroundColor: barBg, width: '48%' }]} />
        <View style={[skeletonStyles.lineBar, { backgroundColor: softBarBg, width: '100%' }]} />
        <View style={[skeletonStyles.lineBar, { backgroundColor: softBarBg, width: '94%' }]} />
        <View style={[skeletonStyles.lineBar, { backgroundColor: softBarBg, width: '78%' }]} />

        <View style={[skeletonStyles.headingBar, { backgroundColor: barBg, width: '38%', marginTop: 18 }]} />
        <View style={[skeletonStyles.lineBar, { backgroundColor: softBarBg, width: '92%' }]} />
        <View style={[skeletonStyles.lineBar, { backgroundColor: softBarBg, width: '86%' }]} />
        <View style={[skeletonStyles.lineBar, { backgroundColor: softBarBg, width: '70%' }]} />

        <View style={skeletonStyles.chipRow}>
          <View style={[skeletonStyles.chipBar, { backgroundColor: barBg, width: 92 }]} />
          <View style={[skeletonStyles.chipBar, { backgroundColor: barBg, width: 118 }]} />
          <View style={[skeletonStyles.chipBar, { backgroundColor: barBg, width: 84 }]} />
        </View>
      </Animated.View>
    </View>
  );
};

const skeletonStyles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    marginBottom: 16,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 16,
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.16)',
  },
  sparkBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  statusTextCol: {
    flex: 1,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  statusSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  sectionGap: {
    gap: 10,
  },
  headingBar: {
    height: 16,
    borderRadius: 6,
    marginBottom: 4,
  },
  lineBar: {
    height: 11,
    borderRadius: 5,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  chipBar: {
    height: 26,
    borderRadius: 999,
  },
});

export const AISummaryScreen = ({ route, navigation }) => {
  const { docId, docTitle: routeDocTitle } = route?.params || {};
  const { documents, setActiveDocumentContext, themeColors, isDark } = useApp();

  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);
  const doc = useMemo(
    () => documents.find((d) => d.id === docId) || documents[0] || null,
    [documents, docId]
  );

  const [selectedLength, setSelectedLength] = useState('medium');
  const [summariesByType, setSummariesByType] = useState({});
  const [loadingByType, setLoadingByType] = useState({});
  const [errorByType, setErrorByType] = useState({});
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const abortControllerRef = useRef(null);
  const inFlightKeysRef = useRef(new Set());
  const summariesRef = useRef({});
  summariesRef.current = summariesByType;

  const docDisplayTitle = formatDocumentTitle(doc?.title || routeDocTitle || 'Study Document');
  const activeSummary = summariesByType[selectedLength] || null;
  const isGenerating = Boolean(loadingByType[selectedLength]);
  const activeError = errorByType[selectedLength] || null;

  // Cycle informative loading messages while AI generates uncached summary
  useEffect(() => {
    if (!isGenerating) {
      setLoadingStepIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStepIdx((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1700);
    return () => clearInterval(timer);
  }, [isGenerating]);

  // Cancel any in-flight HTTP request cleanly on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const fetchOrGenerateSummary = useCallback(
    async (lengthKey, forceRefresh = false) => {
      if (!doc?.id) return;
      const requestKey = `${doc.id}:${lengthKey}`;

      if (!forceRefresh && summariesRef.current[lengthKey]) {
        return;
      }
      if (inFlightKeysRef.current.has(requestKey)) {
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      inFlightKeysRef.current.add(requestKey);
      setLoadingByType((prev) => ({ ...prev, [lengthKey]: true }));
      setErrorByType((prev) => ({ ...prev, [lengthKey]: null }));

      try {
        const res = await api.ai.generateSummary(doc.id, lengthKey, {
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        setSummariesByType((prev) => ({
          ...prev,
          [lengthKey]: {
            ...res,
            summaryType: lengthKey,
          },
        }));
      } catch (err) {
        if (err?.isCallerAborted || (err?.name === 'AbortError' && controller.signal.aborted)) {
          return;
        }
        setErrorByType((prev) => ({
          ...prev,
          [lengthKey]:
            err?.message ||
            'Could not generate the summary. Check your connection and try again.',
        }));
      } finally {
        inFlightKeysRef.current.delete(requestKey);
        setLoadingByType((prev) => ({ ...prev, [lengthKey]: false }));
      }
    },
    [doc?.id]
  );

  // On document change: hydrate any cached summaries from backend first (<100ms), then generate only if missing
  useEffect(() => {
    if (!doc?.id) return;

    setSummariesByType({});
    setLoadingByType({});
    setErrorByType({});

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let cancelled = false;

    const hydrateCachedSummaries = async () => {
      const initialKey = selectedLength;
      setLoadingByType({ [initialKey]: true });

      try {
        const cachedList = await api.ai.getSummaries(doc.id, { signal: controller.signal });
        if (cancelled || controller.signal.aborted) return;

        const mapped = {};
        // Cached list is sorted newest-first; keep latest summary per type
        (cachedList || []).forEach((item) => {
          const typeKey = (item.summaryType || 'medium').toLowerCase();
          if (!mapped[typeKey] && item.summary) {
            mapped[typeKey] = { ...item, cached: true };
          }
        });

        setSummariesByType(mapped);

        if (mapped[initialKey]) {
          setLoadingByType({});
          return;
        }
      } catch (err) {
        if (err?.isCallerAborted || controller.signal.aborted) return;
      }

      if (!cancelled && !controller.signal.aborted) {
        await fetchOrGenerateSummary(initialKey, false);
      }
    };

    hydrateCachedSummaries();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // Intentionally run hydration on doc.id change only; tab clicks call handleSelectLength
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  const handleSelectLength = (lengthKey) => {
    setSelectedLength(lengthKey);
    if (!summariesByType[lengthKey] && !loadingByType[lengthKey]) {
      fetchOrGenerateSummary(lengthKey, false);
    }
  };

  const buildPlainSummaryText = () => {
    if (!activeSummary) return '';
    const parts = [`${docDisplayTitle} — ${selectedLength.toUpperCase()} AI SUMMARY`, '', activeSummary.summary || ''];
    if (activeSummary.keyConcepts?.length) {
      parts.push('', 'Key Concepts:', ...activeSummary.keyConcepts.map((c) => `• ${c}`));
    }
    if (activeSummary.revisionNotes?.length) {
      parts.push('', 'Key Takeaways & Revision Notes:', ...activeSummary.revisionNotes.map((n, i) => `${i + 1}. ${n}`));
    }
    return parts.join('\n').trim();
  };

  const handleCopySummary = async () => {
    const text = buildPlainSummaryText();
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } else if (Platform.OS !== 'web') {
      Alert.alert('Copy Unavailable', 'Unable to copy to clipboard on this device.');
    }
  };

  const handleShareSummary = async () => {
    const text = buildPlainSummaryText();
    if (!text) return;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `${docDisplayTitle} Summary`,
          text,
        });
        return;
      }
      if (Platform.OS === 'web') {
        await handleCopySummary();
        return;
      }
      await Share.share({
        title: `${docDisplayTitle} — AI Summary`,
        message: text,
      });
    } catch (_) {
      // User dismissed share sheet cleanly
    }
  };

  const handleAskAI = () => {
    if (doc) {
      setActiveDocumentContext(doc);
    }
    navigation.navigate(ROUTES.MAIN_TABS, {
      screen: ROUTES.TAB_CHAT,
      params: { docId: doc?.id, docTitle: doc?.title },
    });
  };

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_MATERIALS });
    }
  };

  if (!doc) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.headerIconBtn}>
            <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>AI Summary</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="document-text-outline"
            title="No Document Selected"
            subtitle="Choose or upload a study PDF from Materials to generate an AI summary."
            actionTitle="Browse Materials"
            onAction={() => navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_MATERIALS })}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Compact Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerIconBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>AI Summary</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {docDisplayTitle}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => fetchOrGenerateSummary(selectedLength, true)}
          disabled={isGenerating}
          style={[styles.headerIconBtn, isGenerating && { opacity: 0.45 }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Regenerate Summary"
        >
          <Ionicons name="refresh-outline" size={20} color={themeColors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageMaxContainer}>
          {/* Document Meta Strip */}
          <View style={[styles.docBanner, SHADOWS.subtle]}>
            <View style={styles.docIconWrap}>
              <Ionicons name="document-text" size={20} color={isDark ? '#A5B4FC' : COLORS.primary} />
            </View>
            <View style={styles.docMetaCol}>
              <Text style={styles.docTitle} numberOfLines={1}>
                {docDisplayTitle}
              </Text>
              <View style={styles.docTagsRow}>
                {doc.pages ? (
                  <View style={styles.docTagChip}>
                    <Ionicons name="layers-outline" size={12} color={themeColors.textSecondary} />
                    <Text style={styles.docTagText}>
                      {doc.pages} {doc.pages === 1 ? 'page' : 'pages'}
                    </Text>
                  </View>
                ) : null}
                {doc.size ? (
                  <View style={styles.docTagChip}>
                    <Ionicons name="cloud-done-outline" size={12} color={themeColors.textSecondary} />
                    <Text style={styles.docTagText}>{doc.size}</Text>
                  </View>
                ) : null}
                {activeSummary ? (
                  <View
                    style={[
                      styles.statusChip,
                      activeSummary.cached ? styles.cachedChip : styles.freshChip,
                    ]}
                  >
                    <Ionicons
                      name={activeSummary.cached ? 'flash' : 'sparkles'}
                      size={11}
                      color={activeSummary.cached ? '#059669' : COLORS.primary}
                    />
                    <Text
                      style={[
                        styles.statusChipText,
                        { color: activeSummary.cached ? '#059669' : COLORS.primary },
                      ]}
                    >
                      {activeSummary.cached ? 'Instant Cache' : 'AI Generated'}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          {/* Segmented Length Selector */}
          <View style={[styles.segmentedTrack, SHADOWS.subtle]}>
            {LENGTH_OPTIONS.map((opt) => {
              const isActive = selectedLength === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => handleSelectLength(opt.key)}
                  style={[styles.segmentItem, isActive && styles.segmentItemActive]}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.segmentLabel, isActive && styles.segmentLabelActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Main Summary Content State: Loading Skeleton / Error / Reading Card */}
          {isGenerating ? (
            <SummarySkeleton
              statusMessage={LOADING_MESSAGES[loadingStepIdx]}
              colors={themeColors}
              isDark={isDark}
            />
          ) : activeError ? (
            <View style={[styles.errorCard, SHADOWS.subtle]}>
              <View style={styles.errorIconCircle}>
                <Ionicons name="alert-circle-outline" size={26} color={COLORS.danger} />
              </View>
              <Text style={styles.errorTitle}>Unable to Load Summary</Text>
              <Text style={styles.errorBody}>{activeError}</Text>
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => fetchOrGenerateSummary(selectedLength, true)}
                activeOpacity={0.85}
              >
                <Ionicons name="refresh" size={16} color={COLORS.textWhite} />
                <Text style={styles.retryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : activeSummary ? (
            <>
              {/* Reading Card */}
              <View style={[styles.readingCard, SHADOWS.subtle]}>
                <View style={styles.readingHeaderRow}>
                  <View style={styles.readingBadge}>
                    <Ionicons
                      name="sparkles-outline"
                      size={13}
                      color={isDark ? '#A5B4FC' : COLORS.primary}
                    />
                    <Text style={styles.readingBadgeText}>
                      {LENGTH_OPTIONS.find((o) => o.key === selectedLength)?.label} Summary
                    </Text>
                  </View>
                  {activeSummary.generationMs ? (
                    <Text style={styles.timingLabel}>
                      {(activeSummary.generationMs / 1000).toFixed(1)}s
                    </Text>
                  ) : null}
                </View>

                <MarkdownRenderer content={activeSummary.summary} />

                {/* Key Concepts Pills */}
                {activeSummary.keyConcepts && activeSummary.keyConcepts.length > 0 ? (
                  <View style={styles.subSection}>
                    <Text style={styles.subSectionTitle}>Key Concepts</Text>
                    <View style={styles.conceptsWrap}>
                      {activeSummary.keyConcepts.map((concept, idx) => (
                        <View key={idx} style={styles.conceptChip}>
                          <Ionicons
                            name="bookmark-outline"
                            size={12}
                            color={isDark ? '#A5B4FC' : COLORS.primary}
                          />
                          <Text style={styles.conceptChipText}>{concept}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* Revision Notes / Key Takeaways */}
                {activeSummary.revisionNotes && activeSummary.revisionNotes.length > 0 ? (
                  <View style={styles.subSection}>
                    <Text style={styles.subSectionTitle}>Key Takeaways</Text>
                    <View style={styles.notesList}>
                      {activeSummary.revisionNotes.map((note, idx) => (
                        <View key={idx} style={styles.noteRow}>
                          <View style={styles.noteIndexBadge}>
                            <Text style={styles.noteIndexText}>{idx + 1}</Text>
                          </View>
                          <Text style={styles.noteText}>{note}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>

              {/* Utility Actions Row: Copy, Share, Regenerate */}
              <View style={styles.utilityRow}>
                <TouchableOpacity
                  style={[styles.utilityBtn, copied && styles.utilityBtnSuccess]}
                  onPress={handleCopySummary}
                  activeOpacity={0.82}
                >
                  <Ionicons
                    name={copied ? 'checkmark-circle' : 'copy-outline'}
                    size={16}
                    color={copied ? COLORS.success : themeColors.textPrimary}
                  />
                  <Text
                    style={[
                      styles.utilityBtnText,
                      copied && { color: COLORS.success },
                    ]}
                  >
                    {copied ? 'Copied!' : 'Copy Summary'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.utilityBtn}
                  onPress={handleShareSummary}
                  activeOpacity={0.82}
                >
                  <Ionicons
                    name="share-social-outline"
                    size={16}
                    color={themeColors.textPrimary}
                  />
                  <Text style={styles.utilityBtnText}>Share</Text>
                </TouchableOpacity>
              </View>

              {/* Primary AI Chat Contextual Action */}
              <PrimaryButton
                title="Ask AI About This Document"
                icon="chatbubble-ellipses-outline"
                onPress={handleAskAI}
                style={styles.askPrimaryBtn}
              />
            </>
          ) : null}
        </View>
      </ScrollView>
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
      height: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderLight,
    },
    headerIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: 10,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    headerSubtitle: {
      fontSize: 11.5,
      color: colors.textSecondary,
      fontWeight: '500',
      marginTop: 1,
    },
    headerSpacer: {
      width: 38,
    },
    emptyWrap: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 36,
    },
    pageMaxContainer: {
      width: '100%',
      maxWidth: 820,
      alignSelf: 'center',
    },
    docBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 14,
    },
    docIconWrap: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    docMetaCol: {
      flex: 1,
      minWidth: 0,
    },
    docTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    docTagsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    docTagChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceSubtle,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    docTagText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    statusChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    cachedChip: {
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
    },
    freshChip: {
      backgroundColor: isDark ? 'rgba(91, 77, 255, 0.2)' : '#EEF2FF',
    },
    statusChipText: {
      fontSize: 11.5,
      fontWeight: '700',
    },
    segmentedTrack: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 16,
    },
    segmentItem: {
      flex: 1,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
    },
    segmentItemActive: {
      backgroundColor: COLORS.primary,
    },
    segmentLabel: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentLabelActive: {
      color: COLORS.textWhite,
      fontWeight: '700',
    },
    readingCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 14,
    },
    readingHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderLight,
    },
    readingBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
    },
    readingBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    timingLabel: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textMuted,
    },
    subSection: {
      marginTop: 20,
      paddingTop: 16,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
    },
    subSectionTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 10,
    },
    conceptsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    conceptChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: isDark ? '#1E1B4B' : '#F5F3FF',
      borderWidth: 1,
      borderColor: isDark ? '#312E81' : '#E9D5FF',
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
    },
    conceptChipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: isDark ? '#C4B5FD' : '#4338CA',
    },
    notesList: {
      gap: 10,
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: isDark ? colors.surfaceSubtle : '#F8FAFC',
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderLight,
      gap: 10,
    },
    noteIndexBadge: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    noteIndexText: {
      fontSize: 11,
      fontWeight: '800',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    noteText: {
      flex: 1,
      fontSize: 13.5,
      lineHeight: 20,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    utilityRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 12,
    },
    utilityBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      height: 46,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    utilityBtnSuccess: {
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ECFDF5',
      borderColor: '#10B981',
    },
    utilityBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    askPrimaryBtn: {
      borderRadius: 14,
    },
    errorCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA',
    },
    errorIconCircle: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    errorTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    errorBody: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 18,
    },
    retryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 12,
    },
    retryBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: COLORS.textWhite,
    },
  });

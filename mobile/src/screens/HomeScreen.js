import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { ProgressCard } from '../components/ProgressCard';
import { DocumentCard } from '../components/DocumentCard';
import { Avatar } from '../components/Avatar';
import { formatDocumentTitle } from '../utils/formatters';

export const HomeScreen = ({ navigation }) => {
  const {
    user,
    documents,
    tasks,
    flashcards,
    quizzes,
    dashboardStats,
    dailyGoalHours,
    notificationsEnabled,
    getLearningProgress,
    refreshUserData,
    refreshDashboardStats,
    setActiveDocumentContext,
    themeColors,
    isDark,
  } = useApp();

  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Sync live stats when returning to Home tab
  useFocusEffect(
    useCallback(() => {
      if (refreshDashboardStats) {
        refreshDashboardStats().catch(() => {});
      }
    }, [refreshDashboardStats])
  );

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning,';
    if (hour < 17) return 'Good Afternoon,';
    return 'Good Evening,';
  };

  const fullName = user?.full_name || user?.name || 'Student';

  const progressData = getLearningProgress
    ? getLearningProgress()
    : {
        percent: 0,
        completedHours: 0,
        targetHours: (dailyGoalHours || 2) * 7,
        goalText: 'Start studying to track progress',
      };

  const totalDocsCount = dashboardStats?.totalDocuments ?? documents.length;
  const totalQuizzesCount = dashboardStats?.totalQuizzes ?? quizzes.length;
  const totalTasksCount = dashboardStats?.totalTasks ?? tasks.length;
  const completedTasksCount =
    dashboardStats?.completedTasks ?? tasks.filter((t) => t.completed).length;
  const pendingTasksCount = Math.max(0, totalTasksCount - completedTasksCount);
  const studyHoursVal = Number(
    dashboardStats?.totalStudyHours ?? progressData.completedHours ?? 0
  );
  const studyHoursDisplay = Number.isInteger(studyHoursVal)
    ? `${studyHoursVal}h`
    : `${studyHoursVal.toFixed(1)}h`;
  const dailyHoursVal = Number(dashboardStats?.dailyStudyHours ?? 0);
  const avgQuizScore = Math.round(Number(dashboardStats?.averageQuizScore ?? 0));

  // Unified real-time search across documents, quizzes, tasks, and flashcards
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingDocs = useMemo(() => {
    if (!normalizedQuery) return [];
    return documents
      .filter((d) =>
        `${d.title || ''} ${d.subject || ''}`.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 4);
  }, [documents, normalizedQuery]);

  const matchingQuizzes = useMemo(() => {
    if (!normalizedQuery) return [];
    return quizzes
      .filter((q) =>
        `${formatDocumentTitle(q.title) || ''} ${q.difficulty || ''}`
          .toLowerCase()
          .includes(normalizedQuery)
      )
      .slice(0, 4);
  }, [quizzes, normalizedQuery]);

  const matchingTasks = useMemo(() => {
    if (!normalizedQuery) return [];
    return tasks
      .filter((t) =>
        `${t.title || ''} ${t.subject || ''}`.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 4);
  }, [tasks, normalizedQuery]);

  const matchingFlashcards = useMemo(() => {
    if (!normalizedQuery) return [];
    return flashcards
      .filter((f) =>
        `${f.question || ''} ${f.answer || ''} ${f.deck || ''}`
          .toLowerCase()
          .includes(normalizedQuery)
      )
      .slice(0, 4);
  }, [flashcards, normalizedQuery]);

  const hasSearchResults =
    matchingDocs.length > 0 ||
    matchingQuizzes.length > 0 ||
    matchingTasks.length > 0 ||
    matchingFlashcards.length > 0;

  const recentDocs = useMemo(() => documents.slice(0, 3), [documents]);

  const handleDocumentPress = (doc) => {
    setActiveDocumentContext(doc);
    navigation.navigate(ROUTES.DOCUMENT_DETAILS, { documentId: doc.id });
  };

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (refreshUserData) await refreshUserData();
    } finally {
      setRefreshing(false);
    }
  }, [refreshUserData]);

  const quickActions = [
    {
      key: 'chat',
      label: 'AI Chat',
      subtitle: 'Ask tutor',
      icon: 'chatbubbles-outline',
      color: '#4F46E5',
      bg: isDark ? '#1E1B4B' : '#EEF2FF',
      onPress: () => navigation.navigate(ROUTES.TAB_CHAT),
    },
    {
      key: 'upload',
      label: 'Upload PDF',
      subtitle: 'Add notes',
      icon: 'cloud-upload-outline',
      color: '#0284C7',
      bg: isDark ? '#0C4A6E' : '#E0F2FE',
      onPress: () => navigation.navigate(ROUTES.PDF_UPLOAD),
    },
    {
      key: 'quiz',
      label: 'Create Quiz',
      subtitle: 'Test recall',
      icon: 'help-circle-outline',
      color: '#7C3AED',
      bg: isDark ? '#2E1065' : '#F3E8FF',
      onPress: () => navigation.navigate(ROUTES.QUIZ),
    },
    {
      key: 'flashcards',
      label: 'Flashcards',
      subtitle: 'Quick decks',
      icon: 'layers-outline',
      color: '#059669',
      bg: isDark ? '#064E3B' : '#DCFCE7',
      onPress: () => navigation.navigate(ROUTES.FLASHCARDS),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Personalized Top Header */}
        <View style={styles.topHeader}>
          <View style={styles.greetingCol}>
            <Text style={styles.greetingSub}>{getGreeting()}</Text>
            <Text style={styles.greetingName} numberOfLines={1}>
              {fullName} 👋
            </Text>
            <Text style={styles.taglineSub}>Keep learning, keep growing.</Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.notificationBtn}
              onPress={() => navigation.navigate(ROUTES.NOTIFICATIONS)}
              activeOpacity={0.75}
              accessibilityLabel="Notifications"
            >
              <Ionicons
                name="notifications-outline"
                size={20}
                color={themeColors.textPrimary}
              />
              {notificationsEnabled && pendingTasksCount > 0 ? (
                <View style={styles.notifDot} />
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.avatarBtn}
              onPress={() => navigation.navigate(ROUTES.TAB_PROFILE)}
              activeOpacity={0.8}
              accessibilityLabel="Open Profile"
            >
              <Avatar
                uri={user?.avatar_url}
                name={fullName}
                size={44}
                isDark={isDark}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Smart Search Bar */}
        <View style={styles.searchBox}>
          <Ionicons
            name="search-outline"
            size={18}
            color={themeColors.textMuted}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Search documents, quizzes, flashcards, tasks..."
            placeholderTextColor={themeColors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={18} color={themeColors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Live Search Dropdown Results */}
        {normalizedQuery ? (
          <View style={styles.searchResultsContainer}>
            <View style={styles.searchHeaderRow}>
              <Text style={styles.searchResultsTitle}>Search Results</Text>
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Text style={styles.clearSearchText}>Clear</Text>
              </TouchableOpacity>
            </View>

            {!hasSearchResults ? (
              <View style={styles.noResultsBox}>
                <Ionicons name="search-outline" size={24} color={themeColors.textMuted} />
                <Text style={styles.noResultsText}>
                  No matches found for "{searchQuery.trim()}"
                </Text>
              </View>
            ) : null}

            {matchingDocs.length > 0 ? (
              <View style={styles.resultGroup}>
                <Text style={styles.groupLabel}>Documents ({matchingDocs.length})</Text>
                {matchingDocs.map((doc) => (
                  <TouchableOpacity
                    key={`doc_${doc.id}`}
                    style={styles.searchResultItem}
                    onPress={() => {
                      setSearchQuery('');
                      handleDocumentPress(doc);
                    }}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={16}
                      color={COLORS.primary}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.searchResultText} numberOfLines={1}>
                      {doc.title}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={themeColors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {matchingQuizzes.length > 0 ? (
              <View style={styles.resultGroup}>
                <Text style={styles.groupLabel}>Quizzes ({matchingQuizzes.length})</Text>
                {matchingQuizzes.map((q) => (
                  <TouchableOpacity
                    key={`quiz_${q.id}`}
                    style={styles.searchResultItem}
                    onPress={() => {
                      setSearchQuery('');
                      navigation.navigate(ROUTES.QUIZ, {
                        quizId: q.id,
                        docId: q.document_id || q.documentId,
                        docTitle: formatDocumentTitle(q.title),
                      });
                    }}
                  >
                    <Ionicons
                      name="help-circle-outline"
                      size={16}
                      color="#7C3AED"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.searchResultText} numberOfLines={1}>
                      {formatDocumentTitle(q.title)}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={themeColors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {matchingTasks.length > 0 ? (
              <View style={styles.resultGroup}>
                <Text style={styles.groupLabel}>Tasks ({matchingTasks.length})</Text>
                {matchingTasks.map((t) => (
                  <TouchableOpacity
                    key={`task_${t.id}`}
                    style={styles.searchResultItem}
                    onPress={() => {
                      setSearchQuery('');
                      navigation.navigate(ROUTES.TASKS);
                    }}
                  >
                    <Ionicons
                      name={t.completed ? 'checkmark-circle' : 'ellipse-outline'}
                      size={16}
                      color="#10B981"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.searchResultText} numberOfLines={1}>
                      {t.title}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={themeColors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {matchingFlashcards.length > 0 ? (
              <View style={styles.resultGroup}>
                <Text style={styles.groupLabel}>Flashcards ({matchingFlashcards.length})</Text>
                {matchingFlashcards.map((f) => (
                  <TouchableOpacity
                    key={`fc_${f.id}`}
                    style={styles.searchResultItem}
                    onPress={() => {
                      setSearchQuery('');
                      navigation.navigate(ROUTES.FLASHCARDS);
                    }}
                  >
                    <Ionicons
                      name="layers-outline"
                      size={16}
                      color="#059669"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.searchResultText} numberOfLines={1}>
                      {f.question}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={themeColors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 4 Live Dashboard Statistics Cards (2x2 Grid) */}
        <View style={styles.statsGrid}>
          <View style={styles.statsRow}>
            <StatCard
              icon="document-text-outline"
              value={String(totalDocsCount)}
              label="Total Documents"
              subtitle="Uploaded study PDFs"
              color="#4F46E5"
              style={styles.statGridItemLeft}
              onPress={() => navigation.navigate(ROUTES.TAB_MATERIALS)}
            />
            <StatCard
              icon="help-circle-outline"
              value={String(totalQuizzesCount)}
              label="Total Quizzes"
              subtitle={avgQuizScore > 0 ? `Avg score: ${avgQuizScore}%` : 'AI practice tests'}
              color="#7C3AED"
              style={styles.statGridItemRight}
              onPress={() => navigation.navigate(ROUTES.QUIZ)}
            />
          </View>

          <View style={styles.statsRow}>
            <StatCard
              icon="checkmark-circle-outline"
              value={String(completedTasksCount)}
              label="Completed Tasks"
              subtitle={
                totalTasksCount > 0
                  ? `${completedTasksCount} of ${totalTasksCount} finished`
                  : 'Create study tasks'
              }
              color="#10B981"
              style={styles.statGridItemLeft}
              onPress={() => navigation.navigate(ROUTES.TASKS)}
            />
            <StatCard
              icon="time-outline"
              value={studyHoursDisplay}
              label="Study Hours"
              subtitle={`Goal: ${dailyGoalHours || 2}h / day`}
              color="#0EA5E9"
              style={styles.statGridItemRight}
              onPress={() => navigation.navigate(ROUTES.ANALYTICS)}
            />
          </View>
        </View>

        {/* Upgraded Learning Progress Card */}
        <ProgressCard
          percent={progressData.percent}
          completedHours={progressData.completedHours}
          targetHours={progressData.targetHours}
          goalText={progressData.goalText}
          completedTasks={completedTasksCount}
          totalTasks={totalTasksCount}
          dailyHours={dailyHoursVal}
          dailyGoalHours={dailyGoalHours || 2}
          streakDays={dashboardStats?.studyStreakDays || 1}
          onPressDetails={() => navigation.navigate(ROUTES.ANALYTICS)}
        />

        {/* Quick Actions 2x2 Cards */}
        <Text style={styles.sectionHeaderTitle}>Quick Actions</Text>
        <View style={styles.quickActionsGrid}>
          {quickActions.map((action) => (
            <TouchableOpacity
              key={action.key}
              style={styles.quickActionCard}
              onPress={action.onPress}
              activeOpacity={0.82}
            >
              <View style={[styles.qaIconCircle, { backgroundColor: action.bg }]}>
                <Ionicons name={action.icon} size={20} color={action.color} />
              </View>
              <View style={styles.qaTextCol}>
                <Text style={styles.qaTitle} numberOfLines={1}>
                  {action.label}
                </Text>
                <Text style={styles.qaSubtitle} numberOfLines={1}>
                  {action.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color={themeColors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Recent Documents Section */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeaderTitle, { marginTop: 0, marginBottom: 0 }]}>
            Recent Documents
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate(ROUTES.TAB_MATERIALS)}>
            <Text style={styles.seeAllLink}>See All</Text>
          </TouchableOpacity>
        </View>

        {recentDocs.length > 0 ? (
          recentDocs.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onPress={() => handleDocumentPress(doc)}
            />
          ))
        ) : (
          <View style={styles.emptyDocsCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="document-text-outline" size={26} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyDocsTitle}>No study materials uploaded yet</Text>
            <Text style={styles.emptyDocsSub}>
              Upload your lecture notes, syllabus, or textbook PDFs to generate AI summaries,
              flashcards, and quizzes.
            </Text>
            <TouchableOpacity
              style={styles.emptyUploadBtn}
              onPress={() => navigation.navigate(ROUTES.PDF_UPLOAD)}
              activeOpacity={0.85}
            >
              <Ionicons
                name="cloud-upload-outline"
                size={16}
                color={COLORS.textWhite}
                style={{ marginRight: 6 }}
              />
              <Text style={styles.emptyUploadBtnText}>Upload First PDF</Text>
            </TouchableOpacity>
          </View>
        )}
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
    container: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 28,
    },
    topHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    greetingCol: {
      flex: 1,
      paddingRight: 12,
    },
    greetingSub: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    greetingName: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.3,
      marginTop: 1,
    },
    taglineSub: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    notificationBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      ...(isDark ? {} : SHADOWS.subtle),
    },
    notifDot: {
      position: 'absolute',
      top: 9,
      right: 10,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: COLORS.primary,
      borderWidth: 1.5,
      borderColor: colors.surface,
    },
    avatarBtn: {
      borderRadius: 23,
      borderWidth: 1.5,
      borderColor: isDark ? colors.border : COLORS.primaryLight,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      paddingHorizontal: 14,
      height: 46,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 16,
      ...(isDark ? {} : SHADOWS.subtle),
    },
    searchIcon: {
      marginRight: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: SIZES.fontSm,
      color: colors.textPrimary,
      paddingVertical: 8,
    },
    searchResultsContainer: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 14,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
      ...SHADOWS.subtle,
    },
    searchHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    searchResultsTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    clearSearchText: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    noResultsBox: {
      alignItems: 'center',
      paddingVertical: 14,
    },
    noResultsText: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 6,
    },
    resultGroup: {
      marginTop: 8,
    },
    groupLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      marginBottom: 4,
    },
    searchResultItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    searchResultText: {
      fontSize: 13,
      color: colors.textPrimary,
      flex: 1,
    },
    statsGrid: {
      marginBottom: 14,
      gap: 10,
    },
    statsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    statGridItemLeft: {
      marginRight: 5,
    },
    statGridItemRight: {
      marginLeft: 5,
    },
    sectionHeaderTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      marginTop: 18,
      marginBottom: 12,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 18,
      marginBottom: 12,
    },
    seeAllLink: {
      fontSize: SIZES.fontSm,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    quickActionsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 10,
    },
    quickActionCard: {
      width: '48.5%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      ...(isDark ? {} : SHADOWS.subtle),
    },
    qaIconCircle: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    qaTextCol: {
      flex: 1,
      paddingRight: 4,
    },
    qaTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    qaSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 1,
    },
    emptyDocsCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      marginTop: 4,
    },
    emptyIconCircle: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: isDark ? '#1E1B4B' : colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    emptyDocsTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 6,
      textAlign: 'center',
    },
    emptyDocsSub: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 18,
      marginBottom: 16,
      paddingHorizontal: 10,
    },
    emptyUploadBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.primary,
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: SIZES.radiusMd,
    },
    emptyUploadBtnText: {
      color: COLORS.textWhite,
      fontSize: 13,
      fontWeight: '700',
    },
  });

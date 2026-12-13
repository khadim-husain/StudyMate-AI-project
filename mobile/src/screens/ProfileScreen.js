import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { api } from '../services/api';
import { SUPPORTED_LANGUAGES } from '../constants/translations';

export const ProfileScreen = ({ navigation }) => {
  const {
    user,
    logout,
    themeMode,
    isDark,
    themeColors,
    language,
    t,
    userPreferences,
    dailyGoalHours,
    dashboardStats,
    refreshUserProfile,
    refreshDashboardStats,
    fetchUserPreferences,
  } = useApp();

  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [openTicketCount, setOpenTicketCount] = useState(0);

  const loadDynamicProfileData = useCallback(async () => {
    const tasks = [];
    if (refreshUserProfile) tasks.push(refreshUserProfile());
    if (refreshDashboardStats) tasks.push(refreshDashboardStats());
    if (fetchUserPreferences) tasks.push(fetchUserPreferences());
    tasks.push(
      api.support
        .getTickets()
        .then((list) => {
          const openCount = Array.isArray(list)
            ? list.filter((item) => (item.status || '').toLowerCase() !== 'closed').length
            : 0;
          setOpenTicketCount(openCount);
        })
        .catch(() => {})
    );
    await Promise.allSettled(tasks);
  }, [refreshUserProfile, refreshDashboardStats, fetchUserPreferences]);

  useFocusEffect(
    useCallback(() => {
      loadDynamicProfileData();
    }, [loadDynamicProfileData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadDynamicProfileData();
    } finally {
      setRefreshing(false);
    }
  }, [loadDynamicProfileData]);

  const performLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      setIsLogoutModalOpen(false);
      const rootNav = navigation.getParent() || navigation;
      if (rootNav.reset) {
        rootNav.reset({
          index: 0,
          routes: [{ name: ROUTES.LOGIN }],
        });
      } else {
        rootNav.navigate(ROUTES.LOGIN);
      }
    } catch (err) {
      console.warn('Error during logout:', err);
      setIsLogoutModalOpen(false);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleLogout = () => {
    setIsLogoutModalOpen(true);
  };

  const appVersion = Constants?.expoConfig?.version || '1.0.0';
  const displayName = user?.full_name || user?.name || 'StudyMate Student';
  const academicLabel = user?.academic_level || t('studentAccount') || 'Student Account';
  const metaSubtitle = [user?.study_field, user?.institution].filter(Boolean).join(' • ');
  const memberSinceText = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    : null;

  const isNotificationsOn = userPreferences?.notifications_enabled ?? true;
  const reminderTime = userPreferences?.study_reminder_time || '18:00';
  const notificationsSummary = isNotificationsOn
    ? `${t('notificationsOn') || 'Active'} • ${reminderTime}`
    : t('notificationsPaused') || 'Paused';

  const themeLabel =
    themeMode === 'system'
      ? `${t('themeSystem') || 'System'} (${isDark ? (t('themeDark') || 'Dark') : (t('themeLight') || 'Light')})`
      : themeMode === 'dark'
        ? t('themeDark') || 'Dark'
        : t('themeLight') || 'Light';

  const languageLabel =
    SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label || 'English';

  const hasPassword = user?.has_password !== false;
  const effectiveGoalHours = userPreferences?.daily_goal_hours || dailyGoalHours || 2;

  const snapshotItems = [
    {
      key: 'docs',
      value: String(dashboardStats?.totalDocuments ?? 0),
      label: t('documents') || 'Docs',
      icon: 'document-text-outline',
      color: COLORS.primary,
      onPress: () => navigation.navigate(ROUTES.TAB_MATERIALS),
    },
    {
      key: 'tasks',
      value: `${dashboardStats?.completedTasks ?? 0}/${dashboardStats?.totalTasks ?? 0}`,
      label: t('tasks') || 'Tasks',
      icon: 'checkbox-outline',
      color: '#10B981',
      onPress: () => navigation.navigate(ROUTES.TASKS),
    },
    {
      key: 'quiz',
      value: `${Math.round(dashboardStats?.averageQuizScore ?? 0)}%`,
      label: t('quizAvg') || 'Quiz Avg',
      icon: 'ribbon-outline',
      color: '#3B82F6',
      onPress: () => navigation.navigate(ROUTES.ANALYTICS),
    },
    {
      key: 'streak',
      value: `${dashboardStats?.studyStreakDays ?? 1}d`,
      label: t('streak') || 'Streak',
      icon: 'flame-outline',
      color: '#F59E0B',
      onPress: () => navigation.navigate(ROUTES.ANALYTICS),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            if (navigation.canGoBack()) navigation.goBack();
            else navigation.navigate(ROUTES.TAB_HOME);
          }}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('profileTitle') || 'Profile & Settings'}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
      >
        {/* User Profile Card */}
        <TouchableOpacity
          style={[styles.userCard, SHADOWS.subtle]}
          onPress={() => navigation.navigate(ROUTES.EDIT_PROFILE)}
          activeOpacity={0.85}
        >
          <View style={styles.avatarWrapper}>
            <Avatar uri={user?.avatar_url} name={displayName} size={64} isDark={isDark} />
            <View style={styles.editBadge}>
              <Ionicons name="pencil" size={11} color={COLORS.textWhite} />
            </View>
          </View>

          <View style={styles.userInfoCol}>
            <Text style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.userEmail} numberOfLines={1}>
              {user?.email || 'student@university.edu'}
            </Text>

            {metaSubtitle ? (
              <Text style={styles.metaSubtitle} numberOfLines={1}>
                {metaSubtitle}
              </Text>
            ) : null}

            <View style={styles.badgeRow}>
              <View style={styles.roleBadge}>
                <Ionicons
                  name="school"
                  size={12}
                  color={isDark ? '#A5B4FC' : COLORS.primary}
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.roleBadgeText}>{academicLabel}</Text>
              </View>

              {user?.auth_provider === 'google' ? (
                <View style={[styles.providerBadge, { backgroundColor: isDark ? '#172554' : '#DBEAFE' }]}>
                  <Ionicons name="logo-google" size={11} color="#3B82F6" style={{ marginRight: 4 }} />
                  <Text style={[styles.providerBadgeText, { color: isDark ? '#93C5FD' : '#1D4ED8' }]}>
                    Google
                  </Text>
                </View>
              ) : null}

              {user?.email_verified ? (
                <View style={[styles.providerBadge, { backgroundColor: isDark ? '#064E3B' : '#DCFCE7' }]}>
                  <Ionicons name="checkmark-circle" size={11} color="#10B981" style={{ marginRight: 3 }} />
                  <Text style={[styles.providerBadgeText, { color: isDark ? '#6EE7B7' : '#047857' }]}>
                    {t('verified') || 'Verified'}
                  </Text>
                </View>
              ) : null}
            </View>

            {user?.bio ? (
              <Text style={styles.bioText} numberOfLines={2}>
                {user.bio}
              </Text>
            ) : null}

            <View style={styles.metaFooterRow}>
              <Text style={styles.metaFooterText}>
                {t('dailyGoal') || 'Daily Goal'}: {effectiveGoalHours} {t('hoursPerDay') || 'hrs / day'}
              </Text>
              {memberSinceText ? (
                <Text style={styles.metaFooterText}>
                  • {t('memberSince') || 'Member since'} {memberSinceText}
                </Text>
              ) : null}
            </View>
          </View>

          <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
        </TouchableOpacity>

        {/* Live Study Snapshot */}
        <View style={[styles.snapshotCard, SHADOWS.subtle]}>
          <View style={styles.snapshotHeaderRow}>
            <Text style={styles.snapshotTitle}>{t('studySnapshot') || 'Study Snapshot'}</Text>
            <TouchableOpacity onPress={() => navigation.navigate(ROUTES.ANALYTICS)}>
              <Text style={styles.snapshotLink}>Analytics</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.snapshotGrid}>
            {snapshotItems.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.snapshotItem}
                onPress={item.onPress}
                activeOpacity={0.75}
              >
                <View
                  style={[
                    styles.snapshotIconCircle,
                    { backgroundColor: isDark ? '#0F172A' : `${item.color}15` },
                  ]}
                >
                  <Ionicons name={item.icon} size={16} color={item.color} />
                </View>
                <Text style={styles.snapshotValue}>{item.value}</Text>
                <Text style={styles.snapshotLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Menu Items List */}
        <View style={[styles.menuContainer, SHADOWS.subtle]}>
          {/* Edit Profile */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate(ROUTES.EDIT_PROFILE)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#2E1065' : '#EDE9FE' }]}>
                <Ionicons name="person-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>{t('editProfile') || 'Edit Profile'}</Text>
            </View>
            <View style={styles.menuRightValue}>
              {user?.institution ? (
                <Text style={styles.menuValueText} numberOfLines={1}>
                  {user.institution}
                </Text>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Change / Set Password */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate(ROUTES.CHANGE_PASSWORD)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#450A0A' : '#FEE2E2' }]}>
                <Ionicons name="lock-closed-outline" size={18} color="#EF4444" />
              </View>
              <Text style={styles.menuLabel}>
                {hasPassword
                  ? t('changePassword') || 'Change Password'
                  : t('setPassword') || 'Set Account Password'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Notifications */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate(ROUTES.NOTIFICATIONS)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#451A03' : '#FEF3C7' }]}>
                <Ionicons name="notifications-outline" size={18} color="#F59E0B" />
              </View>
              <Text style={styles.menuLabel}>{t('notifications') || 'Notifications'}</Text>
            </View>
            <View style={styles.menuRightValue}>
              <Text style={styles.menuValueText}>{notificationsSummary}</Text>
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Theme */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate(ROUTES.THEME_SETTINGS)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#2E1065' : '#EDE9FE' }]}>
                <Ionicons name="color-palette-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>{t('theme') || 'Theme'}</Text>
            </View>
            <View style={styles.menuRightValue}>
              <Text style={styles.menuValueText}>{themeLabel}</Text>
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Language */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate(ROUTES.LANGUAGE_SETTINGS)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#172554' : '#DBEAFE' }]}>
                <Ionicons name="globe-outline" size={18} color="#3B82F6" />
              </View>
              <Text style={styles.menuLabel}>{t('language') || 'Language'}</Text>
            </View>
            <View style={styles.menuRightValue}>
              <Text style={styles.menuValueText}>{languageLabel}</Text>
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Help & Support */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => navigation.navigate(ROUTES.HELP_SUPPORT)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#064E3B' : '#DCFCE7' }]}>
                <Ionicons name="help-circle-outline" size={18} color="#10B981" />
              </View>
              <Text style={styles.menuLabel}>{t('helpSupport') || 'Help & Support'}</Text>
            </View>
            <View style={styles.menuRightValue}>
              {openTicketCount > 0 ? (
                <View style={styles.ticketCountBadge}>
                  <Text style={styles.ticketCountText}>{openTicketCount} open</Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Log Out */}
          <TouchableOpacity
            style={styles.menuRow}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#450A0A' : '#FEE2E2' }]}>
                <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
              </View>
              <Text style={[styles.menuLabel, { color: COLORS.danger }]}>{t('logOut') || 'Log Out'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* App Version Info */}
        <View style={styles.versionContainer}>
          <Text style={styles.versionText}>StudyMate AI • Version {appVersion}</Text>
          <Text style={styles.versionSub}>AI-Powered Student Learning Platform</Text>
        </View>
      </ScrollView>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={isLogoutModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => !isLoggingOut && setIsLogoutModalOpen(false)}
      >
        <View style={[styles.modalOverlay, styles.logoutModalOverlay]}>
          <View style={[styles.modalContent, styles.logoutModalContent, SHADOWS.glow]}>
            <View style={styles.logoutIconCircle}>
              <Ionicons name="log-out-outline" size={32} color={COLORS.danger} />
            </View>

            <Text style={styles.logoutModalTitle}>{t('logoutConfirmTitle') || 'Log Out'}</Text>
            <Text style={styles.logoutModalSubtitle}>
              {t('logoutConfirmMessage') || 'Are you sure you want to log out of StudyMate AI?'}
            </Text>

            <View style={styles.logoutButtonRow}>
              <TouchableOpacity
                style={styles.logoutCancelBtn}
                onPress={() => setIsLogoutModalOpen(false)}
                disabled={isLoggingOut}
              >
                <Text style={styles.logoutCancelBtnText}>{t('cancel') || 'Cancel'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.logoutConfirmBtn}
                onPress={performLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.logoutConfirmBtnText}>{t('logOut') || 'Log Out'}</Text>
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
      padding: 6,
    },
    headerTitle: {
      fontSize: SIZES.fontLg,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    container: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 32,
    },
    userCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 18,
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    avatarWrapper: {
      position: 'relative',
      marginRight: 14,
      alignSelf: 'flex-start',
      marginTop: 2,
    },
    editBadge: {
      position: 'absolute',
      bottom: -2,
      right: -2,
      backgroundColor: COLORS.primary,
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.surface,
    },
    userInfoCol: {
      flex: 1,
      paddingRight: 10,
    },
    userName: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    userEmail: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    metaSubtitle: {
      fontSize: 12,
      fontWeight: '600',
      color: isDark ? '#CBD5E1' : '#475569',
      marginBottom: 6,
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 6,
    },
    roleBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE',
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 8,
    },
    roleBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    providerBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 3,
      paddingHorizontal: 7,
      borderRadius: 8,
    },
    providerBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    bioText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 16,
      marginBottom: 6,
    },
    metaFooterRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    metaFooterText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    snapshotCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 16,
      marginBottom: 16,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    snapshotHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    snapshotTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    snapshotLink: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    snapshotGrid: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 8,
    },
    snapshotItem: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 10,
      paddingHorizontal: 4,
      borderRadius: SIZES.radiusMd,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
    },
    snapshotIconCircle: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    snapshotValue: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    snapshotLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    menuContainer: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      paddingVertical: 6,
      marginBottom: 20,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    menuLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
    },
    iconBox: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    menuLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    menuRightValue: {
      flexDirection: 'row',
      alignItems: 'center',
      maxWidth: '45%',
    },
    menuValueText: {
      fontSize: 13,
      color: colors.textMuted,
      marginRight: 6,
      fontWeight: '600',
    },
    ticketCountBadge: {
      backgroundColor: isDark ? '#064E3B' : '#DCFCE7',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 10,
      marginRight: 6,
    },
    ticketCountText: {
      fontSize: 11,
      fontWeight: '700',
      color: isDark ? '#6EE7B7' : '#047857',
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginLeft: 64,
    },
    versionContainer: {
      alignItems: 'center',
      paddingVertical: 10,
    },
    versionText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      marginBottom: 2,
    },
    versionSub: {
      fontSize: 11,
      color: colors.textMuted,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
    },
    logoutModalOverlay: {
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalContent: {
      backgroundColor: colors.surface,
    },
    logoutModalContent: {
      borderRadius: 24,
      alignItems: 'center',
      width: '100%',
      maxWidth: 400,
      paddingVertical: 28,
      paddingHorizontal: 24,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    logoutIconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: isDark ? '#450A0A' : '#FEE2E2',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    logoutModalTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 8,
      textAlign: 'center',
    },
    logoutModalSubtitle: {
      fontSize: SIZES.fontSm,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 24,
      paddingHorizontal: 8,
    },
    logoutButtonRow: {
      flexDirection: 'row',
      width: '100%',
      gap: 12,
    },
    logoutCancelBtn: {
      flex: 1,
      height: 48,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? '#0F172A' : colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logoutCancelBtnText: {
      fontSize: SIZES.fontMd,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    logoutConfirmBtn: {
      flex: 1,
      height: 48,
      borderRadius: 14,
      backgroundColor: COLORS.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logoutConfirmBtnText: {
      fontSize: SIZES.fontMd,
      fontWeight: '700',
      color: '#FFFFFF',
    },
  });

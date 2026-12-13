import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';

const REMINDER_TIMES = ['08:00', '12:00', '16:00', '18:00', '20:00', '21:30'];

export const NotificationsScreen = ({ navigation }) => {
  const { userPreferences, updateUserPreferences, themeColors, isDark, t } = useApp();
  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const [prefs, setPrefs] = useState({
    notifications_enabled: true,
    study_reminders: true,
    task_deadline_reminders: true,
    quiz_reminders: true,
    daily_study_goals: true,
    doc_processing_notifications: true,
    study_reminder_time: '18:00',
  });

  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (userPreferences) {
      setPrefs({
        notifications_enabled: userPreferences.notifications_enabled ?? true,
        study_reminders: userPreferences.study_reminders ?? true,
        task_deadline_reminders: userPreferences.task_deadline_reminders ?? true,
        quiz_reminders: userPreferences.quiz_reminders ?? true,
        daily_study_goals: userPreferences.daily_study_goals ?? true,
        doc_processing_notifications: userPreferences.doc_processing_notifications ?? true,
        study_reminder_time: userPreferences.study_reminder_time || '18:00',
      });
    }
  }, [userPreferences]);

  const savePartialPreference = async (patch) => {
    const previous = { ...prefs };
    setPrefs((prev) => ({ ...prev, ...patch }));
    setFeedback({ type: '', text: '' });

    const res = await updateUserPreferences(patch);
    if (res?.success) {
      setFeedback({ type: 'success', text: 'Preferences saved to your account' });
      setTimeout(() => setFeedback({ type: '', text: '' }), 2200);
    } else {
      setPrefs(previous);
      setFeedback({
        type: 'error',
        text: res?.error || 'Could not save notification setting. Reverted.',
      });
    }
  };

  const handleToggle = (key) => {
    savePartialPreference({ [key]: !prefs[key] });
  };

  const notificationItems = [
    {
      key: 'study_reminders',
      title: t('studyReminders') || 'Study Reminders',
      desc: 'Daily study nudge based on your active revision plan.',
      icon: 'school-outline',
      color: COLORS.primary,
    },
    {
      key: 'task_deadline_reminders',
      title: t('taskDeadlines') || 'Task Deadline Reminders',
      desc: 'Alerts before your homework and assignment due dates.',
      icon: 'alarm-outline',
      color: '#F59E0B',
    },
    {
      key: 'quiz_reminders',
      title: t('quizReminders') || 'Quiz Reminders',
      desc: 'Spaced repetition alerts for weak quiz topics.',
      icon: 'help-circle-outline',
      color: '#3B82F6',
    },
    {
      key: 'daily_study_goals',
      title: t('dailyGoals') || 'Daily Study Goals',
      desc: 'Progress alerts when approaching your daily learning target.',
      icon: 'flame-outline',
      color: '#EF4444',
    },
    {
      key: 'doc_processing_notifications',
      title: t('docProcessing') || 'Document Processing',
      desc: 'Notification when uploaded PDFs finish AI embedding & indexing.',
      icon: 'document-text-outline',
      color: '#10B981',
    },
  ];

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_PROFILE });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('notifications') || 'Notification Settings'}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Save / Error Banner */}
        {feedback.text ? (
          <View style={feedback.type === 'error' ? styles.errorBanner : styles.savedBanner}>
            <Ionicons
              name={feedback.type === 'error' ? 'alert-circle' : 'checkmark-circle'}
              size={16}
              color={feedback.type === 'error' ? '#DC2626' : '#059669'}
              style={{ marginRight: 6 }}
            />
            <Text style={feedback.type === 'error' ? styles.errorText : styles.savedText}>
              {feedback.text}
            </Text>
          </View>
        ) : null}

        {/* Master Switch Card */}
        <View style={[styles.masterCard, SHADOWS.subtle]}>
          <View style={styles.masterLeft}>
            <View style={styles.masterIconCircle}>
              <Ionicons name="notifications" size={24} color={COLORS.primary} />
            </View>
            <View style={styles.masterTextCol}>
              <Text style={styles.masterTitle}>
                {t('enableAllNotifications') || 'Allow Notifications'}
              </Text>
              <Text style={styles.masterSubtitle}>
                Master switch to enable or pause all learning alerts.
              </Text>
            </View>
          </View>

          <Switch
            value={prefs.notifications_enabled}
            onValueChange={() => handleToggle('notifications_enabled')}
            trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: COLORS.primary }}
            thumbColor={'#FFFFFF'}
          />
        </View>

        {/* Reminder Time Schedule */}
        <Text style={styles.sectionHeader}>{t('reminderTime') || 'Daily Reminder Time'}</Text>
        <View style={[styles.timeCard, SHADOWS.subtle, !prefs.notifications_enabled && styles.rowDisabled]}>
          <Text style={styles.timeHint}>
            Choose when you want your daily revision nudge delivered:
          </Text>
          <View style={styles.timeChipsRow}>
            {REMINDER_TIMES.map((timeVal) => {
              const selected = prefs.study_reminder_time === timeVal;
              return (
                <TouchableOpacity
                  key={timeVal}
                  style={[styles.timeChip, selected && styles.timeChipActive]}
                  disabled={!prefs.notifications_enabled}
                  onPress={() => savePartialPreference({ study_reminder_time: timeVal })}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name="time-outline"
                    size={14}
                    color={selected ? COLORS.primary : themeColors.textSecondary}
                    style={{ marginRight: 5 }}
                  />
                  <Text style={[styles.timeChipText, selected && styles.timeChipTextActive]}>
                    {timeVal}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Category Toggles */}
        <Text style={styles.sectionHeader}>Alert Preferences</Text>

        <View style={[styles.listCard, SHADOWS.subtle]}>
          {notificationItems.map((item, index) => {
            const isRowDisabled = !prefs.notifications_enabled;

            return (
              <React.Fragment key={item.key}>
                <View style={[styles.toggleRow, isRowDisabled && styles.rowDisabled]}>
                  <View
                    style={[
                      styles.itemIconCircle,
                      { backgroundColor: isDark ? '#1E1B4B' : `${item.color}15` },
                    ]}
                  >
                    <Ionicons name={item.icon} size={20} color={item.color} />
                  </View>

                  <View style={styles.itemTextCol}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.itemDesc}>{item.desc}</Text>
                  </View>

                  <Switch
                    value={prefs[item.key] && prefs.notifications_enabled}
                    disabled={isRowDisabled}
                    onValueChange={() => handleToggle(item.key)}
                    trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: item.color }}
                    thumbColor={'#FFFFFF'}
                  />
                </View>

                {index < notificationItems.length - 1 && <View style={styles.divider} />}
              </React.Fragment>
            );
          })}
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
      paddingTop: 16,
      paddingBottom: 40,
    },
    savedBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#064E3B' : '#ECFDF5',
      borderColor: isDark ? '#047857' : '#A7F3D0',
      borderWidth: 1,
      borderRadius: SIZES.radiusMd,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 16,
    },
    savedText: {
      fontSize: 13,
      color: isDark ? '#6EE7B7' : '#059669',
      fontWeight: '700',
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
      borderColor: isDark ? '#991B1B' : '#FCA5A5',
      borderWidth: 1,
      borderRadius: SIZES.radiusMd,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 16,
    },
    errorText: {
      fontSize: 13,
      color: isDark ? '#FCA5A5' : '#DC2626',
      fontWeight: '700',
    },
    masterCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 22,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    masterLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      paddingRight: 12,
    },
    masterIconCircle: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 14,
    },
    masterTextCol: {
      flex: 1,
    },
    masterTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    masterSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    sectionHeader: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 10,
      marginLeft: 4,
    },
    timeCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 16,
      marginBottom: 22,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    timeHint: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 12,
    },
    timeChipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    timeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
    },
    timeChipActive: {
      borderColor: COLORS.primary,
      backgroundColor: isDark ? '#2E1065' : '#EDE9FE',
    },
    timeChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    timeChipTextActive: {
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    listCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 14,
    },
    rowDisabled: {
      opacity: 0.45,
    },
    itemIconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    itemTextCol: {
      flex: 1,
      paddingRight: 10,
    },
    itemTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    itemDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
    },
  });

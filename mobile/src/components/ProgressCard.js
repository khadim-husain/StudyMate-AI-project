import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { useTheme } from '../context/AppContext';
import { CircularScoreRing } from './CircularScoreRing';

export const ProgressCard = ({
  percent = 0,
  completedHours = 0,
  targetHours = 14,
  goalText = '',
  completedTasks = 0,
  totalTasks = 0,
  dailyHours = 0,
  dailyGoalHours = 2,
  streakDays = 1,
  onPressDetails,
  onViewDetails,
}) => {
  const { colors, isDark } = useTheme();
  const safePercent = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const weeklyRatio =
    targetHours > 0 ? Math.min(100, Math.round(((Number(completedHours) || 0) / targetHours) * 100)) : 0;
  const dailyRatio =
    dailyGoalHours > 0
      ? Math.min(100, Math.round(((Number(dailyHours) || 0) / dailyGoalHours) * 100))
      : 0;

  const handleDetails = onPressDetails || onViewDetails;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        !isDark && SHADOWS.subtle,
      ]}
    >
      {/* Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Learning Progress
          </Text>
          <View
            style={[
              styles.streakBadge,
              { backgroundColor: isDark ? '#422006' : '#FEF3C7' },
            ]}
          >
            <Ionicons name="flame" size={12} color="#D97706" style={{ marginRight: 3 }} />
            <Text style={styles.streakText}>{streakDays || 1}d</Text>
          </View>
        </View>

        {handleDetails ? (
          <TouchableOpacity
            onPress={handleDetails}
            style={[
              styles.detailsBtn,
              { backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF' },
            ]}
            activeOpacity={0.75}
          >
            <Text style={[styles.detailsText, { color: isDark ? '#A5B4FC' : COLORS.primary }]}>
              View Details
            </Text>
            <Ionicons
              name="chevron-forward"
              size={13}
              color={isDark ? '#A5B4FC' : COLORS.primary}
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Main Content */}
      <View style={styles.mainRow}>
        <View style={styles.ringCol}>
          <CircularScoreRing
            percentage={safePercent}
            size={94}
            strokeWidth={9}
            activeColor={COLORS.primary}
            trackColor={isDark ? '#1E293B' : '#EDE9FE'}
            label="Overall"
            textColor={colors.textPrimary}
            labelColor={colors.textMuted}
          />
        </View>

        <View style={styles.statsCol}>
          {/* Weekly Study Goal */}
          <View style={styles.metricBlock}>
            <View style={styles.metricTopRow}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
                Weekly Study Goal
              </Text>
              <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                {completedHours} / {targetHours} hrs
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: isDark ? '#1E293B' : '#EEF2FF' },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: `${weeklyRatio}%`, backgroundColor: COLORS.primary },
                ]}
              />
            </View>
          </View>

          {/* Daily Progress */}
          <View style={styles.metricBlock}>
            <View style={styles.metricTopRow}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
                Daily Progress
              </Text>
              <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                {dailyHours} / {dailyGoalHours} hrs
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: isDark ? '#1E293B' : '#ECFDF5' },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: `${dailyRatio}%`, backgroundColor: '#10B981' },
                ]}
              />
            </View>
          </View>

          {/* Summary Mini Pills */}
          <View style={styles.miniPillsRow}>
            <View
              style={[
                styles.miniPill,
                { backgroundColor: isDark ? '#0F172A' : '#F8FAFC', borderColor: colors.border },
              ]}
            >
              <Ionicons name="checkmark-done" size={13} color="#10B981" style={{ marginRight: 4 }} />
              <Text style={[styles.miniPillText, { color: colors.textPrimary }]}>
                {completedTasks}/{totalTasks} Tasks
              </Text>
            </View>
            <View
              style={[
                styles.miniPill,
                { backgroundColor: isDark ? '#0F172A' : '#F8FAFC', borderColor: colors.border },
              ]}
            >
              <Ionicons name="time-outline" size={13} color={COLORS.primary} style={{ marginRight: 4 }} />
              <Text style={[styles.miniPillText, { color: colors.textPrimary }]}>
                {completedHours}h Studied
              </Text>
            </View>
          </View>
        </View>
      </View>

      {goalText ? (
        <View style={[styles.footerStrip, { borderTopColor: colors.border }]}>
          <Ionicons
            name="sparkles-outline"
            size={13}
            color={isDark ? '#A5B4FC' : COLORS.primary}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.goalText, { color: colors.textSecondary }]} numberOfLines={1}>
            {goalText}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: SIZES.radiusLg,
    padding: 16,
    borderWidth: 1,
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    marginRight: 8,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  streakText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  detailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  detailsText: {
    fontSize: 12,
    fontWeight: '700',
    marginRight: 2,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ringCol: {
    marginRight: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsCol: {
    flex: 1,
    justifyContent: 'center',
  },
  metricBlock: {
    marginBottom: 10,
  },
  metricTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  miniPillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  goalText: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
});

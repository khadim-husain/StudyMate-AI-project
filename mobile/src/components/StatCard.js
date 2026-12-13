import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { useTheme } from '../context/AppContext';

export const StatCard = ({
  icon,
  label,
  title,
  value,
  subtitle,
  color = COLORS.primary,
  tintBg,
  onPress,
  compact = false,
  style,
}) => {
  const { colors, isDark } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const displayLabel = label || title || '';
  const iconBg = tintBg || (isDark ? `${color}26` : `${color}15`);
  const cardBg = isDark ? colors.surface : COLORS.surface;

  const handlePressIn = () => {
    if (!onPress) return;
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: Platform.OS !== 'web',
      speed: 40,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    if (!onPress) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: Platform.OS !== 'web',
      speed: 28,
      bounciness: 6,
    }).start();
  };

  if (compact) {
    return (
      <Animated.View style={[{ flex: 1, transform: [{ scale: scaleAnim }] }, style]}>
        <TouchableOpacity
          activeOpacity={onPress ? 0.85 : 1}
          disabled={!onPress}
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={[
            styles.compactContainer,
            {
              backgroundColor: cardBg,
              borderColor: colors.border,
            },
            !isDark && SHADOWS.subtle,
          ]}
        >
          {icon ? (
            <View style={[styles.compactIconBadge, { backgroundColor: iconBg }]}>
              <Ionicons name={icon} size={16} color={color} />
            </View>
          ) : null}
          <Text
            style={[styles.compactValue, { color: isDark ? colors.textPrimary : color }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {value}
          </Text>
          <Text style={[styles.compactLabel, { color: colors.textSecondary }]} numberOfLines={1}>
            {displayLabel}
          </Text>
        </TouchableOpacity>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.cardWrapper, { transform: [{ scale: scaleAnim }] }, style]}>
      <TouchableOpacity
        activeOpacity={onPress ? 0.88 : 1}
        disabled={!onPress}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.container,
          {
            backgroundColor: cardBg,
            borderColor: colors.border,
          },
          !isDark && SHADOWS.subtle,
        ]}
      >
        <View style={styles.topRow}>
          <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
            <Ionicons name={icon || 'stats-chart'} size={18} color={color} />
          </View>
          {onPress ? (
            <Ionicons
              name="chevron-forward"
              size={14}
              color={colors.textMuted}
            />
          ) : null}
        </View>

        <Text
          style={[styles.valueText, { color: colors.textPrimary }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>

        <Text style={[styles.labelText, { color: colors.textSecondary }]} numberOfLines={1}>
          {displayLabel}
        </Text>

        {subtitle ? (
          <Text style={[styles.subtitleText, { color: colors.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  cardWrapper: {
    flex: 1,
  },
  container: {
    borderRadius: SIZES.radiusLg,
    padding: 14,
    borderWidth: 1,
    minHeight: 118,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueText: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 2,
  },
  labelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  subtitleText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  compactContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: SIZES.radiusLg,
    borderWidth: 1,
    marginHorizontal: 4,
  },
  compactIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  compactValue: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 2,
  },
  compactLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});

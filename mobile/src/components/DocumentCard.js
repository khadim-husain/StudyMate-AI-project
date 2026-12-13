import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { Badge } from './Badge';
import { useTheme } from '../context/AppContext';
import { formatPageCount } from '../utils/formatters';

export const DocumentCard = ({
  document,
  onPress,
  onRetry,
  onMorePress,
  retrying = false,
  style,
}) => {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);

  const statusNormalized = (document?.status || 'Completed').toLowerCase();
  const isCompleted = statusNormalized === 'completed';
  const isProcessing = statusNormalized.includes('process') || retrying;
  const isFailed = statusNormalized === 'failed' && !retrying;

  const badgeVariant = isCompleted ? 'Completed' : isProcessing ? 'Processing' : 'Failed';
  const badgeLabel = retrying
    ? 'Retrying...'
    : isProcessing && document.progress
      ? `Processing (${document.progress})`
      : document.status || 'Completed';

  const iconBg = isFailed
    ? isDark
      ? '#450A0A'
      : '#FEE2E2'
    : isProcessing
      ? isDark
        ? '#172554'
        : '#DBEAFE'
      : isDark
        ? '#3F1D2B'
        : '#FEE2E2';

  const iconColor = isFailed ? COLORS.danger : isProcessing ? '#2563EB' : '#EF4444';

  const pageText = formatPageCount(document.pages || 1);
  const metaParts = [pageText, document.size || '0.1 MB'];
  if (document.uploadedAt) {
    metaParts.push(document.uploadedAt);
  }

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={[styles.card, !isDark && SHADOWS.subtle, style]}
    >
      <View style={[styles.iconWrapper, { backgroundColor: iconBg }]}>
        {isProcessing ? (
          <ActivityIndicator size="small" color="#2563EB" />
        ) : (
          <Ionicons name="document-text" size={22} color={iconColor} />
        )}
      </View>

      <View style={styles.contentCol}>
        <Text style={styles.title} numberOfLines={1}>
          {document.title}
        </Text>
        <Text style={styles.metaText} numberOfLines={1}>
          {metaParts.join(' • ')}
        </Text>
        {isFailed && document.processingError ? (
          <Text style={styles.errorHint} numberOfLines={1}>
            {document.processingError}
          </Text>
        ) : null}
      </View>

      <View style={styles.rightActionCol}>
        {isFailed && onRetry ? (
          <TouchableOpacity
            onPress={(e) => {
              e?.stopPropagation?.();
              onRetry(document);
            }}
            style={styles.retryPill}
            activeOpacity={0.75}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="refresh" size={12} color="#FFFFFF" style={{ marginRight: 3 }} />
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        ) : (
          <Badge label={badgeLabel} variant={badgeVariant} size="sm" />
        )}

        {onMorePress ? (
          <TouchableOpacity
            onPress={(e) => {
              e?.stopPropagation?.();
              onMorePress(document);
            }}
            style={styles.moreBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Document options"
          >
            <Ionicons name="ellipsis-vertical" size={17} color={colors.textMuted} />
          </TouchableOpacity>
        ) : (
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textMuted}
            style={styles.chevron}
          />
        )}
      </View>
    </TouchableOpacity>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusMd,
      padding: 14,
      marginBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    iconWrapper: {
      width: 44,
      height: 44,
      borderRadius: SIZES.radiusSm,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    contentCol: {
      flex: 1,
      marginRight: 8,
    },
    title: {
      fontSize: SIZES.fontMd,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 3,
    },
    metaText: {
      fontSize: SIZES.fontXs,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    errorHint: {
      fontSize: 11,
      color: COLORS.danger,
      marginTop: 2,
    },
    rightActionCol: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    retryPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.danger,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
    },
    retryText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    moreBtn: {
      padding: 4,
      marginLeft: 6,
    },
    chevron: {
      marginLeft: 6,
    },
  });

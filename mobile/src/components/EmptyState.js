import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES } from '../constants/theme';
import { useTheme } from '../context/AppContext';
import { PrimaryButton } from './PrimaryButton';

export const EmptyState = ({
  icon = 'file-tray-outline',
  title = 'No items found',
  subtitle = 'Get started by creating or uploading your first study material.',
  buttonTitle,
  actionLabel,
  actionTitle,
  onButtonPress,
  onAction,
  style,
}) => {
  const { colors, isDark } = useTheme();
  const resolvedButtonTitle = buttonTitle || actionLabel || actionTitle;
  const resolvedPress = onButtonPress || onAction;

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: isDark ? '#1E1B4B' : COLORS.surfaceMuted },
        ]}
      >
        <Ionicons
          name={icon}
          size={44}
          color={isDark ? '#A5B4FC' : COLORS.primary}
        />
      </View>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      {resolvedButtonTitle && resolvedPress && (
        <PrimaryButton
          title={resolvedButtonTitle}
          onPress={resolvedPress}
          style={styles.button}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    marginVertical: 24,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: 20,
  },
  button: {
    minWidth: 160,
  },
});

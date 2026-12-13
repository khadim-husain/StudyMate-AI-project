import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Platform } from 'react-native';
import { COLORS } from '../constants/theme';

/**
 * Pure React Native circular percentage progress ring compatible with Web, Android, and iOS.
 * Uses dual clipped semicircles rotating clockwise from 12 o'clock (0% -> 100%).
 */
export const CircularScoreRing = ({
  percentage = 0,
  size = 112,
  strokeWidth = 10,
  activeColor = COLORS.primary,
  trackColor = '#E2E8F0',
  label = 'Score',
  textColor = COLORS.textPrimary,
  labelColor = COLORS.textSecondary,
}) => {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: clamped,
      duration: 650,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [clamped, anim]);

  const half = size / 2;

  const rightRotate = anim.interpolate({
    inputRange: [0, 50, 100],
    outputRange: ['-135deg', '45deg', '45deg'],
    extrapolate: 'clamp',
  });

  const leftRotate = anim.interpolate({
    inputRange: [0, 50, 100],
    outputRange: ['-135deg', '-135deg', '45deg'],
    extrapolate: 'clamp',
  });

  const baseRingStyle = {
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: strokeWidth,
    position: 'absolute',
    top: 0,
  };

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* Background track circle */}
      <View
        style={[
          baseRingStyle,
          {
            left: 0,
            borderColor: trackColor,
          },
        ]}
      />

      {/* Right half (0% -> 50%) */}
      <View style={[styles.halfClip, { width: half, height: size, right: 0 }]}>
        <Animated.View
          style={[
            baseRingStyle,
            {
              right: 0,
              borderTopColor: activeColor,
              borderRightColor: activeColor,
              borderBottomColor: 'transparent',
              borderLeftColor: 'transparent',
              transform: [{ rotate: rightRotate }],
            },
          ]}
        />
      </View>

      {/* Left half (50% -> 100%) */}
      <View style={[styles.halfClip, { width: half, height: size, left: 0 }]}>
        <Animated.View
          style={[
            baseRingStyle,
            {
              left: 0,
              borderBottomColor: activeColor,
              borderLeftColor: activeColor,
              borderTopColor: 'transparent',
              borderRightColor: 'transparent',
              transform: [{ rotate: leftRotate }],
            },
          ]}
        />
      </View>

      {/* Center percentage label */}
      <View style={styles.centerContent}>
        <Text style={[styles.percentText, { color: textColor }]}>{Math.round(clamped)}%</Text>
        {label ? <Text style={[styles.labelText, { color: labelColor }]}>{label}</Text> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  halfClip: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentText: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  labelText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 1,
  },
});

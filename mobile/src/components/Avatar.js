import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { resolveAssetUrl } from '../services/api';

const getInitials = (name) => {
  if (!name || typeof name !== 'string') return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const Avatar = ({
  uri,
  name = '',
  size = 60,
  isDark = false,
  style,
}) => {
  const resolvedUri = resolveAssetUrl(uri);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [resolvedUri]);

  const radiusStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  if (resolvedUri && !hasError) {
    const imageSource =
      Platform.OS === 'web'
        ? { uri: resolvedUri }
        : {
            uri: resolvedUri,
            headers: {
              'bypass-tunnel-reminder': 'true',
              'Bypass-Tunnel-Reminder': 'true',
            },
          };

    return (
      <Image
        source={imageSource}
        style={[
          styles.image,
          radiusStyle,
          { backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE' },
          style,
        ]}
        resizeMode="cover"
        onError={() => setHasError(true)}
      />
    );
  }

  const initials = getInitials(name);
  const fontSize = Math.max(13, Math.round(size * 0.36));

  return (
    <View
      style={[
        styles.fallback,
        radiusStyle,
        { backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE' },
        style,
      ]}
    >
      {initials ? (
        <Text
          style={[
            styles.initials,
            {
              fontSize,
              color: isDark ? '#A5B4FC' : COLORS.primary,
            },
          ]}
        >
          {initials}
        </Text>
      ) : (
        <Ionicons
          name="person"
          size={Math.round(size * 0.48)}
          color={isDark ? '#A5B4FC' : COLORS.primary}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    overflow: 'hidden',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});

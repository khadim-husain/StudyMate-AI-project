import { Platform } from 'react-native';

// Safe placeholder so expo-auth-session invariant checks do not crash at render time
// when EXPO_PUBLIC_GOOGLE_CLIENT_ID_* environment variables are empty during development.
export const PLACEHOLDER_CLIENT_ID = '1014169992683-placeholder.apps.googleusercontent.com';

const webId = (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB || '').trim();
const androidId = (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID || '').trim();
const iosId = (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS || '').trim();

export const GOOGLE_AUTH_CONFIG = {
  clientId: webId || PLACEHOLDER_CLIENT_ID,
  webClientId: webId || PLACEHOLDER_CLIENT_ID,
  androidClientId: androidId || PLACEHOLDER_CLIENT_ID,
  iosClientId: iosId || PLACEHOLDER_CLIENT_ID,
  scopes: ['openid', 'profile', 'email'],
  selectAccount: true,
};

const isConfiguredClientId = (id) =>
  Boolean(
    id &&
      !id.includes('placeholder') &&
      !id.startsWith('your_') &&
      id.includes('.apps.googleusercontent.com')
  );

export const getPlatformGoogleClientId = () =>
  Platform.select({
    web: webId,
    android: androidId,
    ios: iosId,
    default: webId,
  }) || '';

export const hasRealGoogleClientId = () => {
  if (Platform.OS === 'web') {
    return isConfiguredClientId(webId);
  }
  if (Platform.OS === 'android') {
    return isConfiguredClientId(androidId);
  }
  if (Platform.OS === 'ios') {
    return isConfiguredClientId(iosId);
  }
  return isConfiguredClientId(getPlatformGoogleClientId());
};

export const extractGoogleIdToken = (authResponse) =>
  authResponse?.params?.id_token ||
  authResponse?.authentication?.idToken ||
  null;

export const isGooglePkceExchangePending = (authResponse) =>
  Boolean(
    authResponse?.type === 'success' &&
      authResponse?.params?.code &&
      !authResponse?.authentication &&
      !extractGoogleIdToken(authResponse)
  );

export const getMissingGoogleConfigMessage = () => {
  if (Platform.OS === 'web') {
    return 'Google Sign-In requires a configured Web OAuth Client ID (EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB) in mobile/.env and GOOGLE_CLIENT_ID_WEB on the backend.';
  }
  if (Platform.OS === 'android') {
    return 'Google Sign-In requires an Android OAuth Client ID (EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID for package com.studymate.ai) in mobile/.env and matching GOOGLE_CLIENT_ID_* values on the backend.';
  }
  return 'Google Sign-In requires valid Google OAuth Client IDs in your environment configuration.';
};

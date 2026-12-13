import { useEffect, useRef, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import {
  GOOGLE_AUTH_CONFIG,
  hasRealGoogleClientId,
  extractGoogleIdToken,
  isGooglePkceExchangePending,
  getMissingGoogleConfigMessage,
} from '../constants/googleConfig';

WebBrowser.maybeCompleteAuthSession();

/**
 * Shared Google OAuth hook supporting Web (id_token) and Native (PKCE code exchange -> id_token).
 */
export const useGoogleAuth = ({
  loginWithGoogle,
  isBusy = false,
  onSuccess,
  onError,
  errorLabel = 'Google Sign-In',
}) => {
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const handledTokenRef = useRef(null);
  const [googleRequest, googleResponse, promptGoogleAsync] =
    Google.useIdTokenAuthRequest(GOOGLE_AUTH_CONFIG);

  useEffect(() => {
    if (!googleResponse) return;

    if (googleResponse.type === 'success') {
      if (isGooglePkceExchangePending(googleResponse)) {
        return;
      }
      const idToken = extractGoogleIdToken(googleResponse);
      if (!idToken) {
        onError?.(`${errorLabel} did not return an ID token. Verify OAuth client configuration.`);
        setIsGoogleLoading(false);
        return;
      }
      if (handledTokenRef.current === idToken) {
        return;
      }
      handledTokenRef.current = idToken;

      setIsGoogleLoading(true);
      loginWithGoogle({ id_token: idToken })
        .then((res) => {
          if (res?.success) {
            onSuccess?.();
          } else {
            handledTokenRef.current = null;
            onError?.(res?.error || `${errorLabel} failed on server.`);
          }
        })
        .catch((err) => {
          handledTokenRef.current = null;
          onError?.(err?.message || 'Google authentication failed.');
        })
        .finally(() => setIsGoogleLoading(false));
    } else if (googleResponse.type === 'error') {
      onError?.(googleResponse.error?.message || `${errorLabel} encountered an error.`);
      setIsGoogleLoading(false);
    } else if (googleResponse.type === 'dismiss' || googleResponse.type === 'cancel') {
      setIsGoogleLoading(false);
    }
  }, [googleResponse, errorLabel, loginWithGoogle, onError, onSuccess]);

  const startGoogleAuth = async () => {
    if (isGoogleLoading || isBusy) return;
    onError?.('');

    if (!hasRealGoogleClientId()) {
      onError?.(getMissingGoogleConfigMessage());
      return;
    }

    if (!googleRequest || !promptGoogleAsync) {
      onError?.('Google Sign-In is still initializing. Please wait a moment and try again.');
      return;
    }

    handledTokenRef.current = null;
    setIsGoogleLoading(true);
    try {
      const result = await promptGoogleAsync();
      if (result?.type === 'dismiss' || result?.type === 'cancel') {
        setIsGoogleLoading(false);
        return;
      }
      if (result?.type === 'error') {
        onError?.(
          result.error?.message || `${errorLabel} failed. Check your network and OAuth settings.`
        );
        setIsGoogleLoading(false);
        return;
      }
      if (result?.type === 'success') {
        if (!extractGoogleIdToken(result) && !result?.params?.code) {
          onError?.('Google authorization succeeded without an ID token or authorization code.');
          setIsGoogleLoading(false);
        }
      } else {
        setIsGoogleLoading(false);
      }
    } catch (err) {
      console.warn('Google auth error:', err);
      onError?.(err?.message || 'Google authentication error.');
      setIsGoogleLoading(false);
    }
  };

  return {
    isGoogleLoading,
    startGoogleAuth,
  };
};

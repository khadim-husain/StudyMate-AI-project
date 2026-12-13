import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatDocumentTitle, formatFileSize } from '../utils/formatters';

export const USE_MOCK_DATA = false;

const isDevRuntime = typeof __DEV__ !== 'undefined' && __DEV__;

const normalizeApiBaseUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
    return '';
  }
  return cleaned.endsWith('/api/v1') ? cleaned : `${cleaned}/api/v1`;
};

const DEFAULT_PRODUCTION_RENDER = 'https://studymate-backend-3iu6.onrender.com/api/v1';

export const CANDIDATE_URLS = {
  PRODUCTION_RENDER: DEFAULT_PRODUCTION_RENDER,
};

const getConfiguredEnvApiUrl = () => normalizeApiBaseUrl(process.env.EXPO_PUBLIC_API_URL || '');

// Cached active backend URL
let activeBackendUrl = null;

// AsyncStorage key for verified server URL
const SERVER_URL_KEY = '@studymate_active_server';

const isProductionUrlAllowed = (url) => {
  if (!url) return false;
  const envUrl = getConfiguredEnvApiUrl();
  const normalized = normalizeApiBaseUrl(url);
  return (
    normalized === DEFAULT_PRODUCTION_RENDER ||
    (Boolean(envUrl) && normalized === envUrl)
  );
};

// Restore verified URL only if still valid for current environment
AsyncStorage.getItem(SERVER_URL_KEY)
  .then((stored) => {
    if (!stored || !stored.startsWith('http')) return;
    if (!isDevRuntime && !isProductionUrlAllowed(stored)) {
      AsyncStorage.removeItem(SERVER_URL_KEY).catch(() => {});
      return;
    }
    if (stored.includes('studymate-ai-backend-cwa4.onrender.com') || stored.includes('trycloudflare.com') || stored.includes('loca.lt')) {
      AsyncStorage.removeItem(SERVER_URL_KEY).catch(() => {});
      return;
    }
    activeBackendUrl = normalizeApiBaseUrl(stored);
  })
  .catch(() => {});

const buildTunnelHeaders = (url) =>
  url && url.includes('loca.lt')
    ? {
        'bypass-tunnel-reminder': 'true',
        'Bypass-Tunnel-Reminder': 'true',
      }
    : {};

/**
 * Returns the list of backend base URL candidates in priority order.
 * Production builds connect strictly to the configured HTTPS Render backend.
 */
export const getServerCandidates = () => {
  const candidates = [];

  // 1. Environment variable override (EXPO_PUBLIC_API_URL)
  const envApiUrl = getConfiguredEnvApiUrl();
  if (envApiUrl && !candidates.includes(envApiUrl)) {
    candidates.push(envApiUrl);
  }

  // 2. Deployed production Render backend
  if (!candidates.includes(CANDIDATE_URLS.PRODUCTION_RENDER)) {
    candidates.push(CANDIDATE_URLS.PRODUCTION_RENDER);
  }

  // Production APK / release bundles use only verified HTTPS production endpoints
  if (!isDevRuntime) {
    return candidates;
  }

  // 3. Previously verified dev server URL (dev mode only)
  if (activeBackendUrl && !candidates.includes(activeBackendUrl)) {
    candidates.push(activeBackendUrl);
  }

  // 4. Dev dynamic host from Metro if running locally
  const hostUri =
    Constants?.expoConfig?.hostUri ||
    Constants?.manifest2?.extra?.expoClient?.hostUri ||
    Constants?.manifest?.debuggerHost ||
    '';
  const host = hostUri.split(':')[0];
  if (
    host &&
    host !== 'localhost' &&
    host !== '127.0.0.1' &&
    !host.includes('ngrok') &&
    !host.includes('exp.direct') &&
    !host.includes('expo.app')
  ) {
    const dynamicHostUrl = `http://${host}:8000/api/v1`;
    if (!candidates.includes(dynamicHostUrl)) {
      candidates.push(dynamicHostUrl);
    }
  }

  // 5. Dev localhost web fallback (only when developing locally)
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    const localWebUrl = `http://${window.location.hostname}:8000/api/v1`;
    if (!candidates.includes(localWebUrl)) {
      candidates.push(localWebUrl);
    }
  }

  return candidates;
};

export const getBackendBaseUrl = () => {
  if (activeBackendUrl && (isDevRuntime || isProductionUrlAllowed(activeBackendUrl))) {
    return activeBackendUrl;
  }
  const candidates = getServerCandidates();
  return candidates[0] || CANDIDATE_URLS.PRODUCTION_RENDER;
};

export const setCustomServerUrl = async (url) => {
  const finalUrl = normalizeApiBaseUrl(url);
  if (!finalUrl) return null;
  if (!isDevRuntime && !isProductionUrlAllowed(finalUrl)) {
    return null;
  }
  activeBackendUrl = finalUrl;
  try {
    await AsyncStorage.setItem(SERVER_URL_KEY, finalUrl);
  } catch (_) {}
  return finalUrl;
};

export const getActiveServerUrl = () => {
  return getBackendBaseUrl();
};

export const getBackendRootUrl = () => {
  return getBackendBaseUrl().replace(/\/api\/v1\/?$/, '');
};

export const resolveAssetUrl = (assetPath) => {
  if (!assetPath || typeof assetPath !== 'string') return null;
  const trimmed = assetPath.trim();
  if (!trimmed) return null;
  if (/^(https?:|data:|blob:|file:|content:)/i.test(trimmed)) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${getBackendRootUrl()}${normalizedPath}`;
};

export const testServerConnection = async (baseUrl) => {
  const rootUrl = (baseUrl || getBackendRootUrl()).replace(/\/api\/v1\/?$/, '');
  const healthEndpoint = `${rootUrl}/api/v1/health`;
  const timeoutMs = rootUrl.startsWith('https://') ? 20000 : 5000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(healthEndpoint, {
      method: 'GET',
      headers: {
        ...buildTunnelHeaders(rootUrl),
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: true, data };
    }
    return { ok: false, status: res.status };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, error: err.message };
  }
};

/**
 * Probes candidate servers and automatically locks on to the best responding candidate.
 */
export const probeBestServer = async () => {
  const candidates = getServerCandidates();
  for (const candidate of candidates) {
    const test = await testServerConnection(candidate);
    if (test.ok) {
      await setCustomServerUrl(candidate);
      return { ok: true, url: candidate, data: test.data };
    }
  }
  return { ok: false, error: 'Unable to reach StudyMate AI server.' };
};

export const API_BASE_URL = getBackendBaseUrl();

const TOKEN_KEY = '@studymate_auth_token';
const REFRESH_TOKEN_KEY = '@studymate_refresh_token';

export const storage = {
  async saveToken(token) {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } catch (e) {
      console.warn('Error saving auth token:', e);
    }
  },
  async getToken() {
    try {
      return await AsyncStorage.getItem(TOKEN_KEY);
    } catch (e) {
      console.warn('Error reading auth token:', e);
      return null;
    }
  },
  async removeToken() {
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
    } catch (e) {
      console.warn('Error removing auth token:', e);
    }
  },
  async saveRefreshToken(token) {
    try {
      if (token) await AsyncStorage.setItem(REFRESH_TOKEN_KEY, token);
    } catch (e) {
      console.warn('Error saving refresh token:', e);
    }
  },
  async getRefreshToken() {
    try {
      return await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    } catch (e) {
      console.warn('Error reading refresh token:', e);
      return null;
    }
  },
  async removeRefreshToken() {
    try {
      await AsyncStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch (e) {
      console.warn('Error removing refresh token:', e);
    }
  },
  async clearAuthTokens() {
    await Promise.allSettled([
      AsyncStorage.removeItem(TOKEN_KEY),
      AsyncStorage.removeItem(REFRESH_TOKEN_KEY),
    ]);
  },
};

let inFlightRefreshPromise = null;

const isAuthPublicEndpoint = (endpoint = '') =>
  /^\/auth\/(login|register|google|refresh|forgot-password|reset-password|verify-reset-token)/i.test(
    endpoint
  );

export const refreshAccessToken = async () => {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    const refreshToken = await storage.getRefreshToken();
    if (!refreshToken) return null;

    const candidates = getServerCandidates();
    for (const candidateBase of candidates) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), candidateBase.startsWith('https://') ? 35000 : 12000);
        const res = await fetch(`${candidateBase}/auth/refresh`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...buildTunnelHeaders(candidateBase),
          },
          body: JSON.stringify({ refresh_token: refreshToken }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status >= 502 && res.status <= 504) {
          continue;
        }
        if (res.status === 401 || res.status === 403) {
          await storage.clearAuthTokens();
          return null;
        }
        if (!res.ok) {
          return null;
        }
        const data = await res.json().catch(() => null);
        if (data?.access_token) {
          await storage.saveToken(data.access_token);
          if (data.refresh_token) {
            await storage.saveRefreshToken(data.refresh_token);
          }
          return data.access_token;
        }
        return null;
      } catch (_) {
        // Try next candidate
      }
    }
    return null;
  })();

  try {
    return await inFlightRefreshPromise;
  } finally {
    inFlightRefreshPromise = null;
  }
};

const isPrivateLanUrl = (url) =>
  /^http:\/\/(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/i.test(url || '');

const isEnvPrimaryUrl = (url) => {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!envUrl || !envUrl.startsWith('http') || !url) return false;
  const normalizedEnv = envUrl.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  return url.startsWith(normalizedEnv);
};

const getCandidateTimeout = (candidateBase, endpoint = '', customTimeout = 0, isUpload = false) => {
  if (customTimeout > 0) return customTimeout;
  const isConfirmed = activeBackendUrl === candidateBase;
  const isHttps = candidateBase.startsWith('https://');
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(candidateBase);
  const isAiOrDocEndpoint =
    isUpload ||
    /\/(chat|summaries|quizzes|flashcards|documents)/i.test(endpoint);

  if (isConfirmed || isHttps || isEnvPrimaryUrl(candidateBase) || isLocal) {
    return isAiOrDocEndpoint ? 90000 : 45000;
  }
  if (isPrivateLanUrl(candidateBase)) {
    return 5000;
  }
  return isAiOrDocEndpoint ? 30000 : 12000;
};

/**
 * Generic API client connected to FastAPI backend.
 * Automatically tries fallback candidates if a candidate is unreachable.
 */
async function request(endpoint, options = {}) {
  const { timeout: customTimeout, signal: externalSignal, retryOnAuth = true, ...fetchOptions } = options;
  if (externalSignal?.aborted) {
    const abortErr = new Error('Request aborted');
    abortErr.name = 'AbortError';
    abortErr.isCallerAborted = true;
    throw abortErr;
  }

  const token = await storage.getToken();

  const candidates = getServerCandidates();
  let lastError = null;

  for (let i = 0; i < candidates.length; i++) {
    const candidateBase = candidates[i];
    const timeoutDuration = getCandidateTimeout(candidateBase, endpoint, customTimeout);
    const headers = {
      'Content-Type': 'application/json',
      ...buildTunnelHeaders(candidateBase),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...fetchOptions.headers,
    };

    const controller = new AbortController();
    let abortedByCaller = false;
    const onExternalAbort = () => {
      abortedByCaller = true;
      controller.abort();
    };
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timeoutId = setTimeout(() => controller.abort(), timeoutDuration);

    try {
      const response = await fetch(`${candidateBase}${endpoint}`, {
        ...fetchOptions,
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }

      // Handle proxy/gateway offline codes (502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout)
      if (response.status >= 502 && response.status <= 504) {
        console.warn(`[API] Candidate ${candidateBase} returned gateway/tunnel error (HTTP ${response.status}). Trying next candidate...`);
        const gwErr = new Error(`Gateway offline (HTTP ${response.status}) at ${candidateBase}`);
        gwErr.isNetworkError = true;
        lastError = gwErr;
        continue;
      }

      // If we got a successful response (or even a valid 4xx app-level response), this host works!
      if (activeBackendUrl !== candidateBase) {
        activeBackendUrl = candidateBase;
        AsyncStorage.setItem(SERVER_URL_KEY, candidateBase).catch(() => { });
        console.log(`[API] Connected successfully to ${candidateBase}`);
      }

      const data = await response.json().catch(() => ({}));

      if (response.status === 401 && retryOnAuth && !isAuthPublicEndpoint(endpoint)) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          return await request(endpoint, { ...options, retryOnAuth: false });
        }
      }

      if (!response.ok) {
        let errorMsg = '';
        if (Array.isArray(data.detail)) {
          errorMsg = data.detail.map((e) => e.msg || e).join(', ');
        } else if (typeof data.detail === 'string') {
          errorMsg = data.detail;
        } else if (data.message) {
          errorMsg = data.message;
        }

        // Map status codes to specific, meaningful errors
        if (!errorMsg) {
          switch (response.status) {
            case 400:
              errorMsg = 'Invalid request. Please verify your submitted information.';
              break;
            case 401:
              errorMsg = 'Invalid email or password. Please verify your credentials.';
              break;
            case 403:
              errorMsg = 'Access forbidden. You do not have permission for this action.';
              break;
            case 404:
              errorMsg = 'Requested API endpoint not found on server (HTTP 404).';
              break;
            case 409:
              errorMsg = 'An account with this email address already exists. Please sign in instead.';
              break;
            case 422:
              errorMsg = 'Validation error: Please ensure email is formatted properly and password is at least 6 characters.';
              break;
            case 500:
              errorMsg = 'Internal server error. Please try again in a few moments.';
              break;
            default:
              errorMsg = `Server error (HTTP ${response.status}). Please try again.`;
          }
        }
        const appError = new Error(errorMsg);
        appError.status = response.status;
        throw appError;
      }
      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      if (abortedByCaller || externalSignal?.aborted) {
        const abortErr = new Error('Request aborted');
        abortErr.name = 'AbortError';
        abortErr.isCallerAborted = true;
        throw abortErr;
      }
      lastError = error;

      // Check if error is a network routing/timeout error that warrants trying next candidate
      const isNetworkUnreachable =
        error.isNetworkError ||
        error.name === 'AbortError' ||
        error.message?.includes('canceled') ||
        error.message?.includes('cancelled') ||
        error.message?.includes('timed out') ||
        error.message?.includes('Network request failed') ||
        error.message?.includes('NoRouteToHostException') ||
        error.message?.includes('Host unreachable') ||
        error.message?.includes('Failed to fetch') ||
        error.message?.includes('fetch failed') ||
        error.message?.includes('Cleartext HTTP traffic');

      if (isNetworkUnreachable) {
        console.warn(`[API] Candidate ${candidateBase} unreachable (${error.message}). Trying next candidate...`);
        continue; // Try next candidate in the list
      } else {
        // App-level error (e.g. 401 Unauthorized, 400 Bad Request) - do not retry other servers
        throw error;
      }
    }
  }

  // All candidates failed
  const target = activeBackendUrl || candidates[0] || 'unknown';
  console.warn(`[API] ${endpoint} error: all candidate backends unreachable.`);
  const connectErr = new Error(
    `Cannot connect to StudyMate AI server.\n\nPlease verify your backend is running at ${target} or tap the server status badge below to connect.`
  );
  connectErr.isNetworkError = true;
  throw connectErr;
}

/**
 * Universal file upload handler supporting Web, Android, iOS, and Expo runtime.
 * Automatically tries candidate servers with failover.
 * Bypasses Expo fetch FormData serializer using XMLHttpRequest on Native to prevent
 * "Unsupported FormDataPart implementation" errors.
 */
async function uploadFile(endpoint, file, fieldName = 'file', options = {}) {
  const { onProgress, signal: externalSignal, retryOnAuth = true } = options;
  if (externalSignal?.aborted) {
    const abortErr = new Error('Upload cancelled');
    abortErr.name = 'AbortError';
    abortErr.isCallerAborted = true;
    throw abortErr;
  }

  let token = await storage.getToken();
  const candidates = getServerCandidates();
  let lastError = null;

  const fileName = file.name || file.fileName || (fieldName === 'avatar' ? 'profile_avatar.jpg' : 'document.pdf');
  const mimeType = file.type || file.mimeType || (fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

  for (let i = 0; i < candidates.length; i++) {
    const candidateBase = candidates[i];
    const uploadUrl = `${candidateBase}${endpoint}`;

    try {
      const data = await new Promise(async (resolve, reject) => {
        try {
          if (Platform.OS === 'web') {
            const formData = new FormData();
            if (file.file) {
              formData.append(fieldName, file.file, fileName);
            } else if (file.uri) {
              const res = await fetch(file.uri);
              const blob = await res.blob();
              formData.append(fieldName, blob, fileName);
            } else {
              throw new Error('No valid file or URI provided for web upload.');
            }

            onProgress?.(20);
            const controller = new AbortController();
            const onAbort = () => controller.abort();
            if (externalSignal) {
              externalSignal.addEventListener('abort', onAbort, { once: true });
            }
            const timeoutDuration = getCandidateTimeout(candidateBase, endpoint, 0, true);
            const timeoutId = setTimeout(() => controller.abort(), timeoutDuration);

            const response = await fetch(uploadUrl, {
              method: 'POST',
              headers: {
                ...buildTunnelHeaders(candidateBase),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: formData,
              signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (externalSignal) {
              externalSignal.removeEventListener('abort', onAbort);
            }
            onProgress?.(90);

            const resJson = await response.json().catch(() => ({}));
            if (!response.ok) {
              let errorMsg = 'Upload failed';
              if (Array.isArray(resJson.detail)) {
                errorMsg = resJson.detail.map((e) => e.msg || e).join(', ');
              } else if (resJson.detail) {
                errorMsg = typeof resJson.detail === 'string' ? resJson.detail : JSON.stringify(resJson.detail);
              }
              const err = new Error(errorMsg);
              err.status = response.status;
              reject(err);
              return;
            }
            onProgress?.(100);
            resolve(resJson);
          } else {
            // On Native (Android / iOS):
            // Use XMLHttpRequest directly. React Native's native RCTNetworking
            // seamlessly reads { uri, name, type } via Android/iOS native file streams,
            // bypassing Expo WinterCG fetch's "Unsupported FormDataPart implementation" error.
            const formData = new FormData();
            formData.append(fieldName, {
              uri: file.uri,
              name: fileName,
              type: mimeType,
            });

            const xhr = new XMLHttpRequest();
            xhr.open('POST', uploadUrl);
            xhr.timeout = getCandidateTimeout(candidateBase, endpoint, 0, true);

            if (candidateBase.includes('loca.lt')) {
              xhr.setRequestHeader('bypass-tunnel-reminder', 'true');
              xhr.setRequestHeader('Bypass-Tunnel-Reminder', 'true');
            }
            xhr.setRequestHeader('Accept', 'application/json');
            if (token) {
              xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            }

            if (xhr.upload && onProgress) {
              xhr.upload.onprogress = (evt) => {
                if (evt.lengthComputable && evt.total > 0) {
                  const pct = Math.min(95, Math.max(5, Math.round((evt.loaded / evt.total) * 95)));
                  onProgress(pct);
                }
              };
            }

            const onAbort = () => xhr.abort();
            if (externalSignal) {
              externalSignal.addEventListener('abort', onAbort, { once: true });
            }

            xhr.onload = () => {
              if (externalSignal) {
                externalSignal.removeEventListener('abort', onAbort);
              }
              let resJson = {};
              try {
                resJson = JSON.parse(xhr.responseText);
              } catch (_) {
                resJson = { detail: xhr.responseText };
              }

              if (xhr.status >= 200 && xhr.status < 300) {
                onProgress?.(100);
                resolve(resJson);
              } else {
                let errorMsg = 'Upload failed';
                if (Array.isArray(resJson.detail)) {
                  errorMsg = resJson.detail.map((e) => e.msg || e).join(', ');
                } else if (resJson.detail) {
                  errorMsg = typeof resJson.detail === 'string' ? resJson.detail : JSON.stringify(resJson.detail);
                } else if (xhr.status === 413) {
                  errorMsg = 'File exceeds maximum upload size (20MB).';
                } else {
                  errorMsg = `Server error (${xhr.status})`;
                }
                const err = new Error(errorMsg);
                err.status = xhr.status;
                reject(err);
              }
            };

            xhr.onerror = () => {
              if (externalSignal) {
                externalSignal.removeEventListener('abort', onAbort);
              }
              const err = new Error(`Network request failed during upload to ${candidateBase}`);
              err.isNetworkError = true;
              reject(err);
            };

            xhr.ontimeout = () => {
              if (externalSignal) {
                externalSignal.removeEventListener('abort', onAbort);
              }
              const err = new Error(`Upload timed out connecting to ${candidateBase}`);
              err.isNetworkError = true;
              reject(err);
            };

            xhr.onabort = () => {
              const err = new Error('Upload cancelled');
              err.name = 'AbortError';
              err.isCallerAborted = true;
              reject(err);
            };

            xhr.send(formData);
          }
        } catch (inner) {
          reject(inner);
        }
      });

      // Mark this candidate as working if it succeeded
      if (activeBackendUrl !== candidateBase) {
        activeBackendUrl = candidateBase;
        AsyncStorage.setItem(SERVER_URL_KEY, candidateBase).catch(() => {});
        console.log(`[API] Upload succeeded to ${candidateBase}`);
      }

      return data;
    } catch (err) {
      if (err?.status === 401 && retryOnAuth) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          return await uploadFile(endpoint, file, fieldName, {
            ...options,
            retryOnAuth: false,
          });
        }
      }
      if (err?.isCallerAborted || externalSignal?.aborted) {
        throw err;
      }
      lastError = err;
      const isNetworkUnreachable =
        err.isNetworkError ||
        err.name === 'AbortError' ||
        err.message?.includes('Network request failed') ||
        err.message?.includes('timed out') ||
        err.message?.includes('NoRouteToHostException') ||
        err.message?.includes('Host unreachable') ||
        err.message?.includes('Failed to fetch') ||
        err.message?.includes('fetch failed');

      if (isNetworkUnreachable) {
        console.warn(`[API] Upload candidate ${candidateBase} unreachable (${err.message}). Trying next candidate...`);
        continue;
      } else {
        // App-level error (e.g., 400 Bad Request, 413 File Too Large) - do not retry next server
        throw err;
      }
    }
  }

  const target = activeBackendUrl || candidates[0] || 'unknown';
  console.warn(`[API] ${endpoint} upload error: all candidate backends unreachable.`);
  throw lastError || new Error(`Cannot connect to backend server for upload. Please verify backend is running at ${target}.`);
}

export const api = {
  // Authentication
  auth: {
    async login(email, password) {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (data.access_token) {
        await storage.saveToken(data.access_token);
      }
      if (data.refresh_token) {
        await storage.saveRefreshToken(data.refresh_token);
      }
      const user = await api.auth.getProfile();
      return { user, token: data.access_token };
    },

    async register(name, email, password) {
      await request('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ full_name: name.trim(), email: email.trim(), password }),
      });
      return api.auth.login(email, password);
    },

    async googleLogin(googleData) {
      const payload = typeof googleData === 'string'
        ? { id_token: googleData }
        : googleData;

      const res = await request('/auth/google', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res?.access_token) {
        await storage.saveToken(res.access_token);
        if (res.refresh_token) {
          await storage.saveRefreshToken(res.refresh_token);
        }
        const profile = await api.auth.getProfile();
        return { user: profile, token: res.access_token };
      }
      throw new Error('Google Sign-In failed to generate session token.');
    },

    async forgotPassword(email) {
      return await request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
    },

    async verifyResetToken(email, token) {
      const encodedEmail = encodeURIComponent(email.trim().toLowerCase());
      const encodedToken = encodeURIComponent(token.trim());
      return await request(`/auth/verify-reset-token?email=${encodedEmail}&token=${encodedToken}`, {
        method: 'GET',
      });
    },

    async resetPassword(email, token, newPassword) {
      return await request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          token: token.trim(),
          new_password: newPassword,
        }),
      });
    },

    async logout() {
      try {
        await request('/auth/logout', { method: 'POST' });
      } catch (_) { }
      await storage.clearAuthTokens();
      return true;
    },

    async getProfile() {
      const user = await request('/users/me');
      return {
        ...user,
        name: user.full_name || user.name || 'Student',
        role: 'Student Account',
      };
    },
  },

  // Users
  users: {
    async getProfile() {
      return await request('/users/me');
    },

    async updateProfile(updates) {
      const payload = {};
      if (updates.name !== undefined || updates.full_name !== undefined) {
        payload.full_name = updates.full_name !== undefined ? updates.full_name : updates.name;
      }
      if (updates.email !== undefined) payload.email = updates.email;
      if (updates.avatar_url !== undefined) payload.avatar_url = updates.avatar_url;
      if (updates.bio !== undefined) payload.bio = updates.bio;
      if (updates.institution !== undefined) payload.institution = updates.institution;
      if (updates.study_field !== undefined) payload.study_field = updates.study_field;
      if (updates.academic_level !== undefined) payload.academic_level = updates.academic_level;

      const res = await request('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return {
        ...res,
        name: res.full_name || updates.full_name || updates.name,
      };
    },

    async uploadAvatar(file, options = {}) {
      return await uploadFile('/users/me/profile-picture', file, 'file', options);
    },

    async removeAvatar() {
      return await request('/users/avatar', {
        method: 'DELETE',
      });
    },

    async changePassword(currentPassword, newPassword) {
      const body = { new_password: newPassword };
      if (currentPassword) {
        body.current_password = currentPassword;
      }
      return await request('/users/change-password', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    async getPreferences() {
      try {
        return await request('/users/preferences');
      } catch (err) {
        return {
          notifications_enabled: true,
          study_reminders: true,
          task_deadline_reminders: true,
          quiz_reminders: true,
          daily_study_goals: true,
          doc_processing_notifications: true,
          theme: 'system',
          language: 'en',
          daily_goal_hours: 2,
          study_reminder_time: '18:00',
        };
      }
    },

    async updatePreferences(prefs) {
      return await request('/users/preferences', {
        method: 'PUT',
        body: JSON.stringify(prefs),
      });
    },
  },

  // Documents
  documents: {
    _mapRecord(d) {
      const rawStatus = (d.processing_status || '').toLowerCase();
      const status =
        rawStatus === 'completed'
          ? 'Completed'
          : rawStatus === 'failed'
            ? 'Failed'
            : 'Processing';
      return {
        id: d.id,
        title: formatDocumentTitle(d.filename),
        filename: d.filename,
        subject: 'General Study',
        pages: d.page_count || 1,
        size: formatFileSize(d.file_size),
        fileSizeBytes: d.file_size || 0,
        uploadedAt: d.created_at ? new Date(d.created_at).toLocaleDateString() : 'Just now',
        createdAtRaw: d.created_at || null,
        status,
        processingError: d.processing_error || null,
        extractedChunksCount: d.extracted_chunks_count || 0,
        summary:
          status === 'Completed'
            ? 'Ready for AI summaries, flashcards, quizzes, and Q&A.'
            : status === 'Failed'
              ? d.processing_error || 'Processing failed. Retry to extract PDF text.'
              : 'Extracting text and indexing document chunks...',
        keyConcepts: [],
        revisionNotes: [],
        chunks: [],
      };
    },

    async getAll(params = {}) {
      const queryParts = [];
      if (params.search?.trim()) queryParts.push(`search=${encodeURIComponent(params.search.trim())}`);
      if (params.status && params.status !== 'All') {
        queryParts.push(`status=${encodeURIComponent(params.status.toLowerCase())}`);
      }
      if (params.sort) queryParts.push(`sort=${encodeURIComponent(params.sort)}`);
      const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

      const docs = await request(`/documents${qs}`);
      return (docs || []).map((d) => api.documents._mapRecord(d));
    },

    async getById(id) {
      const d = await request(`/documents/${id}`);
      return api.documents._mapRecord(d);
    },

    async rename(id, filename) {
      const d = await request(`/documents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ filename }),
      });
      return api.documents._mapRecord(d);
    },

    async retry(id) {
      const d = await request(`/documents/${id}/retry`, {
        method: 'POST',
      });
      return api.documents._mapRecord(d);
    },

    async fetchFileBlob(id) {
      let token = await storage.getToken();
      const candidates = getServerCandidates();
      for (const candidateBase of candidates) {
        try {
          const url = `${candidateBase}/documents/${id}/file`;
          let res = await fetch(url, {
            method: 'GET',
            headers: {
              ...buildTunnelHeaders(candidateBase),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          });
          if (res.status === 401) {
            const refreshed = await refreshAccessToken();
            if (refreshed) {
              token = refreshed;
              res = await fetch(url, {
                method: 'GET',
                headers: {
                  ...buildTunnelHeaders(candidateBase),
                  Authorization: `Bearer ${token}`,
                },
              });
            }
          }
          if (res.status >= 502 && res.status <= 504) continue;
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || `Unable to open PDF (${res.status}).`);
          }
          const blob = await res.blob();
          return { blob, url, token };
        } catch (err) {
          if (err.message && !err.message.includes('fetch')) {
            throw err;
          }
        }
      }
      throw new Error('Could not load PDF file from backend.');
    },

    async getFileRequestInfo(id) {
      const token = await storage.getToken();
      const base = getBackendBaseUrl();
      return {
        url: `${base}/documents/${id}/file`,
        headers: {
          ...buildTunnelHeaders(base),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      };
    },

    async delete(id) {
      return await request(`/documents/${id}`, { method: 'DELETE' });
    },

    async getChunks(id) {
      try {
        const chunks = await request(`/documents/${id}/chunks`);
        return (chunks || []).map((c) => ({
          id: c.id,
          page: c.page_number || 1,
          heading: `Section ${c.chunk_index + 1}`,
          text: c.content,
        }));
      } catch (err) {
        return [];
      }
    },

    async upload(file, options = {}) {
      const d = await uploadFile('/documents/upload', file, 'file', options);
      return api.documents._mapRecord(d);
    },
  },

  // AI Services
  ai: {
    async chat(message, documentId = null, conversationId = null) {
      // 1. Get or create active conversation
      let targetConvId = conversationId;
      if (!targetConvId) {
        const newConv = await request('/chat/conversations', {
          method: 'POST',
          body: JSON.stringify({ title: message.slice(0, 36) }),
        });
        targetConvId = newConv.id;
      }

      // 2. Send message
      const res = await request(`/chat/conversations/${targetConvId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: message,
          document_ids: documentId ? [documentId] : null,
        }),
      });

      return {
        id: res.id,
        conversationId: targetConvId,
        sender: 'ai',
        text: res.content,
        timestamp: new Date(res.created_at).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        sources: (res.citations || []).map((c) => ({
          documentId: c.document_id,
          docTitle: formatDocumentTitle(c.document_title),
          page: c.page_number,
          chunkId: c.chunk_index,
          snippet: c.text_snippet || '',
        })),
      };
    },

    async generateSummary(docId, depth = 'Medium', options = {}) {
      const data = await request(`/documents/${docId}/summaries`, {
        method: 'POST',
        signal: options.signal,
        body: JSON.stringify({
          summary_type: depth.toLowerCase(),
          force_refresh: Boolean(options.forceRefresh),
        }),
      });
      return {
        id: data.id,
        summaryType: data.summary_type || depth.toLowerCase(),
        summary: data.content,
        keyConcepts: data.key_concepts || [],
        revisionNotes: data.revision_notes || [],
        cached: Boolean(data.cached),
        generationMs: data.generation_ms ?? null,
        createdAt: data.created_at,
      };
    },

    async getSummaries(docId, options = {}) {
      const summaries = await request(`/documents/${docId}/summaries`, {
        signal: options.signal,
      });
      return (summaries || []).map((s) => ({
        id: s.id,
        summaryType: (s.summary_type || 'medium').toLowerCase(),
        summary: s.content,
        keyConcepts: s.key_concepts || [],
        revisionNotes: s.revision_notes || [],
        cached: Boolean(s.cached ?? true),
        createdAt: s.created_at,
      }));
    },

    async getQuiz(docId = null, topic = null, numQuestions = 5, difficulty = 'medium', options = {}) {
      const data = await request('/quizzes/generate', {
        method: 'POST',
        signal: options.signal,
        body: JSON.stringify({
          document_id: docId || undefined,
          topic: topic || undefined,
          num_questions: numQuestions,
          difficulty: difficulty.toLowerCase(),
        }),
      });
      return {
        id: data.id,
        documentId: data.document_id || docId || null,
        title: formatDocumentTitle(data.title),
        difficulty: data.difficulty,
        questions: (data.questions || []).map((q) => ({
          id: q.id,
          question: q.question,
          options: q.options,
          explanation: q.explanation || '',
        })),
      };
    },

    async submitQuiz(quizId, answers) {
      return await request(`/quizzes/${quizId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
    },

    async getFlashcards(docId = null, topic = null, numCards = 5) {
      const cards = await request('/flashcards/generate', {
        method: 'POST',
        body: JSON.stringify({
          document_id: docId || undefined,
          topic: topic || undefined,
          num_cards: numCards,
        }),
      });
      return (cards || []).map((c) => ({
        id: c.id,
        deck: topic || 'Course Concepts',
        question: c.question,
        answer: c.answer,
        isKnown: c.review_status === 'known' || c.review_status === 'mastered',
      }));
    },

    async listFlashcards(docId = null) {
      const endpoint = docId ? `/flashcards?document_id=${docId}` : '/flashcards';
      const cards = await request(endpoint);
      return (cards || []).map((c) => ({
        id: c.id,
        deck: 'Course Concepts',
        question: c.question,
        answer: c.answer,
        isKnown: c.review_status === 'known' || c.review_status === 'mastered',
      }));
    },

    async reviewFlashcard(flashcardId, isKnown) {
      return await request(`/flashcards/${flashcardId}/review`, {
        method: 'POST',
        body: JSON.stringify({ is_known: isKnown }),
      });
    },
  },

  // Quizzes Resource
  quizzes: {
    async getAll() {
      try {
        return await request('/quizzes');
      } catch (err) {
        return [];
      }
    },
    async getById(id) {
      return await request(`/quizzes/${id}`);
    },
    async generate(docId = null, topic = null, numQuestions = 5, difficulty = 'medium') {
      return await api.ai.getQuiz(docId, topic, numQuestions, difficulty);
    },
    async submit(quizId, answers) {
      return await api.ai.submitQuiz(quizId, answers);
    },
    async getAttempts(quizId) {
      return await request(`/quizzes/${quizId}/attempts`);
    },
  },

  // Tasks & Planner
  tasks: {
    async getAll() {
      const tasks = await request('/tasks');
      return (tasks || []).map((t) => ({
        id: t.id,
        title: t.title,
        subject: t.subject,
        description: t.description || '',
        dueTime: t.due_date
          ? new Date(t.due_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'Today, 5:00 PM',
        dueDate: t.due_date
          ? new Date(t.due_date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        priority: t.priority,
        completed: t.completed,
      }));
    },

    async create(taskData) {
      const payload = {
        title: taskData.title,
        subject: taskData.subject || 'General Study',
        description: taskData.description || null,
        priority: taskData.priority || 'Medium',
        due_date: taskData.dueDate ? new Date(taskData.dueDate).toISOString() : null,
      };
      const t = await request('/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return {
        id: t.id,
        title: t.title,
        subject: t.subject,
        dueTime: t.due_date
          ? new Date(t.due_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'Today, 5:00 PM',
        dueDate: t.due_date
          ? new Date(t.due_date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        priority: t.priority,
        completed: t.completed,
      };
    },

    async update(id, updates) {
      const payload = {};
      if (updates.title !== undefined) payload.title = updates.title;
      if (updates.subject !== undefined) payload.subject = updates.subject;
      if (updates.completed !== undefined) payload.completed = updates.completed;
      if (updates.priority !== undefined) payload.priority = updates.priority;
      if (updates.dueDate !== undefined)
        payload.due_date = updates.dueDate ? new Date(updates.dueDate).toISOString() : null;

      const t = await request(`/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return {
        id: t.id,
        title: t.title,
        subject: t.subject,
        dueTime: t.due_date
          ? new Date(t.due_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'Today, 5:00 PM',
        dueDate: t.due_date
          ? new Date(t.due_date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        priority: t.priority,
        completed: t.completed,
      };
    },

    async delete(id) {
      return await request(`/tasks/${id}`, {
        method: 'DELETE',
      });
    },
  },

  // Analytics
  analytics: {
    async getOverview() {
      return await request('/analytics/overview');
    },

    async getDashboard() {
      return await request('/dashboard');
    },
  },

  // Chat History
  chatHistory: {
    async getAll() {
      const convs = await request('/chat/conversations');
      return (convs || []).map((c) => ({
        id: c.id,
        title: c.title,
        lastMessage: c.last_message || 'Conversation started',
        date: new Date(c.updated_at).toLocaleDateString(),
        docSubject: 'Study Notes',
      }));
    },

    async getById(id) {
      const conv = await request(`/chat/conversations/${id}`);
      return {
        id: conv.id,
        title: conv.title,
        messages: (conv.messages || []).map((m) => ({
          id: m.id,
          sender: m.role === 'assistant' ? 'ai' : 'user',
          text: m.content,
          timestamp: new Date(m.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          sources: (m.citations || []).map((c) => ({
            documentId: c.document_id,
            docTitle: formatDocumentTitle(c.document_title),
            page: c.page_number,
            chunkId: c.chunk_index,
            snippet: c.text_snippet || '',
          })),
        })),
      };
    },

    async delete(id) {
      return await request(`/chat/conversations/${id}`, {
        method: 'DELETE',
      });
    },
  },

  // Support
  support: {
    async createTicket(ticketData) {
      return await request('/support/tickets', {
        method: 'POST',
        body: JSON.stringify(ticketData),
      });
    },

    async getTickets() {
      try {
        return await request('/support/tickets');
      } catch (err) {
        return [];
      }
    },
  },
};

import { Platform } from 'react-native';

/**
 * Decode URL-encoded document titles (e.g., "Lecture%20Notes.pdf" -> "Lecture Notes.pdf")
 * safely without throwing on malformed percent sequences.
 */
export const formatDocumentTitle = (title) => {
  if (!title || typeof title !== 'string') return '';
  try {
    return decodeURIComponent(title);
  } catch (_) {
    return title.replace(/%20/g, ' ');
  }
};

/**
 * Format page count with accurate singular/plural grammar.
 */
export const formatPageCount = (count) => {
  const num = Number(count) || 1;
  return `${num} ${num === 1 ? 'page' : 'pages'}`;
};

/**
 * Format byte count into readable MB/KB label.
 */
export const formatFileSize = (bytes) => {
  const size = Number(bytes) || 0;
  if (size <= 0) return '0.0 MB';
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Copy text to clipboard across Web and React Native platforms safely.
 */
export const copyToClipboard = async (text) => {
  if (!text) return false;
  try {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    }

    const rn = require('react-native');
    if (rn?.Clipboard?.setString) {
      rn.Clipboard.setString(text);
      return true;
    }
  } catch (_) {
    return false;
  }
  return false;
};

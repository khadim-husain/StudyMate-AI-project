import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../constants/theme';
import { useTheme } from '../context/AppContext';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB backend limit
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

export const ProfileAvatarPicker = ({
  selectedImage = null,
  onSelectImage,
  onRemoveImage,
  onValidationError,
  isUploading = false,
  uploadProgress = 0,
  size = 86,
  optionalLabel = 'Add profile photo (optional)',
}) => {
  const { colors, isDark } = useTheme();

  const validateAndEmitAsset = (asset) => {
    if (!asset?.uri) return;

    const fileName = (asset.fileName || asset.name || '').toLowerCase();
    const mimeType = (asset.mimeType || asset.type || '').toLowerCase();
    const fileSize = Number(asset.fileSize ?? asset.file?.size ?? 0);

    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => fileName.endsWith(ext));
    const hasValidMime = mimeType.startsWith('image/');

    if (fileName && !hasValidExt && !hasValidMime) {
      onValidationError?.('Please select a PNG, JPEG, or WEBP image.');
      return;
    }
    if (mimeType && !hasValidMime && !hasValidExt) {
      onValidationError?.('Unsupported file format. Choose a valid image.');
      return;
    }
    if (fileSize > MAX_AVATAR_BYTES) {
      onValidationError?.('Profile picture cannot exceed 5 MB.');
      return;
    }

    onValidationError?.('');
    onSelectImage?.({
      uri: asset.uri,
      name: asset.fileName || asset.name || 'profile_avatar.jpg',
      type: asset.mimeType || asset.type || 'image/jpeg',
      size: fileSize,
      file: asset.file,
    });
  };

  const handlePickFromGallery = async () => {
    if (isUploading) return;
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          onValidationError?.('Gallery permission is needed to choose a profile photo.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets?.length > 0) {
        validateAndEmitAsset(result.assets[0]);
      }
    } catch (err) {
      onValidationError?.(err.message || 'Could not open image gallery.');
    }
  };

  const handleTakePhoto = async () => {
    if (isUploading || Platform.OS === 'web') return;
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        onValidationError?.('Camera permission is needed to take a profile photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets?.length > 0) {
        validateAndEmitAsset(result.assets[0]);
      }
    } catch (err) {
      onValidationError?.(err.message || 'Could not open camera.');
    }
  };

  const radius = size / 2;

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        onPress={handlePickFromGallery}
        activeOpacity={0.85}
        disabled={isUploading}
        style={[
          styles.avatarButton,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
            borderColor: selectedImage ? COLORS.primary : isDark ? colors.border : '#C7D2FE',
          },
          !isDark && SHADOWS.subtle,
        ]}
        accessibilityLabel="Select profile photo"
      >
        {selectedImage?.uri ? (
          <Image
            source={{ uri: selectedImage.uri }}
            style={{ width: size - 4, height: size - 4, borderRadius: radius }}
            resizeMode="cover"
          />
        ) : (
          <Ionicons
            name="person-add-outline"
            size={Math.round(size * 0.36)}
            color={isDark ? '#A5B4FC' : COLORS.primary}
          />
        )}

        {isUploading ? (
          <View style={[styles.uploadOverlay, { borderRadius: radius }]}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            {uploadProgress > 0 ? (
              <Text style={styles.progressText}>{Math.round(uploadProgress)}%</Text>
            ) : null}
          </View>
        ) : (
          <View
            style={[
              styles.cameraBadge,
              {
                backgroundColor: COLORS.primary,
                borderColor: isDark ? colors.surface : '#FFFFFF',
              },
            ]}
          >
            <Ionicons name="camera" size={13} color="#FFFFFF" />
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={handlePickFromGallery}
          disabled={isUploading}
          style={[
            styles.actionChip,
            {
              backgroundColor: isDark ? colors.surface : '#F8FAFC',
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons
            name="images-outline"
            size={13}
            color={isDark ? '#A5B4FC' : COLORS.primary}
            style={{ marginRight: 5 }}
          />
          <Text style={[styles.actionChipText, { color: colors.textPrimary }]}>
            {selectedImage ? 'Change' : 'Gallery'}
          </Text>
        </TouchableOpacity>

        {Platform.OS !== 'web' ? (
          <TouchableOpacity
            onPress={handleTakePhoto}
            disabled={isUploading}
            style={[
              styles.actionChip,
              {
                backgroundColor: isDark ? colors.surface : '#F8FAFC',
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons
              name="camera-outline"
              size={13}
              color={isDark ? '#A5B4FC' : COLORS.primary}
              style={{ marginRight: 5 }}
            />
            <Text style={[styles.actionChipText, { color: colors.textPrimary }]}>Camera</Text>
          </TouchableOpacity>
        ) : null}

        {selectedImage ? (
          <TouchableOpacity
            onPress={onRemoveImage}
            disabled={isUploading}
            style={[
              styles.actionChip,
              {
                backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
                borderColor: isDark ? '#7F1D1D' : '#FECACA',
              },
            ]}
          >
            <Ionicons name="trash-outline" size={13} color={COLORS.danger} style={{ marginRight: 4 }} />
            <Text style={[styles.actionChipText, { color: COLORS.danger }]}>Remove</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {!selectedImage ? (
        <Text style={[styles.helperText, { color: colors.textMuted }]}>
          {optionalLabel}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarButton: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 11,
    marginTop: 6,
  },
});

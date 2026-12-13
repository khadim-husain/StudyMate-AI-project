import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { InputField } from '../components/InputField';
import { PrimaryButton } from '../components/PrimaryButton';
import { Avatar } from '../components/Avatar';

const ACADEMIC_LEVELS = [
  'High School',
  'Undergraduate',
  'Graduate',
  'Doctoral',
  'Self-Learner',
];

export const EditProfileScreen = ({ navigation }) => {
  const {
    user,
    userPreferences,
    dailyGoalHours,
    updateUserProfile,
    updateUserPreferences,
    uploadUserAvatar,
    removeUserAvatar,
    refreshUserProfile,
    themeColors,
    isDark,
    t,
  } = useApp();
  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const [fullName, setFullName] = useState(user?.full_name || user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [institution, setInstitution] = useState(user?.institution || '');
  const [studyField, setStudyField] = useState(user?.study_field || '');
  const [academicLevel, setAcademicLevel] = useState(user?.academic_level || 'Undergraduate');
  const [bio, setBio] = useState(user?.bio || '');
  const [goalHours, setGoalHours] = useState(userPreferences?.daily_goal_hours || dailyGoalHours || 2);

  const [avatarUri, setAvatarUri] = useState(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || user.name || '');
      setEmail(user.email || '');
      setInstitution(user.institution || '');
      setStudyField(user.study_field || '');
      setAcademicLevel(user.academic_level || 'Undergraduate');
      setBio(user.bio || '');
    }
  }, [user]);

  useEffect(() => {
    const preferredGoal = userPreferences?.daily_goal_hours ?? dailyGoalHours;
    if (preferredGoal) {
      setGoalHours(preferredGoal);
    }
  }, [userPreferences?.daily_goal_hours, dailyGoalHours]);

  const uploadPickedAsset = async (selectedAsset) => {
    const fileSize = Number(selectedAsset.fileSize ?? selectedAsset.file?.size ?? 0);
    if (fileSize > 5 * 1024 * 1024) {
      setErrorMessage('Profile photo cannot exceed 5 MB.');
      return;
    }

    setAvatarUri(selectedAsset.uri);
    setIsUploadingPhoto(true);
    const uploadResult = await uploadUserAvatar({
      uri: selectedAsset.uri,
      name: selectedAsset.fileName || 'profile_avatar.jpg',
      type: selectedAsset.mimeType || 'image/jpeg',
      file: selectedAsset.file,
    });
    setIsUploadingPhoto(false);

    if (uploadResult.success) {
      setAvatarUri(null);
      setSuccessMessage('Profile photo updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
    } else {
      setAvatarUri(null);
      setErrorMessage(uploadResult.error || 'Failed to upload photo.');
    }
  };

  const handlePickImage = async () => {
    setErrorMessage('');
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(
            'Permission Required',
            'Permission to access photo gallery is required to choose a profile picture.'
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await uploadPickedAsset(result.assets[0]);
      }
    } catch (err) {
      setIsUploadingPhoto(false);
      setAvatarUri(null);
      setErrorMessage(err.message || 'Error selecting photo.');
    }
  };

  const handleTakePhoto = async () => {
    if (Platform.OS === 'web') return;
    setErrorMessage('');
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Permission to access camera is required to take a profile picture.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await uploadPickedAsset(result.assets[0]);
      }
    } catch (err) {
      setIsUploadingPhoto(false);
      setAvatarUri(null);
      setErrorMessage(err.message || 'Error capturing photo.');
    }
  };

  const handleRemovePhoto = async () => {
    setErrorMessage('');
    setIsUploadingPhoto(true);
    const res = await removeUserAvatar();
    setIsUploadingPhoto(false);
    if (res.success) {
      setAvatarUri(null);
      setSuccessMessage('Profile photo removed.');
      setTimeout(() => setSuccessMessage(''), 2500);
    } else {
      setErrorMessage(res.error || 'Failed to remove photo.');
    }
  };

  const handleSave = async () => {
    setErrorMessage('');
    setSuccessMessage('');

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsSaving(true);
    try {
      const profilePromise = updateUserProfile({
        full_name: trimmedName,
        email: trimmedEmail,
        institution: institution.trim(),
        study_field: studyField.trim(),
        academic_level: academicLevel,
        bio: bio.trim(),
      });

      const currentSavedGoal = userPreferences?.daily_goal_hours ?? dailyGoalHours ?? 2;
      const prefPromise =
        goalHours !== currentSavedGoal
          ? updateUserPreferences({ daily_goal_hours: goalHours })
          : Promise.resolve({ success: true });

      const [profileRes, prefRes] = await Promise.all([profilePromise, prefPromise]);

      if (!profileRes.success) {
        setErrorMessage(profileRes.error || 'Failed to update profile.');
        return;
      }

      if (!prefRes.success) {
        setErrorMessage(prefRes.error || 'Profile saved, but daily goal could not be synced.');
        return;
      }

      setSuccessMessage('Profile updated successfully!');
      if (refreshUserProfile) await refreshUserProfile();
      setTimeout(() => {
        handleBack();
      }, 900);
    } catch (err) {
      setErrorMessage(err.message || 'Network error occurred while saving.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_PROFILE });
    }
  };

  const hasAvatar = Boolean(avatarUri || user?.avatar_url);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('editProfile') || 'Edit Profile'}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Avatar Section */}
        <View style={[styles.avatarSection, SHADOWS.subtle]}>
          <View style={styles.avatarWrapper}>
            <Avatar
              uri={avatarUri || user?.avatar_url}
              name={fullName || user?.name}
              size={100}
              isDark={isDark}
            />
            {isUploadingPhoto ? (
              <View style={styles.uploadingOverlay}>
                <ActivityIndicator color="#FFFFFF" size="small" />
              </View>
            ) : null}
            <TouchableOpacity
              style={styles.cameraBadge}
              onPress={handlePickImage}
              disabled={isUploadingPhoto}
              activeOpacity={0.8}
            >
              <Ionicons name="camera" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.photoActionRow}>
            <TouchableOpacity
              onPress={handlePickImage}
              disabled={isUploadingPhoto}
              style={styles.changePhotoBtn}
            >
              <Text style={styles.changePhotoText}>
                {isUploadingPhoto ? 'Uploading...' : t('changeAvatar') || 'Change Photo'}
              </Text>
            </TouchableOpacity>
            {Platform.OS !== 'web' ? (
              <TouchableOpacity
                onPress={handleTakePhoto}
                disabled={isUploadingPhoto}
                style={styles.changePhotoBtn}
              >
                <Text style={styles.changePhotoText}>Camera</Text>
              </TouchableOpacity>
            ) : null}

            {hasAvatar ? (
              <TouchableOpacity
                onPress={handleRemovePhoto}
                disabled={isUploadingPhoto}
                style={styles.removePhotoBtn}
              >
                <Text style={styles.removePhotoText}>{t('removePhoto') || 'Remove Photo'}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Feedback Alerts */}
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color="#DC2626" style={{ marginRight: 8 }} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {successMessage ? (
          <View style={styles.successBox}>
            <Ionicons name="checkmark-circle" size={18} color="#059669" style={{ marginRight: 8 }} />
            <Text style={styles.successText}>{successMessage}</Text>
          </View>
        ) : null}

        {/* Core Account Fields */}
        <View style={[styles.formCard, SHADOWS.subtle]}>
          <InputField
            label={t('fullName') || 'Full Name'}
            value={fullName}
            onChangeText={(val) => {
              setFullName(val);
              setErrorMessage('');
            }}
            icon="person-outline"
            autoCapitalize="words"
          />

          <InputField
            label={t('emailAddress') || 'Email Address'}
            value={email}
            onChangeText={(val) => {
              setEmail(val);
              setErrorMessage('');
            }}
            icon="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <InputField
            label={t('institution') || 'Institution / University'}
            value={institution}
            onChangeText={setInstitution}
            placeholder="e.g., Stanford University"
            icon="business-outline"
            autoCapitalize="words"
          />

          <InputField
            label={t('studyField') || 'Major / Field of Study'}
            value={studyField}
            onChangeText={setStudyField}
            placeholder="e.g., Computer Science"
            icon="book-outline"
            autoCapitalize="words"
          />

          {/* Academic Level Selector */}
          <Text style={styles.fieldGroupLabel}>{t('academicLevel') || 'Academic Level'}</Text>
          <View style={styles.chipsRow}>
            {ACADEMIC_LEVELS.map((level) => {
              const selected = academicLevel === level;
              return (
                <TouchableOpacity
                  key={level}
                  style={[styles.levelChip, selected && styles.levelChipActive]}
                  onPress={() => setAcademicLevel(level)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.levelChipText, selected && styles.levelChipTextActive]}>
                    {level}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <InputField
            label={t('bio') || 'Study Focus / Bio'}
            value={bio}
            onChangeText={setBio}
            placeholder="What are you studying or preparing for?"
            icon="sparkles-outline"
            autoCapitalize="sentences"
            multiline
            numberOfLines={3}
          />

          {/* Daily Study Goal Stepper */}
          <View style={styles.goalContainer}>
            <View>
              <Text style={styles.goalLabel}>{t('dailyGoal') || 'Daily Study Goal'}</Text>
              <Text style={styles.goalSubLabel}>Target synced across Dashboard & Planner</Text>
            </View>
            <View style={styles.stepperRow}>
              <TouchableOpacity
                style={[styles.stepBtn, goalHours <= 1 && styles.stepBtnDisabled]}
                onPress={() => setGoalHours((h) => Math.max(1, h - 1))}
                disabled={goalHours <= 1}
              >
                <Ionicons name="remove" size={18} color={themeColors.textPrimary} />
              </TouchableOpacity>
              <Text style={styles.goalValueText}>
                {goalHours} {t('hoursPerDay') || 'hrs / day'}
              </Text>
              <TouchableOpacity
                style={[styles.stepBtn, goalHours >= 12 && styles.stepBtnDisabled]}
                onPress={() => setGoalHours((h) => Math.min(12, h + 1))}
                disabled={goalHours >= 12}
              >
                <Ionicons name="add" size={18} color={themeColors.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actionButtons}>
          <PrimaryButton
            title={isSaving ? 'Saving...' : t('saveChanges') || 'Save Changes'}
            onPress={handleSave}
            loading={isSaving}
            style={styles.saveBtn}
          />

          <TouchableOpacity
            onPress={handleBack}
            style={styles.cancelBtn}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelBtnText}>{t('cancel') || 'Cancel'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      height: 52,
    },
    backBtn: {
      padding: 6,
    },
    headerTitle: {
      fontSize: SIZES.fontLg,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    container: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 40,
    },
    avatarSection: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      alignItems: 'center',
      paddingVertical: 24,
      marginBottom: 20,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    avatarWrapper: {
      position: 'relative',
      marginBottom: 12,
    },
    uploadingOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    cameraBadge: {
      position: 'absolute',
      bottom: 2,
      right: 2,
      backgroundColor: COLORS.primary,
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2.5,
      borderColor: colors.surface,
    },
    photoActionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    changePhotoBtn: {
      paddingVertical: 6,
      paddingHorizontal: 14,
    },
    changePhotoText: {
      fontSize: SIZES.fontSm,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    removePhotoBtn: {
      paddingVertical: 6,
      paddingHorizontal: 10,
    },
    removePhotoText: {
      fontSize: SIZES.fontSm,
      fontWeight: '600',
      color: COLORS.danger,
    },
    formCard: {
      backgroundColor: colors.surface,
      borderRadius: SIZES.radiusLg,
      padding: 18,
      marginBottom: 20,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    fieldGroupLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
      marginBottom: 8,
      marginTop: 4,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 16,
    },
    levelChip: {
      paddingVertical: 7,
      paddingHorizontal: 12,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
    },
    levelChipActive: {
      borderColor: COLORS.primary,
      backgroundColor: isDark ? '#2E1065' : '#EDE9FE',
    },
    levelChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    levelChipTextActive: {
      color: isDark ? '#A5B4FC' : COLORS.primary,
      fontWeight: '700',
    },
    goalContainer: {
      marginTop: 6,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    goalLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    goalSubLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    stepBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBtnDisabled: {
      opacity: 0.4,
    },
    goalValueText: {
      fontSize: 13,
      fontWeight: '800',
      color: isDark ? '#A5B4FC' : COLORS.primary,
      minWidth: 74,
      textAlign: 'center',
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
      borderWidth: 1,
      borderColor: isDark ? '#991B1B' : '#FCA5A5',
      borderRadius: 12,
      padding: 12,
      marginBottom: 16,
    },
    errorText: {
      color: isDark ? '#FCA5A5' : '#DC2626',
      fontSize: 13,
      fontWeight: '600',
      flex: 1,
    },
    successBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#064E3B' : '#ECFDF5',
      borderWidth: 1,
      borderColor: isDark ? '#047857' : '#6EE7B7',
      borderRadius: 12,
      padding: 12,
      marginBottom: 16,
    },
    successText: {
      color: isDark ? '#6EE7B7' : '#059669',
      fontSize: 13,
      fontWeight: '600',
      flex: 1,
    },
    actionButtons: {
      marginTop: 8,
    },
    saveBtn: {
      marginBottom: 12,
    },
    cancelBtn: {
      paddingVertical: 12,
      alignItems: 'center',
    },
    cancelBtnText: {
      fontSize: SIZES.fontMd,
      fontWeight: '600',
      color: colors.textSecondary,
    },
  });

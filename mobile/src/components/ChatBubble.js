import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { useTheme } from '../context/AppContext';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ChatQuizCard, parseQuizFromMarkdown } from './ChatQuizCard';
import { copyToClipboard, formatDocumentTitle } from '../utils/formatters';

export const ChatBubble = ({
  message,
  onSourcePress,
  onRetry,
  onRegenerate,
  onFeedback,
  onAnimationDone,
  onOpenInteractiveQuiz,
}) => {
  const isUser = message.sender === 'user';
  const isError = Boolean(message.isError);
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);

  const [copied, setCopied] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const quizData = useMemo(() => {
    if (isUser || isError) return null;
    return parseQuizFromMarkdown(message.text);
  }, [isUser, isError, message.text]);

  const shouldAnimateStream = Boolean(message.animateTyping && !isUser && !isError && !quizData);
  const [displayedText, setDisplayedText] = useState(
    shouldAnimateStream ? '' : message.text || ''
  );
  const [isStreaming, setIsStreaming] = useState(shouldAnimateStream);

  const fadeAnim = useRef(new Animated.Value(message.animateTyping ? 0.4 : 1)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  useEffect(() => {
    const fullText = message.text || '';
    if (!shouldAnimateStream || !fullText) {
      setDisplayedText(fullText);
      setIsStreaming(false);
      return;
    }

    setIsStreaming(true);
    const words = fullText.split(/(\s+)/);
    const stepSize = Math.max(2, Math.ceil(words.length / 26));
    let cursor = 0;

    const timer = setInterval(() => {
      cursor = Math.min(words.length, cursor + stepSize);
      setDisplayedText(words.slice(0, cursor).join(''));
      if (cursor >= words.length) {
        clearInterval(timer);
        setIsStreaming(false);
        onAnimationDone?.(message.id);
      }
    }, 26);

    return () => clearInterval(timer);
  }, [shouldAnimateStream, message.id, message.text, onAnimationDone]);

  const deduplicatedSources = useMemo(() => {
    if (!Array.isArray(message.sources) || message.sources.length === 0) return [];
    const seen = new Set();
    return message.sources.filter((src) => {
      const key = `${src.documentId || src.docTitle}_${src.page || 'na'}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [message.sources]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(message.text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleRegeneratePress = async () => {
    if (!onRegenerate || isRegenerating) return;
    setIsRegenerating(true);
    try {
      await onRegenerate(message);
    } finally {
      setIsRegenerating(false);
    }
  };

  if (isUser) {
    return (
      <Animated.View style={[styles.userRow, { opacity: fadeAnim }]}>
        <View style={styles.userBubble}>
          <Text selectable style={styles.userText}>
            {message.text}
          </Text>
          {message.timestamp ? (
            <Text style={styles.userTime}>{message.timestamp}</Text>
          ) : null}
        </View>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.aiRow, { opacity: fadeAnim }]}>
      <View style={[styles.aiAvatar, isError && styles.aiAvatarError]}>
        <Ionicons
          name={isError ? 'alert-circle-outline' : 'sparkles'}
          size={15}
          color={isError ? '#FFFFFF' : isDark ? '#A5B4FC' : COLORS.primary}
        />
      </View>

      <View style={[styles.aiCard, SHADOWS.subtle, isError && styles.errorCard]}>
        {/* Message Header */}
        <View style={styles.aiHeader}>
          <View style={styles.aiHeaderLeft}>
            <Text style={[styles.aiName, isError && { color: COLORS.danger }]}>
              {isError ? 'StudyMate AI' : 'StudyMate AI'}
            </Text>
            {!isError && deduplicatedSources.length > 0 ? (
              <View style={styles.groundedBadge}>
                <Ionicons name="shield-checkmark-outline" size={11} color="#059669" />
                <Text style={styles.groundedText}>Cited</Text>
              </View>
            ) : null}
            {isStreaming ? (
              <Text style={styles.streamingLabel}>Writing...</Text>
            ) : null}
          </View>
          {message.timestamp ? (
            <Text style={styles.aiTime}>{message.timestamp}</Text>
          ) : null}
        </View>

        {/* Message Body */}
        {isError ? (
          <Text selectable style={styles.errorText}>
            {message.text}
          </Text>
        ) : quizData ? (
          <ChatQuizCard
            quizData={quizData}
            rawText={message.text}
            onRegenerate={onRegenerate ? handleRegeneratePress : null}
            onOpenInteractiveQuiz={onOpenInteractiveQuiz}
          />
        ) : (
          <MarkdownRenderer content={displayedText} />
        )}

        {/* Compact Source Citations */}
        {!isError && !isStreaming && deduplicatedSources.length > 0 ? (
          <View style={styles.sourcesSection}>
            <Text style={styles.sourcesLabel}>References</Text>
            <View style={styles.sourcesWrap}>
              {deduplicatedSources.map((src, idx) => (
                <TouchableOpacity
                  key={`${src.documentId || idx}_${src.page || idx}`}
                  style={styles.sourceChip}
                  activeOpacity={0.75}
                  onPress={() => onSourcePress && onSourcePress(src)}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={13}
                    color={isDark ? '#A5B4FC' : COLORS.primary}
                  />
                  <Text style={styles.sourceTitle} numberOfLines={1}>
                    {formatDocumentTitle(src.docTitle)}
                  </Text>
                  {src.page ? (
                    <View style={styles.sourcePageBadge}>
                      <Text style={styles.sourcePageText}>p.{src.page}</Text>
                    </View>
                  ) : null}
                  {src.documentId ? (
                    <Ionicons
                      name="open-outline"
                      size={11}
                      color={colors.textMuted}
                      style={{ marginLeft: 2 }}
                    />
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {/* Action Toolbar */}
        {!isStreaming ? (
          <View style={styles.actionToolbar}>
            {!isError ? (
              <>
                <View style={styles.actionLeftGroup}>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={handleCopy}
                    activeOpacity={0.7}
                    accessibilityLabel="Copy response"
                  >
                    <Ionicons
                      name={copied ? 'checkmark-outline' : 'copy-outline'}
                      size={14}
                      color={copied ? COLORS.success : colors.textSecondary}
                    />
                    <Text style={[styles.actionBtnText, copied && { color: COLORS.success }]}>
                      {copied ? 'Copied' : 'Copy'}
                    </Text>
                  </TouchableOpacity>

                  {onRegenerate ? (
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={handleRegeneratePress}
                      disabled={isRegenerating}
                      activeOpacity={0.7}
                      accessibilityLabel="Regenerate response"
                    >
                      {isRegenerating ? (
                        <ActivityIndicator size={12} color={COLORS.primary} />
                      ) : (
                        <Ionicons name="refresh-outline" size={14} color={colors.textSecondary} />
                      )}
                      <Text style={styles.actionBtnText}>
                        {isRegenerating ? 'Regenerating' : 'Regenerate'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {onFeedback ? (
                  <View style={styles.feedbackGroup}>
                    <TouchableOpacity
                      style={[
                        styles.feedbackBtn,
                        message.feedback === 'up' && styles.feedbackBtnActiveUp,
                      ]}
                      onPress={() =>
                        onFeedback(message.id, message.feedback === 'up' ? null : 'up')
                      }
                      activeOpacity={0.7}
                      accessibilityLabel="Helpful"
                    >
                      <Ionicons
                        name={message.feedback === 'up' ? 'thumbs-up' : 'thumbs-up-outline'}
                        size={14}
                        color={message.feedback === 'up' ? '#059669' : colors.textMuted}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.feedbackBtn,
                        message.feedback === 'down' && styles.feedbackBtnActiveDown,
                      ]}
                      onPress={() =>
                        onFeedback(message.id, message.feedback === 'down' ? null : 'down')
                      }
                      activeOpacity={0.7}
                      accessibilityLabel="Not helpful"
                    >
                      <Ionicons
                        name={message.feedback === 'down' ? 'thumbs-down' : 'thumbs-down-outline'}
                        size={14}
                        color={message.feedback === 'down' ? COLORS.danger : colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </>
            ) : onRetry ? (
              <TouchableOpacity
                style={[styles.actionBtn, styles.retryBtn]}
                onPress={() => onRetry(message)}
                activeOpacity={0.7}
              >
                <Ionicons name="reload-outline" size={14} color={COLORS.primary} />
                <Text style={[styles.actionBtnText, { color: COLORS.primary }]}>Try Again</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    userRow: {
      alignSelf: 'flex-end',
      maxWidth: '82%',
      marginVertical: 6,
    },
    userBubble: {
      backgroundColor: isDark ? '#312E81' : '#EEF2FF',
      borderWidth: 1,
      borderColor: isDark ? '#4338CA' : '#E0E7FF',
      paddingHorizontal: 15,
      paddingVertical: 11,
      borderRadius: 18,
      borderBottomRightRadius: 5,
    },
    userText: {
      color: isDark ? '#F8FAFC' : '#1E1B4B',
      fontSize: SIZES.fontMd,
      lineHeight: 22,
      fontWeight: '500',
    },
    userTime: {
      color: isDark ? '#A5B4FC' : '#6366F1',
      fontSize: 10,
      fontWeight: '600',
      marginTop: 4,
      alignSelf: 'flex-end',
    },
    aiRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      width: '100%',
      marginVertical: 8,
      gap: 10,
    },
    aiAvatar: {
      width: 30,
      height: 30,
      borderRadius: 10,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#E0E7FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    aiAvatarError: {
      backgroundColor: COLORS.danger,
      borderColor: COLORS.danger,
    },
    aiCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderTopLeftRadius: 5,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    errorCard: {
      borderColor: isDark ? '#991B1B' : '#FECACA',
      backgroundColor: isDark ? '#450A0A' : '#FFF1F2',
    },
    aiHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    aiHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    aiName: {
      fontSize: 12.5,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: 0.1,
    },
    groundedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: isDark ? '#064E3B' : '#ECFDF5',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 999,
    },
    groundedText: {
      fontSize: 10,
      fontWeight: '700',
      color: isDark ? '#6EE7B7' : '#047857',
    },
    streamingLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    aiTime: {
      fontSize: 10.5,
      color: colors.textMuted,
      fontWeight: '500',
    },
    errorText: {
      color: isDark ? '#FCA5A5' : '#991B1B',
      fontSize: 14,
      lineHeight: 20,
    },
    sourcesSection: {
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: 6,
    },
    sourcesLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    sourcesWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    sourceChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 9,
      paddingVertical: 5,
      gap: 5,
      maxWidth: '100%',
    },
    sourceTitle: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    sourcePageBadge: {
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 5,
    },
    sourcePageText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    actionToolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: isDark ? '#1E293B' : '#F1F5F9',
    },
    actionLeftGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 8,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
    },
    actionBtnText: {
      fontSize: 11.5,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    feedbackGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    feedbackBtn: {
      padding: 5,
      borderRadius: 8,
    },
    feedbackBtnActiveUp: {
      backgroundColor: isDark ? '#064E3B' : '#ECFDF5',
    },
    feedbackBtnActiveDown: {
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
    },
    retryBtn: {
      backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE',
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
  });

import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  ScrollView,
  Animated,
  useWindowDimensions,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { ChatBubble } from '../components/ChatBubble';
import { formatDocumentTitle } from '../utils/formatters';

const SUGGESTION_CARDS = [
  {
    id: 'explain',
    icon: 'bulb-outline',
    title: 'Explain a Concept',
    desc: 'Break down difficult ideas step-by-step with clear examples',
    prompt: 'Explain the core concepts in my study materials clearly step-by-step with examples.',
    color: '#4F46E5',
    tint: '#EEF2FF',
  },
  {
    id: 'summarize',
    icon: 'document-text-outline',
    title: 'Summarize My Notes',
    desc: 'Extract key definitions, formulas, and main exam takeaways',
    prompt: 'Summarize my study notes and highlight the most important key points and formulas.',
    color: '#0EA5E9',
    tint: '#E0F2FE',
  },
  {
    id: 'quiz',
    icon: 'help-circle-outline',
    title: 'Create a Practice Quiz',
    desc: 'Generate structured practice questions with an answer key',
    prompt: 'Create a 5-question practice quiz based on my study materials with an answer key.',
    color: '#10B981',
    tint: '#ECFDF5',
  },
  {
    id: 'flashcards',
    icon: 'layers-outline',
    title: 'Generate Flashcards',
    desc: 'Build concise active-recall Q&A cards for quick revision',
    prompt: 'Generate 6 concise study flashcards with questions and clear answers from my study materials.',
    color: '#8B5CF6',
    tint: '#F5F3FF',
  },
];

const TypingIndicator = ({ colors, isDark }) => {
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const createPulse = (anim, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 320, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.3, duration: 320, useNativeDriver: true }),
        ])
      );

    const a1 = createPulse(dot1, 0);
    const a2 = createPulse(dot2, 160);
    const a3 = createPulse(dot3, 320);
    a1.start();
    a2.start();
    a3.start();
    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={typingStyles.row}>
      <View
        style={[
          typingStyles.avatar,
          {
            backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
            borderColor: isDark ? '#3730A3' : '#E0E7FF',
          },
        ]}
      >
        <Ionicons name="sparkles" size={14} color={isDark ? '#A5B4FC' : COLORS.primary} />
      </View>
      <View
        style={[
          typingStyles.bubble,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={typingStyles.dotsRow}>
          {[dot1, dot2, dot3].map((anim, i) => (
            <Animated.View
              key={i}
              style={[
                typingStyles.dot,
                {
                  opacity: anim,
                  backgroundColor: isDark ? '#A5B4FC' : COLORS.primary,
                },
              ]}
            />
          ))}
        </View>
        <Text style={[typingStyles.label, { color: colors.textSecondary }]}>
          StudyMate AI is thinking...
        </Text>
      </View>
    </View>
  );
};

const typingStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 8,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});

export const ChatScreen = ({ navigation }) => {
  const {
    chatMessages,
    sendChatMessage,
    regenerateChatMessage,
    setMessageFeedback,
    markMessageAnimationDone,
    clearChat,
    documents,
    addDocument,
    activeDocumentContext,
    setActiveDocumentContext,
    themeColors,
    isDark,
  } = useApp();

  const { width } = useWindowDimensions();
  const isTabletOrDesktop = width >= 640;
  const styles = useMemo(() => getStyles(themeColors, isDark, isTabletOrDesktop), [
    themeColors,
    isDark,
    isTabletOrDesktop,
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [isContextModalOpen, setIsContextModalOpen] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const flatListRef = useRef(null);

  const activeDocTitle = activeDocumentContext
    ? formatDocumentTitle(activeDocumentContext.title)
    : '';

  useEffect(() => {
    if (chatMessages && chatMessages.length > 0) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 90);
      return () => clearTimeout(timer);
    }
  }, [chatMessages?.length, isAiTyping]);

  const handleSend = async (textToSend) => {
    const text = (typeof textToSend === 'string' ? textToSend : inputMessage || '').trim();
    if (!text || isAiTyping) return;

    setInputMessage('');
    setIsAiTyping(true);

    try {
      await sendChatMessage(text);
    } finally {
      setIsAiTyping(false);
    }
  };

  const handleAttachAndUploadPdf = async () => {
    setUploadError('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const picked = result.assets[0];
      if (picked.size && picked.size > 20 * 1024 * 1024) {
        setUploadError('PDF exceeds the 20MB limit.');
        return;
      }

      setIsUploadingDoc(true);
      const uploaded = await api.documents.upload({
        name: picked.name,
        size: picked.size,
        uri: picked.uri,
        mimeType: picked.mimeType || 'application/pdf',
        file: picked.file,
      });
      addDocument(uploaded);
      setActiveDocumentContext(uploaded);
      setIsContextModalOpen(false);
    } catch (err) {
      setUploadError(err.message || 'Could not upload PDF. Try again.');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const renderEmptyState = () => (
    <View style={styles.emptyOuter}>
      <View style={styles.emptyHero}>
        <View style={styles.emptyBrandBadge}>
          <Ionicons name="sparkles" size={26} color={isDark ? '#A5B4FC' : COLORS.primary} />
        </View>
        <Text style={styles.emptyTitle}>Hello! I&apos;m StudyMate AI</Text>
        <Text style={styles.emptySubtitle}>
          Your intelligent study companion. Ask questions, understand complex topics, and prepare smarter.
        </Text>

        {activeDocumentContext ? (
          <View style={styles.emptyContextPill}>
            <Ionicons name="document-text" size={14} color={isDark ? '#A5B4FC' : COLORS.primary} />
            <Text style={styles.emptyContextText} numberOfLines={1}>
              Grounded in {activeDocTitle}
            </Text>
            <TouchableOpacity
              onPress={() => setActiveDocumentContext(null)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="close-circle" size={15} color={themeColors.textMuted} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.attachHintPill}
            onPress={() => setIsContextModalOpen(true)}
            activeOpacity={0.75}
          >
            <Ionicons name="attach" size={14} color={isDark ? '#A5B4FC' : COLORS.primary} />
            <Text style={styles.attachHintText}>
              {documents.length > 0 ? 'Focus on a specific PDF' : 'Upload a PDF to ask about your notes'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.cardsGrid}>
        {SUGGESTION_CARDS.map((card) => (
          <TouchableOpacity
            key={card.id}
            style={[styles.cardItem, SHADOWS.subtle]}
            activeOpacity={0.78}
            onPress={() => {
              const prompt = activeDocTitle
                ? `${card.prompt} (Focus on "${activeDocTitle}")`
                : card.prompt;
              handleSend(prompt);
            }}
          >
            <View
              style={[
                styles.cardIconWrap,
                { backgroundColor: isDark ? '#1E1B4B' : card.tint },
              ]}
            >
              <Ionicons name={card.icon} size={20} color={card.color} />
            </View>
            <View style={styles.cardTextWrap}>
              <Text style={styles.cardHeading}>{card.title}</Text>
              <Text style={styles.cardDesc} numberOfLines={2}>
                {card.desc}
              </Text>
            </View>
            <Ionicons name="arrow-forward" size={15} color={themeColors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Workspace Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerInner}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => {
                if (navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_HOME });
                }
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerBrandBlock}
              onPress={() => setIsContextModalOpen(true)}
              activeOpacity={0.75}
            >
              <View style={styles.headerLogoBadge}>
                <Ionicons name="sparkles" size={16} color={isDark ? '#A5B4FC' : COLORS.primary} />
              </View>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle}>StudyMate AI</Text>
                <View style={styles.headerContextRow}>
                  <View
                    style={[
                      styles.contextStatusDot,
                      { backgroundColor: activeDocumentContext ? '#10B981' : COLORS.primary },
                    ]}
                  />
                  <Text style={styles.headerSubtitle} numberOfLines={1}>
                    {activeDocumentContext ? activeDocTitle : 'All Study Materials'}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={12}
                    color={themeColors.textMuted}
                    style={{ marginLeft: 3 }}
                  />
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => navigation.navigate(ROUTES.CHAT_HISTORY)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Chat History"
              >
                <Ionicons name="time-outline" size={20} color={themeColors.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={clearChat}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="New Chat"
              >
                <Ionicons name="create-outline" size={20} color={themeColors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Active Document Indicator Strip */}
        {activeDocumentContext ? (
          <View style={styles.contextBarOuter}>
            <View style={styles.contextBarInner}>
              <TouchableOpacity
                style={styles.contextDocBtn}
                onPress={() => setIsContextModalOpen(true)}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="document-text-outline"
                  size={15}
                  color={isDark ? '#A5B4FC' : COLORS.primary}
                />
                <Text style={styles.contextText} numberOfLines={1}>
                  Active Context: {activeDocTitle}
                </Text>
                <Text style={styles.contextChangeLink}>Change</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setActiveDocumentContext(null)}
                style={styles.contextClearBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Clear active document"
              >
                <Ionicons name="close" size={16} color={themeColors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Chat Stream */}
        <FlatList
          ref={flatListRef}
          data={chatMessages}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={renderEmptyState}
          renderItem={({ item }) => (
            <View style={styles.streamItemWrap}>
              <ChatBubble
                message={item}
                onSourcePress={(src) => {
                  const docId = src.documentId || src.docId;
                  if (docId) {
                    navigation.navigate(ROUTES.DOCUMENT_DETAILS, { id: docId, documentId: docId });
                  }
                }}
                onRetry={(failedMsg) =>
                  handleSend(failedMsg.retryText || failedMsg.promptText || failedMsg.text)
                }
                onRegenerate={regenerateChatMessage}
                onFeedback={setMessageFeedback}
                onAnimationDone={markMessageAnimationDone}
                onOpenInteractiveQuiz={() =>
                  navigation.navigate(ROUTES.QUIZ, { docId: activeDocumentContext?.id })
                }
              />
            </View>
          )}
          contentContainerStyle={[
            styles.messageList,
            (!chatMessages || chatMessages.length === 0) && styles.emptyListContent,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={
            isAiTyping ? (
              <View style={styles.streamItemWrap}>
                <TypingIndicator colors={themeColors} isDark={isDark} />
              </View>
            ) : null
          }
        />

        {/* Bottom Fixed Rounded Composer */}
        <View style={styles.composerOuter}>
          <View style={styles.composerInner}>
            <View style={[styles.composerShell, SHADOWS.subtle]}>
              <TouchableOpacity
                style={styles.attachBtn}
                onPress={() => setIsContextModalOpen(true)}
                activeOpacity={0.75}
                accessibilityLabel="Attach or select study document"
              >
                <Ionicons
                  name={activeDocumentContext ? 'document-attach' : 'add'}
                  size={20}
                  color={
                    activeDocumentContext
                      ? isDark
                        ? '#A5B4FC'
                        : COLORS.primary
                      : themeColors.textSecondary
                  }
                />
              </TouchableOpacity>

              <TextInput
                style={styles.composerInput}
                value={inputMessage}
                onChangeText={setInputMessage}
                placeholder={
                  activeDocTitle
                    ? `Ask about ${activeDocTitle}...`
                    : 'Ask StudyMate AI anything...'
                }
                placeholderTextColor={themeColors.textMuted}
                multiline
                maxHeight={120}
                onKeyPress={(e) => {
                  if (
                    Platform.OS === 'web' &&
                    e.nativeEvent?.key === 'Enter' &&
                    !e.nativeEvent?.shiftKey
                  ) {
                    e.preventDefault?.();
                    handleSend();
                  }
                }}
                returnKeyType="send"
              />

              <TouchableOpacity
                onPress={() => handleSend()}
                disabled={!inputMessage.trim() || isAiTyping}
                style={[
                  styles.sendBtn,
                  inputMessage.trim() && !isAiTyping
                    ? styles.sendBtnActive
                    : styles.sendBtnDisabled,
                ]}
                activeOpacity={0.8}
                accessibilityLabel="Send message"
              >
                {isAiTyping ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Document Context & PDF Upload Modal */}
      <Modal
        visible={isContextModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => !isUploadingDoc && setIsContextModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, SHADOWS.medium]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Study Document Context</Text>
              <TouchableOpacity
                onPress={() => setIsContextModalOpen(false)}
                disabled={isUploadingDoc}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={22} color={themeColors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Focus StudyMate AI on a specific PDF or chat across all your indexed notes.
            </Text>

            {uploadError ? (
              <View style={styles.modalErrorBox}>
                <Ionicons name="alert-circle" size={16} color="#DC2626" />
                <Text style={styles.modalErrorText}>{uploadError}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.uploadPdfBtn}
              onPress={handleAttachAndUploadPdf}
              disabled={isUploadingDoc}
              activeOpacity={0.8}
            >
              {isUploadingDoc ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
              )}
              <Text style={styles.uploadPdfBtnText}>
                {isUploadingDoc ? 'Uploading & Indexing PDF...' : 'Upload New PDF'}
              </Text>
            </TouchableOpacity>

            <ScrollView style={styles.docListScroll} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.docOptionRow,
                  !activeDocumentContext && styles.docOptionRowActive,
                ]}
                onPress={() => {
                  setActiveDocumentContext(null);
                  setIsContextModalOpen(false);
                }}
              >
                <View style={styles.docOptionLeft}>
                  <Ionicons
                    name="layers-outline"
                    size={18}
                    color={!activeDocumentContext ? COLORS.primary : themeColors.textSecondary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docOptionTitle}>All Study Materials & General</Text>
                    <Text style={styles.docOptionMeta}>Search across everything you uploaded</Text>
                  </View>
                </View>
                {!activeDocumentContext ? (
                  <Ionicons name="checkmark-circle" size={19} color={COLORS.primary} />
                ) : null}
              </TouchableOpacity>

              {documents.map((doc) => {
                const isSelected = activeDocumentContext?.id === doc.id;
                return (
                  <TouchableOpacity
                    key={doc.id}
                    style={[styles.docOptionRow, isSelected && styles.docOptionRowActive]}
                    onPress={() => {
                      setActiveDocumentContext(doc);
                      setIsContextModalOpen(false);
                    }}
                  >
                    <View style={styles.docOptionLeft}>
                      <Ionicons
                        name="document-text-outline"
                        size={18}
                        color={isSelected ? COLORS.primary : themeColors.textSecondary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.docOptionTitle} numberOfLines={1}>
                          {formatDocumentTitle(doc.title)}
                        </Text>
                        <Text style={styles.docOptionMeta}>
                          {doc.pages || 1} pages • {doc.status || 'Ready'}
                        </Text>
                      </View>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={19} color={COLORS.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark, isTabletOrDesktop) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    keyboardContainer: {
      flex: 1,
    },
    headerOuter: {
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerInner: {
      width: '100%',
      maxWidth: 860,
      alignSelf: 'center',
      height: 60,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      gap: 8,
    },
    backBtn: {
      padding: 6,
      borderRadius: 10,
    },
    headerBrandBlock: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minWidth: 0,
    },
    headerLogoBadge: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#E0E7FF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleCol: {
      flex: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.2,
    },
    headerContextRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 1,
    },
    contextStatusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      marginRight: 5,
    },
    headerSubtitle: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textSecondary,
      flexShrink: 1,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    headerIconBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    contextBarOuter: {
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderBottomWidth: 1,
      borderBottomColor: isDark ? '#312E81' : '#E0E7FF',
    },
    contextBarInner: {
      width: '100%',
      maxWidth: 860,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 7,
      gap: 8,
    },
    contextDocBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      minWidth: 0,
    },
    contextText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: isDark ? '#C7D2FE' : COLORS.primaryDark,
    },
    contextChangeLink: {
      fontSize: 11.5,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    contextClearBtn: {
      padding: 2,
    },
    messageList: {
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 16,
    },
    emptyListContent: {
      flexGrow: 1,
      justifyContent: 'center',
    },
    streamItemWrap: {
      width: '100%',
      maxWidth: 840,
      alignSelf: 'center',
    },
    emptyOuter: {
      width: '100%',
      maxWidth: 780,
      alignSelf: 'center',
      paddingVertical: 20,
      paddingHorizontal: 4,
      gap: 24,
    },
    emptyHero: {
      alignItems: 'center',
      paddingHorizontal: 12,
    },
    emptyBrandBadge: {
      width: 56,
      height: 56,
      borderRadius: 18,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#E0E7FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    emptyTitle: {
      fontSize: isTabletOrDesktop ? 26 : 22,
      fontWeight: '800',
      color: colors.textPrimary,
      letterSpacing: -0.3,
      textAlign: 'center',
      marginBottom: 8,
    },
    emptySubtitle: {
      fontSize: 14.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 21,
      maxWidth: 520,
      marginBottom: 14,
    },
    emptyContextPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#C7D2FE',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      maxWidth: '90%',
    },
    emptyContextText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#C7D2FE' : COLORS.primaryDark,
      flexShrink: 1,
    },
    attachHintPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    attachHintText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    cardsGrid: {
      flexDirection: isTabletOrDesktop ? 'row' : 'column',
      flexWrap: isTabletOrDesktop ? 'wrap' : 'nowrap',
      gap: 10,
      justifyContent: 'space-between',
    },
    cardItem: {
      width: isTabletOrDesktop ? '48.8%' : '100%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    cardIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTextWrap: {
      flex: 1,
      minWidth: 0,
    },
    cardHeading: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    cardDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    composerOuter: {
      backgroundColor: colors.background,
      paddingHorizontal: 12,
      paddingTop: 6,
      paddingBottom: Platform.OS === 'web' ? 12 : 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    composerInner: {
      width: '100%',
      maxWidth: 840,
      alignSelf: 'center',
    },
    composerShell: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      backgroundColor: colors.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 8,
      paddingVertical: 6,
      gap: 6,
    },
    attachBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      alignItems: 'center',
      justifyContent: 'center',
    },
    composerInput: {
      flex: 1,
      minHeight: 38,
      maxHeight: 120,
      paddingHorizontal: 6,
      paddingTop: Platform.OS === 'ios' ? 9 : 8,
      paddingBottom: Platform.OS === 'ios' ? 9 : 8,
      fontSize: 14.5,
      color: colors.textPrimary,
      lineHeight: 20,
      ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
    },
    sendBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendBtnActive: {
      backgroundColor: COLORS.primary,
    },
    sendBtnDisabled: {
      backgroundColor: isDark ? '#334155' : '#CBD5E1',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 460,
      maxHeight: '80%',
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    modalSubtitle: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 18,
      marginBottom: 14,
    },
    modalErrorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
      padding: 10,
      borderRadius: 10,
      marginBottom: 12,
    },
    modalErrorText: {
      fontSize: 12,
      fontWeight: '600',
      color: isDark ? '#FCA5A5' : '#DC2626',
      flex: 1,
    },
    uploadPdfBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: COLORS.primary,
      borderRadius: 12,
      paddingVertical: 11,
      marginBottom: 14,
    },
    uploadPdfBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    docListScroll: {
      maxHeight: 280,
    },
    docOptionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      marginBottom: 8,
      gap: 10,
    },
    docOptionRowActive: {
      borderColor: COLORS.primary,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
    },
    docOptionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
      minWidth: 0,
    },
    docOptionTitle: {
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    docOptionMeta: {
      fontSize: 11.5,
      color: colors.textSecondary,
      marginTop: 1,
    },
  });

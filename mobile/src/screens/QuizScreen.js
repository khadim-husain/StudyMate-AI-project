import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { CircularScoreRing } from '../components/CircularScoreRing';
import { formatDocumentTitle } from '../utils/formatters';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const formatElapsed = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const getScorePalette = (percentage) => {
  if (percentage >= 80) {
    return {
      ring: COLORS.success,
      badgeBg: '#ECFDF5',
      badgeText: '#059669',
      title: 'Excellent Mastery!',
      subtitle: 'Strong command of the core concepts in this topic.',
    };
  }
  if (percentage >= 60) {
    return {
      ring: COLORS.primary,
      badgeBg: '#EEF2FF',
      badgeText: COLORS.primary,
      title: 'Solid Progress!',
      subtitle: 'Good understanding — review any missed items to lock in 100%.',
    };
  }
  if (percentage >= 40) {
    return {
      ring: COLORS.warning,
      badgeBg: '#FEF3C7',
      badgeText: '#D97706',
      title: 'Keep Practicing!',
      subtitle: 'You have a helpful start. Check the explanations below.',
    };
  }
  return {
    ring: COLORS.danger,
    badgeBg: '#FEE2E2',
    badgeText: '#DC2626',
    title: 'Needs Review',
    subtitle: 'Expand the answer explanations below and try a retake to boost accuracy.',
  };
};

const AnswerOptionCard = ({ label, idx, isSelected, onSelect, colors, isDark }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.985, duration: 75, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }),
    ]).start();
    onSelect(idx);
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.85}
        style={[
          optionStyles.card,
          {
            backgroundColor: isSelected
              ? isDark
                ? '#1E1B4B'
                : '#EEF2FF'
              : colors.surface,
            borderColor: isSelected ? COLORS.primary : colors.border,
          },
          isSelected && SHADOWS.subtle,
        ]}
      >
        <View
          style={[
            optionStyles.letterBadge,
            {
              backgroundColor: isSelected
                ? COLORS.primary
                : isDark
                  ? '#1E293B'
                  : '#F1F5F9',
              borderColor: isSelected ? COLORS.primary : colors.border,
            },
          ]}
        >
          {isSelected ? (
            <Ionicons name="checkmark" size={15} color={COLORS.textWhite} />
          ) : (
            <Text
              style={[
                optionStyles.letterText,
                { color: isDark ? '#CBD5E1' : COLORS.textSecondary },
              ]}
            >
              {OPTION_LETTERS[idx] || idx + 1}
            </Text>
          )}
        </View>

        <Text
          style={[
            optionStyles.optionLabel,
            {
              color: isSelected
                ? isDark
                  ? '#E0E7FF'
                  : '#312E81'
                : colors.textPrimary,
              fontWeight: isSelected ? '700' : '500',
            },
          ]}
        >
          {label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const optionStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 15,
  },
  letterBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  letterText: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionLabel: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
  },
});

const AnswerReviewCard = ({ item, index, expanded, onToggle, colors, isDark }) => {
  const isCorrect = Boolean(item.is_correct);
  const options = item.options || [];
  const hasSelection = item.selected_option !== undefined && item.selected_option !== null;
  const userLetter = hasSelection ? OPTION_LETTERS[item.selected_option] || '' : '';
  const correctLetter =
    item.correct_option !== undefined && item.correct_option !== null
      ? OPTION_LETTERS[item.correct_option] || ''
      : '';

  const userAnswerText = hasSelection
    ? `${userLetter ? `${userLetter}. ` : ''}${options[item.selected_option] ?? item.selected_option}`
    : 'Not answered';

  const correctAnswerText =
    item.correct_option !== undefined && item.correct_option !== null
      ? `${correctLetter ? `${correctLetter}. ` : ''}${options[item.correct_option] ?? item.correct_option}`
      : 'Unavailable';

  return (
    <View
      style={[
        reviewStyles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderLight,
          borderLeftColor: isCorrect ? COLORS.success : COLORS.danger,
        },
        SHADOWS.subtle,
      ]}
    >
      <TouchableOpacity
        onPress={onToggle}
        style={reviewStyles.headerTap}
        activeOpacity={0.8}
      >
        <View style={reviewStyles.headerTopRow}>
          <View style={reviewStyles.badgesLeft}>
            <View
              style={[
                reviewStyles.qNumBadge,
                { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
              ]}
            >
              <Text style={[reviewStyles.qNumText, { color: colors.textSecondary }]}>
                Q{index + 1}
              </Text>
            </View>
            <View
              style={[
                reviewStyles.statusPill,
                {
                  backgroundColor: isCorrect
                    ? isDark
                      ? 'rgba(16, 185, 129, 0.16)'
                      : '#ECFDF5'
                    : isDark
                      ? 'rgba(239, 68, 68, 0.16)'
                      : '#FEF2F2',
                },
              ]}
            >
              <Ionicons
                name={isCorrect ? 'checkmark-circle' : 'close-circle'}
                size={14}
                color={isCorrect ? COLORS.success : COLORS.danger}
              />
              <Text
                style={[
                  reviewStyles.statusText,
                  { color: isCorrect ? COLORS.success : COLORS.danger },
                ]}
              >
                {isCorrect ? 'Correct' : 'Incorrect'}
              </Text>
            </View>
          </View>

          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.textMuted}
          />
        </View>

        <Text
          style={[reviewStyles.questionText, { color: colors.textPrimary }]}
          numberOfLines={expanded ? undefined : 2}
        >
          {item.question}
        </Text>
      </TouchableOpacity>

      {expanded ? (
        <View style={reviewStyles.expandedBody}>
          {/* User's Answer */}
          <View
            style={[
              reviewStyles.answerBox,
              {
                backgroundColor: isCorrect
                  ? isDark
                    ? 'rgba(16, 185, 129, 0.12)'
                    : '#F0FDF4'
                  : isDark
                    ? 'rgba(239, 68, 68, 0.12)'
                    : '#FEF2F2',
                borderColor: isCorrect
                  ? isDark
                    ? 'rgba(16, 185, 129, 0.35)'
                    : '#BBF7D0'
                  : isDark
                    ? 'rgba(239, 68, 68, 0.35)'
                    : '#FECACA',
              },
            ]}
          >
            <View style={reviewStyles.answerLabelRow}>
              <Ionicons
                name={isCorrect ? 'checkmark-circle-outline' : 'person-outline'}
                size={13}
                color={isCorrect ? COLORS.success : COLORS.danger}
              />
              <Text
                style={[
                  reviewStyles.answerLabel,
                  { color: isCorrect ? '#059669' : '#DC2626' },
                ]}
              >
                YOUR ANSWER
              </Text>
            </View>
            <Text
              style={[
                reviewStyles.answerValue,
                {
                  color: isCorrect
                    ? isDark
                      ? '#A7F3D0'
                      : '#065F46'
                    : isDark
                      ? '#FCA5A5'
                      : '#991B1B',
                },
              ]}
            >
              {userAnswerText}
            </Text>
          </View>

          {/* Correct Answer */}
          <View
            style={[
              reviewStyles.answerBox,
              {
                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
                borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0',
              },
            ]}
          >
            <View style={reviewStyles.answerLabelRow}>
              <Ionicons name="checkmark-done-circle-outline" size={13} color="#059669" />
              <Text style={[reviewStyles.answerLabel, { color: '#059669' }]}>
                CORRECT ANSWER
              </Text>
            </View>
            <Text
              style={[
                reviewStyles.answerValue,
                { color: isDark ? '#A7F3D0' : '#065F46' },
              ]}
            >
              {correctAnswerText}
            </Text>
          </View>

          {/* Explanation */}
          {item.explanation ? (
            <View
              style={[
                reviewStyles.explanationBox,
                {
                  backgroundColor: isDark ? colors.surfaceSubtle : '#F8FAFC',
                  borderColor: colors.borderLight,
                },
              ]}
            >
              <View style={reviewStyles.answerLabelRow}>
                <Ionicons
                  name="bulb-outline"
                  size={14}
                  color={isDark ? '#A5B4FC' : COLORS.primary}
                />
                <Text
                  style={[
                    reviewStyles.answerLabel,
                    { color: isDark ? '#A5B4FC' : COLORS.primary },
                  ]}
                >
                  EXPLANATION
                </Text>
              </View>
              <Text style={[reviewStyles.explanationText, { color: colors.textSecondary }]}>
                {item.explanation}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const reviewStyles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    marginBottom: 12,
    overflow: 'hidden',
  },
  headerTap: {
    padding: 15,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  badgesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qNumBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  qNumText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  questionText: {
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 21,
  },
  expandedBody: {
    paddingHorizontal: 15,
    paddingBottom: 15,
    gap: 8,
  },
  answerBox: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  answerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  answerLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  answerValue: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
  },
  explanationBox: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  explanationText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
});

export const QuizScreen = ({ route, navigation }) => {
  const { docId, docTitle: routeDocTitle, quizId } = route?.params || {};
  const {
    documents,
    refreshDashboardStats,
    refreshQuizzes,
    themeColors,
    isDark,
  } = useApp();

  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);

  const targetDoc = useMemo(
    () => documents.find((d) => d.id === docId) || documents[0] || null,
    [documents, docId]
  );

  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [attemptResult, setAttemptResult] = useState(null);
  const [attemptHistory, setAttemptHistory] = useState([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [expandedCards, setExpandedCards] = useState({});
  const [reviewFilter, setReviewFilter] = useState('all');

  const scrollViewRef = useRef(null);
  const reviewSectionYRef = useRef(0);
  const abortControllerRef = useRef(null);
  const loadedTargetKeyRef = useRef(null);

  const loadQuiz = useCallback(
    async (forceNew = false) => {
      const targetKey = `${quizId || 'gen'}:${docId || targetDoc?.id || 'general'}`;
      if (!forceNew && loadedTargetKeyRef.current === targetKey && quiz) {
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLoading(true);
      setLoadError(null);
      setSubmitError(null);

      try {
        const docForQuiz = documents.find((d) => d.id === docId) || targetDoc;
        const data = quizId
          ? await api.quizzes.getById(quizId)
          : await api.ai.getQuiz(
              docForQuiz?.id || null,
              formatDocumentTitle(routeDocTitle || docForQuiz?.title) || 'General Study',
              5,
              'medium',
              { signal: controller.signal }
            );
        if (controller.signal.aborted) return;

        if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
          throw new Error('No quiz questions could be generated for this material.');
        }

        loadedTargetKeyRef.current = targetKey;
        setQuiz(data);
        setCurrentIndex(0);
        setUserAnswers({});
        setIsSubmitted(false);
        setAttemptResult(null);
        setAttemptHistory([]);
        setElapsedSeconds(0);
      } catch (err) {
        if (err?.isCallerAborted || (err?.name === 'AbortError' && controller.signal.aborted)) {
          return;
        }
        setLoadError(
          err?.message || 'Unable to prepare quiz right now. Please check your connection.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    // Keep doc selection stable while avoid resetting quiz when documents refresh asynchronously
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quizId, docId]
  );

  useEffect(() => {
    loadQuiz(false);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadQuiz]);

  // Elapsed timer while actively taking the quiz
  useEffect(() => {
    if (loading || loadError || isSubmitted || !quiz) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [loading, loadError, isSubmitted, quiz]);

  const questions = quiz?.questions || [];
  const currentQ = questions[currentIndex] || null;
  const selectedOption = currentQ ? userAnswers[currentQ.id] : undefined;
  const answeredCount = questions.filter(
    (q) => userAnswers[q.id] !== undefined && userAnswers[q.id] !== null
  ).length;
  const progressPercent =
    questions.length > 0 ? Math.round(((currentIndex + 1) / questions.length) * 100) : 0;

  const docDisplayName = formatDocumentTitle(
    routeDocTitle || targetDoc?.title || ''
  );

  const quizDisplayTitle = formatDocumentTitle(quiz?.title || 'Study Quiz');

  const handleSelectOption = (optionIndex) => {
    if (isSubmitted || !currentQ) return;
    setUserAnswers((prev) => ({
      ...prev,
      [currentQ.id]: optionIndex,
    }));
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setShowConfirmModal(true);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const initializeReviewExpansion = (results) => {
    const nextExpanded = {};
    let hasIncorrect = false;
    (results || []).forEach((item, idx) => {
      if (!item.is_correct) {
        nextExpanded[item.question_id || idx] = true;
        hasIncorrect = true;
      }
    });
    if (!hasIncorrect && results?.length > 0) {
      nextExpanded[results[0].question_id || 0] = true;
    }
    setExpandedCards(nextExpanded);
    setReviewFilter('all');
  };

  const handleSubmit = async () => {
    setShowConfirmModal(false);
    setIsSubmitting(true);
    setSubmitError(null);

    const sanitizedAnswers = {};
    questions.forEach((q) => {
      const val = userAnswers[q.id];
      if (typeof val === 'number' && Number.isInteger(val)) {
        sanitizedAnswers[q.id] = val;
      }
    });

    try {
      if (quiz?.id) {
        const attempt = await api.quizzes.submit(quiz.id, sanitizedAnswers);
        if (attempt) {
          setAttemptResult(attempt);
          initializeReviewExpansion(attempt.results);
          setIsSubmitted(true);
          api.quizzes
            .getAttempts(quiz.id)
            .then((history) => {
              if (Array.isArray(history)) setAttemptHistory(history);
            })
            .catch(() => {});
          if (refreshDashboardStats) refreshDashboardStats();
          if (refreshQuizzes) refreshQuizzes();
          return;
        }
      }

      // Only score locally if correctAnswerIndex was explicitly provided in offline mock payload
      const hasLocalAnswers = questions.every((q) => typeof q.correctAnswerIndex === 'number');
      if (!hasLocalAnswers) {
        throw new Error('Could not submit quiz to server for grading. Please retry.');
      }

      let score = 0;
      const results = questions.map((q) => {
        const sel = sanitizedAnswers[q.id];
        const correct = sel === q.correctAnswerIndex;
        if (correct) score += 1;
        return {
          question_id: q.id,
          question: q.question,
          options: q.options,
          selected_option: sel ?? null,
          correct_option: q.correctAnswerIndex,
          is_correct: correct,
          explanation: q.explanation,
        };
      });

      const localResult = {
        score,
        total_questions: questions.length,
        percentage: questions.length > 0 ? Math.round((score / questions.length) * 100) : 0,
        results,
      };
      setAttemptResult(localResult);
      initializeReviewExpansion(results);
      setIsSubmitted(true);
      if (refreshDashboardStats) refreshDashboardStats();
    } catch (err) {
      setSubmitError(err?.message || 'Failed to submit quiz. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetakeQuiz = () => {
    setIsSubmitted(false);
    setAttemptResult(null);
    setCurrentIndex(0);
    setUserAnswers({});
    setElapsedSeconds(0);
    setExpandedCards({});
    setSubmitError(null);
  };

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_HOME });
    }
  };

  const handleGoToDashboard = () => {
    navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_HOME });
  };

  const handleJumpToReview = () => {
    if (attemptResult?.results) {
      const next = {};
      attemptResult.results.forEach((r, idx) => {
        next[r.question_id || idx] = true;
      });
      setExpandedCards(next);
      setReviewFilter('all');
    }
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, reviewSectionYRef.current - 12),
      animated: true,
    });
  };

  // Loading View
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={handleBack} style={styles.headerIconBtn}>
            <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Practice Quiz</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.centeredWrap}>
          <View style={[styles.loadingCard, SHADOWS.subtle]}>
            <View style={styles.loadingIconCircle}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
            <Text style={styles.loadingTitle}>Preparing Your Quiz...</Text>
            <Text style={styles.loadingSub}>
              {docDisplayName
                ? `Generating questions from ${docDisplayName}`
                : 'Building practice questions and explanations'}
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Error View
  if (loadError) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={handleBack} style={styles.headerIconBtn}>
            <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Practice Quiz</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.centeredWrap}>
          <View style={[styles.errorCard, SHADOWS.subtle]}>
            <View style={styles.errorIconCircle}>
              <Ionicons name="alert-circle-outline" size={28} color={COLORS.danger} />
            </View>
            <Text style={styles.errorTitle}>Could Not Start Quiz</Text>
            <Text style={styles.errorBody}>{loadError}</Text>
            <View style={styles.errorActionsRow}>
              <TouchableOpacity
                style={styles.retryPrimaryBtn}
                onPress={() => loadQuiz(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="refresh" size={16} color={COLORS.textWhite} />
                <Text style={styles.retryPrimaryText}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.backSecondaryBtn}
                onPress={handleGoToDashboard}
                activeOpacity={0.85}
              >
                <Text style={styles.backSecondaryText}>Dashboard</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Results & Answer Review View
  if (isSubmitted && attemptResult) {
    const resultsList = attemptResult.results || [];
    const totalQ = attemptResult.total_questions || resultsList.length || questions.length;
    const correctCount = attemptResult.score ?? 0;
    const incorrectCount = Math.max(0, totalQ - correctCount);
    const pct = attemptResult.percentage ?? (totalQ > 0 ? Math.round((correctCount / totalQ) * 100) : 0);
    const palette = getScorePalette(pct);

    const filteredResults = resultsList.filter((item) => {
      if (reviewFilter === 'correct') return item.is_correct;
      if (reviewFilter === 'incorrect') return !item.is_correct;
      return true;
    });

    const allExpanded =
      filteredResults.length > 0 &&
      filteredResults.every((r, idx) => Boolean(expandedCards[r.question_id || idx]));

    const toggleExpandAll = () => {
      const next = { ...expandedCards };
      const targetVal = !allExpanded;
      filteredResults.forEach((r, idx) => {
        next[r.question_id || idx] = targetVal;
      });
      setExpandedCards(next);
    };

    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={handleBack} style={styles.headerIconBtn}>
            <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Quiz Results</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {quizDisplayTitle}
            </Text>
          </View>
          <TouchableOpacity onPress={handleGoToDashboard} style={styles.headerIconBtn}>
            <Ionicons name="close" size={21} color={themeColors.textPrimary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.pageMaxContainer}>
            {/* Hero Score Presentation Card */}
            <View style={[styles.resultHeroCard, SHADOWS.subtle]}>
              <View style={styles.heroTopBadges}>
                <View style={[styles.completedBadge, { backgroundColor: palette.badgeBg }]}>
                  <Ionicons name="trophy-outline" size={14} color={palette.badgeText} />
                  <Text style={[styles.completedBadgeText, { color: palette.badgeText }]}>
                    Quiz Completed!
                  </Text>
                </View>

                <View style={styles.timePill}>
                  <Ionicons name="time-outline" size={13} color={themeColors.textSecondary} />
                  <Text style={styles.timePillText}>{formatElapsed(elapsedSeconds)}</Text>
                </View>
              </View>

              <View style={styles.heroBodyRow}>
                <CircularScoreRing
                  percentage={pct}
                  size={112}
                  strokeWidth={10}
                  activeColor={palette.ring}
                  trackColor={isDark ? '#334155' : '#E2E8F0'}
                  textColor={themeColors.textPrimary}
                  labelColor={themeColors.textSecondary}
                />

                <View style={styles.heroScoreCol}>
                  <Text style={styles.heroHeadline}>{palette.title}</Text>
                  <Text style={styles.heroFraction}>
                    {correctCount} / {totalQ} Correct
                  </Text>
                  <Text style={styles.heroPercentLine}>{pct}% Score</Text>
                  <View style={styles.heroBarTrack}>
                    <View
                      style={[
                        styles.heroBarFill,
                        {
                          width: `${Math.min(100, Math.max(0, pct))}%`,
                          backgroundColor: palette.ring,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
            </View>

            {/* Performance Breakdown Card */}
            <View style={[styles.perfSummaryCard, SHADOWS.subtle]}>
              <View style={styles.perfMetricsRow}>
                <View
                  style={[
                    styles.perfTile,
                    {
                      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ECFDF5',
                      borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#BBF7D0',
                    },
                  ]}
                >
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                  <Text style={[styles.perfValue, { color: COLORS.success }]}>{correctCount}</Text>
                  <Text style={styles.perfLabel}>Correct</Text>
                </View>

                <View
                  style={[
                    styles.perfTile,
                    {
                      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : '#FEF2F2',
                      borderColor: isDark ? 'rgba(239, 68, 68, 0.3)' : '#FECACA',
                    },
                  ]}
                >
                  <Ionicons name="close-circle" size={18} color={COLORS.danger} />
                  <Text style={[styles.perfValue, { color: COLORS.danger }]}>{incorrectCount}</Text>
                  <Text style={styles.perfLabel}>Incorrect</Text>
                </View>

                <View
                  style={[
                    styles.perfTile,
                    {
                      backgroundColor: isDark ? 'rgba(91, 77, 255, 0.18)' : '#EEF2FF',
                      borderColor: isDark ? 'rgba(91, 77, 255, 0.35)' : '#C7D2FE',
                    },
                  ]}
                >
                  <Ionicons name="analytics" size={18} color={COLORS.primary} />
                  <Text style={[styles.perfValue, { color: COLORS.primary }]}>{pct}%</Text>
                  <Text style={styles.perfLabel}>Accuracy</Text>
                </View>
              </View>

              <Text style={styles.perfMessage}>{palette.subtitle}</Text>

              {attemptHistory.length > 1 ? (
                <View style={styles.historyStrip}>
                  <Ionicons name="time-outline" size={14} color={themeColors.textSecondary} />
                  <Text style={styles.historyText}>
                    Attempt #{attemptHistory.length} • Previous scores:{' '}
                    {attemptHistory
                      .slice(1, 4)
                      .map((h) => `${h.percentage}%`)
                      .join(', ')}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Primary Result Action Buttons */}
            <View style={styles.resultActionsGrid}>
              <TouchableOpacity
                style={styles.primaryResultBtn}
                onPress={handleRetakeQuiz}
                activeOpacity={0.85}
              >
                <Ionicons name="refresh" size={18} color={COLORS.textWhite} />
                <Text style={styles.primaryResultBtnText}>Retake Quiz</Text>
              </TouchableOpacity>

              <View style={styles.secondaryResultRow}>
                <TouchableOpacity
                  style={styles.secondaryOutlineBtn}
                  onPress={handleJumpToReview}
                  activeOpacity={0.85}
                >
                  <Ionicons name="reader-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.secondaryOutlineText} numberOfLines={1}>Review Answers</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.neutralBackBtn}
                  onPress={handleGoToDashboard}
                  activeOpacity={0.85}
                >
                  <Ionicons name="home-outline" size={16} color={themeColors.textPrimary} />
                  <Text style={styles.neutralBackText} numberOfLines={1}>Dashboard</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Expandable Answer Review Section */}
            {resultsList.length > 0 ? (
              <View
                style={styles.reviewSection}
                onLayout={(e) => {
                  reviewSectionYRef.current = e.nativeEvent.layout.y;
                }}
              >
                <View style={styles.reviewHeaderRow}>
                  <Text style={styles.reviewSectionTitle}>Answer Review</Text>
                  <TouchableOpacity onPress={toggleExpandAll} style={styles.expandAllBtn}>
                    <Text style={styles.expandAllText}>
                      {allExpanded ? 'Collapse All' : 'Expand All'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.filterPillsRow}>
                  {[
                    { key: 'all', label: `All (${resultsList.length})` },
                    { key: 'incorrect', label: `Incorrect (${incorrectCount})` },
                    { key: 'correct', label: `Correct (${correctCount})` },
                  ].map((f) => {
                    const active = reviewFilter === f.key;
                    return (
                      <TouchableOpacity
                        key={f.key}
                        onPress={() => setReviewFilter(f.key)}
                        style={[styles.filterPill, active && styles.filterPillActive]}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            active && styles.filterPillTextActive,
                          ]}
                        >
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {filteredResults.map((res) => {
                  const originalIdx = resultsList.findIndex((x) => x === res);
                  const cardKey = res.question_id || originalIdx;
                  return (
                    <AnswerReviewCard
                      key={cardKey}
                      item={res}
                      index={originalIdx >= 0 ? originalIdx : 0}
                      expanded={Boolean(expandedCards[cardKey])}
                      onToggle={() =>
                        setExpandedCards((prev) => ({
                          ...prev,
                          [cardKey]: !prev[cardKey],
                        }))
                      }
                      colors={themeColors}
                      isDark={isDark}
                    />
                  );
                })}
              </View>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Quiz Taking View
  const difficultyLabel = quiz?.difficulty
    ? quiz.difficulty.charAt(0).toUpperCase() + quiz.difficulty.slice(1)
    : 'Medium';

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerIconBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {quizDisplayTitle}
          </Text>
          {docDisplayName ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {docDisplayName}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          onPress={handleGoToDashboard}
          style={styles.headerIconBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="close" size={21} color={themeColors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageMaxContainer}>
          {/* Progress & Metadata Card */}
          <View style={[styles.progressCard, SHADOWS.subtle]}>
            <View style={styles.metaPillsRow}>
              <View style={styles.metaBadge}>
                <Ionicons name="layers-outline" size={13} color={themeColors.textSecondary} />
                <Text style={styles.metaBadgeText}>{questions.length} Questions</Text>
              </View>
              <View style={styles.metaBadge}>
                <Ionicons name="speedometer-outline" size={13} color={COLORS.primary} />
                <Text style={[styles.metaBadgeText, { color: COLORS.primary }]}>
                  {difficultyLabel}
                </Text>
              </View>
              <View style={styles.metaBadge}>
                <Ionicons name="time-outline" size={13} color={themeColors.textSecondary} />
                <Text style={styles.metaBadgeText}>{formatElapsed(elapsedSeconds)}</Text>
              </View>
            </View>

            <View style={styles.progressHeaderRow}>
              <Text style={styles.questionCounterText}>
                Question {currentIndex + 1} of {questions.length}
              </Text>
              <Text style={styles.answeredCounterText}>
                {answeredCount} of {questions.length} answered
              </Text>
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
            </View>

            {/* Quick Question Jump Steps */}
            <View style={styles.stepDotsRow}>
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = userAnswers[q.id] !== undefined && userAnswers[q.id] !== null;
                return (
                  <TouchableOpacity
                    key={q.id || idx}
                    onPress={() => setCurrentIndex(idx)}
                    style={[
                      styles.stepDot,
                      isAnswered && styles.stepDotAnswered,
                      isCurrent && styles.stepDotCurrent,
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.stepDotText,
                        isAnswered && styles.stepDotTextAnswered,
                        isCurrent && styles.stepDotTextCurrent,
                      ]}
                    >
                      {idx + 1}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {submitError ? (
            <View style={styles.submitErrorBanner}>
              <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
              <Text style={styles.submitErrorText}>{submitError}</Text>
            </View>
          ) : null}

          {/* Question Card */}
          <View style={[styles.questionCard, SHADOWS.subtle]}>
            <View style={styles.qBadge}>
              <Text style={styles.qBadgeText}>Question {currentIndex + 1}</Text>
            </View>
            <Text style={styles.questionText}>{currentQ?.question}</Text>
          </View>

          {/* Answer Options */}
          <View style={styles.optionsContainer}>
            {(currentQ?.options || []).map((opt, idx) => (
              <AnswerOptionCard
                key={`${currentQ?.id || currentIndex}_${idx}`}
                label={opt}
                idx={idx}
                isSelected={selectedOption === idx}
                onSelect={handleSelectOption}
                colors={themeColors}
                isDark={isDark}
              />
            ))}
          </View>

          <Text style={styles.gradeHintText}>
            Answers and explanations are revealed after you submit the quiz.
          </Text>
        </View>
      </ScrollView>

      {/* Bottom Navigation Bar */}
      <View style={styles.bottomBarWrapper}>
        <View style={styles.bottomBar}>
          <TouchableOpacity
            onPress={handlePrevious}
            disabled={currentIndex === 0}
            style={[styles.navBtn, styles.prevBtn, currentIndex === 0 && styles.btnDisabled]}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={17} color={themeColors.textPrimary} />
            <Text style={styles.prevBtnText}>Previous</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleNext}
            disabled={isSubmitting}
            style={[styles.navBtn, styles.nextBtn, isSubmitting && styles.btnDisabled]}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={COLORS.textWhite} />
            ) : (
              <>
                <Text style={styles.nextBtnText}>
                  {currentIndex === questions.length - 1 ? 'Submit Quiz' : 'Next'}
                </Text>
                <Ionicons
                  name={
                    currentIndex === questions.length - 1
                      ? 'checkmark-done-outline'
                      : 'arrow-forward'
                  }
                  size={17}
                  color={COLORS.textWhite}
                />
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Completion Confirmation Modal */}
      <Modal
        visible={showConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowConfirmModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, SHADOWS.medium]}>
            <View style={styles.modalIconCircle}>
              <Ionicons name="checkmark-done-circle" size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.modalTitle}>Submit Your Quiz?</Text>
            <Text style={styles.modalBody}>
              You answered {answeredCount} of {questions.length} questions.
            </Text>

            {answeredCount < questions.length ? (
              <View style={styles.modalWarnBox}>
                <Ionicons name="alert-circle-outline" size={16} color="#D97706" />
                <Text style={styles.modalWarnText}>
                  {questions.length - answeredCount}{' '}
                  {questions.length - answeredCount === 1 ? 'question is' : 'questions are'} still
                  unanswered.
                </Text>
              </View>
            ) : null}

            <View style={styles.modalButtonsCol}>
              <TouchableOpacity
                style={styles.modalPrimaryBtn}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                <Text style={styles.modalPrimaryText}>Submit &amp; See Results</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSecondaryBtn}
                onPress={() => {
                  setShowConfirmModal(false);
                  const firstUnanswered = questions.findIndex(
                    (q) => userAnswers[q.id] === undefined || userAnswers[q.id] === null
                  );
                  if (firstUnanswered >= 0) {
                    setCurrentIndex(firstUnanswered);
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSecondaryText}>
                  {answeredCount < questions.length ? 'Review Unanswered' : 'Review Questions'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topBar: {
      height: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderLight,
    },
    headerIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: 10,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    headerSubtitle: {
      fontSize: 11.5,
      color: colors.textSecondary,
      fontWeight: '500',
      marginTop: 1,
    },
    headerSpacer: {
      width: 38,
    },
    centeredWrap: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20,
    },
    loadingCard: {
      width: '100%',
      maxWidth: 440,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 28,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    loadingIconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    loadingTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    loadingSub: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
    },
    errorCard: {
      width: '100%',
      maxWidth: 460,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 26,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA',
    },
    errorIconCircle: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.16)' : '#FEE2E2',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    errorTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    errorBody: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 20,
    },
    errorActionsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    retryPrimaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 12,
    },
    retryPrimaryText: {
      color: COLORS.textWhite,
      fontSize: 13.5,
      fontWeight: '700',
    },
    backSecondaryBtn: {
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    backSecondaryText: {
      color: colors.textPrimary,
      fontSize: 13.5,
      fontWeight: '600',
    },
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 32,
    },
    pageMaxContainer: {
      width: '100%',
      maxWidth: 760,
      alignSelf: 'center',
    },
    progressCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 14,
    },
    metaPillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 12,
    },
    metaBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surfaceSubtle,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
    },
    metaBadgeText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    progressHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    questionCounterText: {
      fontSize: 13.5,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    answeredCounterText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: isDark ? '#334155' : '#E2E8F0',
      overflow: 'hidden',
      marginBottom: 12,
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: COLORS.primary,
    },
    stepDotsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    stepDot: {
      minWidth: 28,
      height: 28,
      paddingHorizontal: 6,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepDotAnswered: {
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderColor: isDark ? '#4F46E5' : '#C7D2FE',
    },
    stepDotCurrent: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    stepDotText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    stepDotTextAnswered: {
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    stepDotTextCurrent: {
      color: COLORS.textWhite,
    },
    submitErrorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : '#FEF2F2',
      borderWidth: 1,
      borderColor: '#FCA5A5',
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 12,
    },
    submitErrorText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.danger,
    },
    questionCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 16,
    },
    qBadge: {
      alignSelf: 'flex-start',
      backgroundColor: isDark ? '#1E1B4B' : '#EDE9FE',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      marginBottom: 10,
    },
    qBadgeText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: isDark ? '#A5B4FC' : COLORS.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    questionText: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 25,
    },
    optionsContainer: {
      gap: 11,
      marginBottom: 14,
    },
    gradeHintText: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },
    bottomBarWrapper: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
      paddingHorizontal: 18,
      paddingVertical: 12,
    },
    bottomBar: {
      width: '100%',
      maxWidth: 760,
      alignSelf: 'center',
      flexDirection: 'row',
      gap: 12,
    },
    navBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 48,
      borderRadius: 14,
    },
    prevBtn: {
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    prevBtnText: {
      fontSize: 14.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    nextBtn: {
      backgroundColor: COLORS.primary,
    },
    nextBtnText: {
      fontSize: 14.5,
      fontWeight: '700',
      color: COLORS.textWhite,
    },
    btnDisabled: {
      opacity: 0.4,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    modalIconCircle: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    modalBody: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: 14,
    },
    modalWarnBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: '#FEF3C7',
      borderWidth: 1,
      borderColor: '#FDE68A',
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 16,
      width: '100%',
    },
    modalWarnText: {
      flex: 1,
      fontSize: 12.5,
      fontWeight: '600',
      color: '#92400E',
    },
    modalButtonsCol: {
      width: '100%',
      gap: 10,
    },
    modalPrimaryBtn: {
      backgroundColor: COLORS.primary,
      height: 48,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalPrimaryText: {
      color: COLORS.textWhite,
      fontSize: 14.5,
      fontWeight: '700',
    },
    modalSecondaryBtn: {
      height: 46,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    modalSecondaryText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
    },

    // Results Screen Styles
    resultHeroCard: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 14,
    },
    heroTopBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 18,
    },
    completedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
    },
    completedBadgeText: {
      fontSize: 12.5,
      fontWeight: '800',
    },
    timePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceSubtle,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
    },
    timePillText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    heroBodyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 20,
    },
    heroScoreCol: {
      flex: 1,
      minWidth: 0,
    },
    heroHeadline: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 4,
    },
    heroFraction: {
      fontSize: 15,
      fontWeight: '700',
      color: COLORS.primary,
      marginBottom: 2,
    },
    heroPercentLine: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 10,
    },
    heroBarTrack: {
      height: 8,
      borderRadius: 999,
      backgroundColor: isDark ? '#334155' : '#E2E8F0',
      overflow: 'hidden',
    },
    heroBarFill: {
      height: '100%',
      borderRadius: 999,
    },
    perfSummaryCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 14,
    },
    perfMetricsRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 12,
    },
    perfTile: {
      flex: 1,
      borderRadius: 14,
      borderWidth: 1,
      paddingVertical: 12,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    perfValue: {
      fontSize: 20,
      fontWeight: '800',
      marginTop: 4,
    },
    perfLabel: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textSecondary,
      marginTop: 2,
    },
    perfMessage: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
      textAlign: 'center',
      fontWeight: '500',
    },
    historyStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
    },
    historyText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    resultActionsGrid: {
      gap: 10,
      marginBottom: 22,
    },
    primaryResultBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: COLORS.primary,
      height: 50,
      borderRadius: 14,
    },
    primaryResultBtnText: {
      color: COLORS.textWhite,
      fontSize: 15,
      fontWeight: '700',
    },
    secondaryResultRow: {
      flexDirection: 'row',
      gap: 10,
    },
    secondaryOutlineBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 46,
      borderRadius: 13,
      borderWidth: 1.5,
      borderColor: COLORS.primary,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
    },
    secondaryOutlineText: {
      color: isDark ? '#A5B4FC' : COLORS.primary,
      fontSize: 13.5,
      fontWeight: '700',
    },
    neutralBackBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 46,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    neutralBackText: {
      color: colors.textPrimary,
      fontSize: 13.5,
      fontWeight: '600',
    },
    reviewSection: {
      marginTop: 2,
    },
    reviewHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    reviewSectionTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    expandAllBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
    },
    expandAllText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    filterPillsRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 14,
    },
    filterPill: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    filterPillActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    filterPillText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterPillTextActive: {
      color: COLORS.textWhite,
      fontWeight: '700',
    },
  });

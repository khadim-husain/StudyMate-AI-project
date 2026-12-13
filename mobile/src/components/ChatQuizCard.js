import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES } from '../constants/theme';
import { useTheme } from '../context/AppContext';
import { MarkdownRenderer } from './MarkdownRenderer';
import { copyToClipboard, formatDocumentTitle } from '../utils/formatters';

const cleanMarkdownDecorations = (text) => {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim();
};

const extractInlineSource = (text) => {
  if (!text) return { body: '', sourceLabel: '' };
  const match = text.match(/\[Source\s+(\d+):\s*([^,\]]+)(?:,\s*([^\]]+))?\]/i);
  if (!match) return { body: text.trim(), sourceLabel: '' };
  const docName = formatDocumentTitle(match[2].trim());
  const page = match[3] ? match[3].trim() : '';
  const body = text.replace(match[0], '').trim();
  const sourceLabel = page ? `${docName} (${page})` : docName;
  return { body, sourceLabel };
};

/**
 * Parses Gemini/RAG quiz markdown (both short-answer + Answer Key and MCQ formats)
 * into structured UI data. Returns null for regular non-quiz messages.
 */
export const parseQuizFromMarkdown = (rawText) => {
  if (!rawText || typeof rawText !== 'string') return null;

  const text = rawText.replace(/\r\n/g, '\n').trim();
  const hasQuizMarker =
    /\b(?:quiz|practice questions|answer key)\b/i.test(text) ||
    /\*{0,2}question\s*1\b/i.test(text);
  if (!hasQuizMarker) return null;

  // Split around Answer Key section if present
  const answerKeySplit = text.split(/\n*(?:#{1,4}\s*)?\*{0,2}answer\s*key\*{0,2}:?\s*\n+/i);
  const questionsSection = answerKeySplit[0] || text;
  const answersSection = answerKeySplit.length > 1 ? answerKeySplit.slice(1).join('\n') : '';

  const lines = questionsSection.split('\n');
  let title = 'Practice Quiz';
  const introLines = [];
  const questions = [];
  let currentQuestion = null;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || /^(-{3,}|\*{3,})$/.test(rawLine)) continue;

    // Heading like ### **Quiz** or ## **Practice Quiz: Topic**
    const headingMatch = rawLine.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const cleanedHeading = cleanMarkdownDecorations(headingMatch[1]);
      if (/quiz/i.test(cleanedHeading) && questions.length === 0) {
        title = cleanedHeading === 'Quiz' ? 'Practice Quiz' : cleanedHeading;
      }
      continue;
    }

    // Question pattern: **Question 1:** ... OR 1. **Question...** OR Q1: ...
    const qMatch =
      rawLine.match(/^(?:\*{0,2})(?:Question|Q)\s*(\d+)\s*[:.)-]?\*{0,2}\s*[:.-]?\s*(.+)$/i) ||
      (answersSection && rawLine.match(/^(\d+)[.)]\s+(.+)$/));

    if (qMatch) {
      if (currentQuestion) {
        questions.push(currentQuestion);
      }
      currentQuestion = {
        number: parseInt(qMatch[1], 10),
        question: cleanMarkdownDecorations(qMatch[2]),
        options: [],
        answer: '',
        sourceLabel: '',
      };
      continue;
    }

    // Multiple-choice option: A) ..., - A. ..., **A)** ...
    const optMatch = currentQuestion
      ? rawLine.match(/^(?:[-*]\s*)?\*{0,2}([A-D])[.):]\*{0,2}\s+(.+)$/)
      : null;
    if (optMatch && currentQuestion) {
      currentQuestion.options.push({
        label: optMatch[1].toUpperCase(),
        text: cleanMarkdownDecorations(optMatch[2]),
      });
      continue;
    }

    // Inline answer under question: Answer: ...
    const inlineAnsMatch = currentQuestion
      ? rawLine.match(/^(?:\*{0,2})Answer\s*[:.]\*{0,2}\s*(.+)$/i)
      : null;
    if (inlineAnsMatch && currentQuestion) {
      const { body, sourceLabel } = extractInlineSource(cleanMarkdownDecorations(inlineAnsMatch[1]));
      currentQuestion.answer = body;
      if (sourceLabel) currentQuestion.sourceLabel = sourceLabel;
      continue;
    }

    if (currentQuestion) {
      // Continuation of question text
      currentQuestion.question = `${currentQuestion.question} ${cleanMarkdownDecorations(rawLine)}`.trim();
    } else if (!/^\*{0,2}quiz\*{0,2}$/i.test(cleanMarkdownDecorations(rawLine))) {
      introLines.push(cleanMarkdownDecorations(rawLine));
    }
  }

  if (currentQuestion) {
    questions.push(currentQuestion);
  }

  if (questions.length < 2) {
    return null;
  }

  // Parse answers section if present
  if (answersSection) {
    const ansLines = answersSection.split('\n');
    let lastAnsIdx = -1;

    ansLines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || /^(-{3,}|\*{3,})$/.test(trimmed)) return;

      const ansMatch = trimmed.match(/^(?:[-*]\s*)?(?:\*{0,2})(?:Question\s*|Q)?(\d+)\s*[.):-]\*{0,2}\s*(.+)$/i);
      if (ansMatch) {
        const qNum = parseInt(ansMatch[1], 10);
        const targetIdx = questions.findIndex((q) => q.number === qNum);
        const idx = targetIdx !== -1 ? targetIdx : qNum - 1;
        if (questions[idx]) {
          const { body, sourceLabel } = extractInlineSource(cleanMarkdownDecorations(ansMatch[2]));
          questions[idx].answer = body;
          if (sourceLabel) questions[idx].sourceLabel = sourceLabel;
          lastAnsIdx = idx;
        }
      } else if (lastAnsIdx !== -1 && questions[lastAnsIdx]) {
        const { body, sourceLabel } = extractInlineSource(cleanMarkdownDecorations(trimmed));
        questions[lastAnsIdx].answer = `${questions[lastAnsIdx].answer} ${body}`.trim();
        if (sourceLabel && !questions[lastAnsIdx].sourceLabel) {
          questions[lastAnsIdx].sourceLabel = sourceLabel;
        }
      }
    });
  }

  return {
    title,
    intro: introLines.join(' '),
    questions,
  };
};

export const ChatQuizCard = ({
  quizData,
  rawText,
  onRegenerate,
  onOpenInteractiveQuiz,
}) => {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);

  const [selectedOptions, setSelectedOptions] = useState({});
  const [revealedQuestions, setRevealedQuestions] = useState({});
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [copied, setCopied] = useState(false);

  const hasAnswers = quizData.questions.some((q) => Boolean(q.answer));

  const toggleRevealQuestion = (num) => {
    setRevealedQuestions((prev) => ({ ...prev, [num]: !prev[num] }));
  };

  const handleSelectOption = (qNum, label) => {
    setSelectedOptions((prev) => ({ ...prev, [qNum]: label }));
  };

  const handleCopyQuiz = async () => {
    const formatted = [
      quizData.title,
      quizData.intro,
      '',
      ...quizData.questions.map((q) => {
        const opts = q.options.map((o) => `  ${o.label}) ${o.text}`).join('\n');
        return `${q.number}. ${q.question}${opts ? `\n${opts}` : ''}`;
      }),
      '',
      ...(hasAnswers
        ? [
            'Answer Key:',
            ...quizData.questions
              .filter((q) => q.answer)
              .map((q) => `${q.number}. ${q.answer}`),
          ]
        : []),
    ]
      .filter(Boolean)
      .join('\n');

    const ok = await copyToClipboard(formatted || rawText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const isOptionCorrect = (q, optLabel) => {
    if (!q.answer) return null;
    const normAns = q.answer.trim().toUpperCase();
    return (
      normAns.startsWith(`${optLabel})`) ||
      normAns.startsWith(`${optLabel}.`) ||
      normAns.startsWith(`${optLabel}:`) ||
      normAns.startsWith(`(${optLabel})`) ||
      normAns === optLabel
    );
  };

  return (
    <View style={styles.wrapper}>
      {quizData.intro ? (
        <Text style={styles.introText}>{quizData.intro}</Text>
      ) : null}

      {/* Quiz Card Header */}
      <View style={styles.quizHeaderCard}>
        <View style={styles.quizHeaderLeft}>
          <View style={styles.quizIconBadge}>
            <Ionicons name="help-buoy-outline" size={18} color={COLORS.primary} />
          </View>
          <View style={styles.quizHeaderTextCol}>
            <Text style={styles.quizTitle}>{quizData.title}</Text>
            <Text style={styles.quizSubtitle}>
              Review each question below and check your understanding.
            </Text>
          </View>
        </View>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>
            {quizData.questions.length} Qs
          </Text>
        </View>
      </View>

      {/* Questions List */}
      <View style={styles.questionsList}>
        {quizData.questions.map((q) => {
          const isRevealed = Boolean(revealedQuestions[q.number]);
          const selectedOpt = selectedOptions[q.number];

          return (
            <View key={q.number} style={styles.questionCard}>
              <View style={styles.questionTopRow}>
                <View style={styles.qNumberBadge}>
                  <Text style={styles.qNumberText}>Q{q.number}</Text>
                </View>
                <View style={styles.qBodyCol}>
                  <MarkdownRenderer content={q.question} textStyle={styles.questionText} />
                </View>
              </View>

              {/* Interactive MCQ Options if present */}
              {q.options.length > 0 ? (
                <View style={styles.optionsGroup}>
                  {q.options.map((opt) => {
                    const isSelected = selectedOpt === opt.label;
                    const correctness = isSelected ? isOptionCorrect(q, opt.label) : null;

                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[
                          styles.optionItem,
                          isSelected && correctness === true && styles.optionCorrect,
                          isSelected && correctness === false && styles.optionWrong,
                          isSelected && correctness === null && styles.optionSelected,
                        ]}
                        onPress={() => handleSelectOption(q.number, opt.label)}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.optionLabel}>{opt.label}</Text>
                        <Text style={styles.optionText}>{opt.text}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              {/* Per-Question Answer Reveal */}
              {q.answer ? (
                <View style={styles.revealContainer}>
                  <TouchableOpacity
                    onPress={() => toggleRevealQuestion(q.number)}
                    style={styles.revealBtn}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name={isRevealed ? 'eye-off-outline' : 'eye-outline'}
                      size={14}
                      color={isDark ? '#A5B4FC' : COLORS.primary}
                    />
                    <Text style={styles.revealBtnText}>
                      {isRevealed ? 'Hide Answer' : 'Show Answer'}
                    </Text>
                  </TouchableOpacity>

                  {isRevealed ? (
                    <View style={styles.inlineAnswerBox}>
                      <Text selectable style={styles.inlineAnswerText}>
                        {q.answer}
                      </Text>
                      {q.sourceLabel ? (
                        <Text style={styles.inlineAnswerSource}>{q.sourceLabel}</Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Collapsible Full Answer Key */}
      {hasAnswers ? (
        <View style={styles.answerKeyCard}>
          <TouchableOpacity
            style={styles.answerKeyHeader}
            onPress={() => setShowAnswerKey((prev) => !prev)}
            activeOpacity={0.75}
          >
            <View style={styles.answerKeyTitleRow}>
              <Ionicons name="checkmark-done-circle-outline" size={17} color="#10B981" />
              <Text style={styles.answerKeyTitle}>Answer Key</Text>
            </View>
            <View style={styles.answerKeyToggle}>
              <Text style={styles.answerKeyToggleText}>
                {showAnswerKey ? 'Hide' : 'View All'}
              </Text>
              <Ionicons
                name={showAnswerKey ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.textSecondary}
              />
            </View>
          </TouchableOpacity>

          {showAnswerKey ? (
            <View style={styles.answerKeyBody}>
              {quizData.questions
                .filter((q) => q.answer)
                .map((q) => (
                  <View key={q.number} style={styles.answerRow}>
                    <Text style={styles.answerIndex}>{q.number}.</Text>
                    <View style={styles.answerContentCol}>
                      <Text selectable style={styles.answerText}>
                        {q.answer}
                      </Text>
                      {q.sourceLabel ? (
                        <Text style={styles.answerSource}>{q.sourceLabel}</Text>
                      ) : null}
                    </View>
                  </View>
                ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Quiz Quick Action Row */}
      <View style={styles.quizActionsRow}>
        <TouchableOpacity style={styles.quizActionChip} onPress={handleCopyQuiz} activeOpacity={0.75}>
          <Ionicons
            name={copied ? 'checkmark-outline' : 'copy-outline'}
            size={14}
            color={copied ? COLORS.success : colors.textSecondary}
          />
          <Text style={[styles.quizActionText, copied && { color: COLORS.success }]}>
            {copied ? 'Quiz Copied' : 'Copy Quiz'}
          </Text>
        </TouchableOpacity>

        {onRegenerate ? (
          <TouchableOpacity style={styles.quizActionChip} onPress={onRegenerate} activeOpacity={0.75}>
            <Ionicons name="refresh-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.quizActionText}>Regenerate</Text>
          </TouchableOpacity>
        ) : null}

        {onOpenInteractiveQuiz ? (
          <TouchableOpacity
            style={[styles.quizActionChip, styles.quizPrimaryChip]}
            onPress={onOpenInteractiveQuiz}
            activeOpacity={0.75}
          >
            <Ionicons name="play-outline" size={14} color={isDark ? '#A5B4FC' : COLORS.primary} />
            <Text style={[styles.quizActionText, { color: isDark ? '#A5B4FC' : COLORS.primary }]}>
              Interactive Mode
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    wrapper: {
      gap: 10,
    },
    introText: {
      fontSize: 14.5,
      lineHeight: 21,
      color: colors.textSecondary,
    },
    quizHeaderCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: isDark ? '#1E1B4B70' : '#F5F3FF',
      borderWidth: 1,
      borderColor: isDark ? '#3730A3' : '#DDD6FE',
      borderRadius: 12,
      padding: 12,
      gap: 10,
    },
    quizHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      gap: 10,
    },
    quizIconBadge: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: isDark ? '#2E1065' : '#EDE9FE',
      alignItems: 'center',
      justifyContent: 'center',
    },
    quizHeaderTextCol: {
      flex: 1,
    },
    quizTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    quizSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 1,
    },
    countPill: {
      backgroundColor: isDark ? '#2E1065' : '#FFFFFF',
      borderWidth: 1,
      borderColor: isDark ? '#4C1D95' : '#DDD6FE',
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    countPillText: {
      fontSize: 11,
      fontWeight: '800',
      color: isDark ? '#C4B5FD' : COLORS.primary,
    },
    questionsList: {
      gap: 8,
    },
    questionCard: {
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 8,
    },
    questionTopRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    qNumberBadge: {
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginTop: 2,
    },
    qNumberText: {
      fontSize: 12,
      fontWeight: '800',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    qBodyCol: {
      flex: 1,
    },
    questionText: {
      fontSize: 14.5,
      fontWeight: '600',
      lineHeight: 21,
    },
    optionsGroup: {
      gap: 6,
      marginTop: 2,
      paddingLeft: 2,
    },
    optionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 8,
      gap: 8,
    },
    optionSelected: {
      borderColor: COLORS.primary,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
    },
    optionCorrect: {
      borderColor: '#10B981',
      backgroundColor: isDark ? '#064E3B' : '#ECFDF5',
    },
    optionWrong: {
      borderColor: '#EF4444',
      backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
    },
    optionLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: isDark ? '#A5B4FC' : COLORS.primary,
      width: 18,
    },
    optionText: {
      fontSize: 13.5,
      color: colors.textPrimary,
      flex: 1,
      lineHeight: 19,
    },
    revealContainer: {
      gap: 6,
    },
    revealBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      paddingVertical: 3,
      paddingHorizontal: 2,
    },
    revealBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    inlineAnswerBox: {
      backgroundColor: isDark ? '#064E3B40' : '#ECFDF5',
      borderLeftWidth: 3,
      borderLeftColor: '#10B981',
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 8,
    },
    inlineAnswerText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textPrimary,
      lineHeight: 19,
    },
    inlineAnswerSource: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },
    answerKeyCard: {
      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      overflow: 'hidden',
    },
    answerKeyHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
    },
    answerKeyTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    answerKeyTitle: {
      fontSize: 13.5,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    answerKeyToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    answerKeyToggleText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    answerKeyBody: {
      padding: 12,
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    answerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    answerIndex: {
      fontSize: 13,
      fontWeight: '800',
      color: '#10B981',
      minWidth: 20,
    },
    answerContentCol: {
      flex: 1,
    },
    answerText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textPrimary,
      lineHeight: 19,
    },
    answerSource: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    quizActionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 2,
    },
    quizActionChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 9,
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      borderWidth: 1,
      borderColor: colors.border,
    },
    quizPrimaryChip: {
      borderColor: isDark ? '#3730A3' : '#DDD6FE',
      backgroundColor: isDark ? '#1E1B4B' : '#F5F3FF',
    },
    quizActionText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
  });

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES } from '../constants/theme';
import { useTheme } from '../context/AppContext';
import { copyToClipboard, formatDocumentTitle } from '../utils/formatters';

const GREEK_AND_MATH_MAP = {
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\epsilon': 'ε',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\mu': 'μ',
  '\\pi': 'π',
  '\\sigma': 'σ',
  '\\phi': 'φ',
  '\\omega': 'ω',
  '\\Delta': 'Δ',
  '\\Sigma': '∑',
  '\\Omega': 'Ω',
  '\\sum': '∑',
  '\\prod': '∏',
  '\\int': '∫',
  '\\sqrt': '√',
  '\\infty': '∞',
  '\\approx': '≈',
  '\\neq': '≠',
  '\\leq': '≤',
  '\\geq': '≥',
  '\\times': '×',
  '\\div': '÷',
  '\\cdot': '·',
  '\\pm': '±',
  '\\rightarrow': '→',
  '\\to': '→',
  '\\leftarrow': '←',
  '\\Rightarrow': '⇒',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\in': '∈',
  '\\subset': '⊂',
  '\\degree': '°',
};

const SUPERSCRIPTS = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ',
};

const SUBSCRIPTS = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  'i': 'ᵢ', 'n': 'ₙ', 'x': 'ₓ', 'a': 'ₐ', 'e': 'ₑ', 'k': 'ₖ',
};

const convertScript = (str, table) =>
  str
    .split('')
    .map((ch) => table[ch] || ch)
    .join('');

export const formatMathExpression = (raw) => {
  if (!raw) return '';
  let expr = raw.trim();
  expr = expr.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1)/($2)');
  expr = expr.replace(/\\sqrt\s*\{([^{}]+)\}/g, '√($1)');
  expr = expr.replace(/\\text\s*\{([^{}]+)\}/g, '$1');
  expr = expr.replace(/\\mathrm\s*\{([^{}]+)\}/g, '$1');
  expr = expr.replace(/\\left\s*([([{|.])/g, '$1');
  expr = expr.replace(/\\right\s*([)\]}|.])/g, '$1');

  Object.keys(GREEK_AND_MATH_MAP).forEach((cmd) => {
    expr = expr.split(cmd).join(GREEK_AND_MATH_MAP[cmd]);
  });

  expr = expr.replace(/\^\{([^{}]+)\}/g, (_, g) => convertScript(g, SUPERSCRIPTS));
  expr = expr.replace(/\^([0-9nix+-])/g, (_, ch) => SUPERSCRIPTS[ch] || `^${ch}`);
  expr = expr.replace(/_\{([^{}]+)\}/g, (_, g) => convertScript(g, SUBSCRIPTS));
  expr = expr.replace(/_([0-9inxake])/g, (_, ch) => SUBSCRIPTS[ch] || `_${ch}`);
  expr = expr.replace(/[{}]/g, '');
  return expr.replace(/\s+/g, ' ').trim();
};

const stripHeadingMarkdown = (raw) =>
  raw
    .replace(/^\s*\*\*(.+)\*\*\s*$/, '$1')
    .replace(/^\s*__(.+)__\s*$/, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();

const parseInlineSegments = (text) => {
  if (!text) return [];
  const pattern =
    /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\$[^$\n]+?\$|\\\([^)]+?\\\)|\[[^\]]+?\]\(https?:\/\/[^\s)]+\)|\[Source\s+\d+:[^\]]+\]|https?:\/\/[^\s<>\]]+|\*[^*\n]+?\*)/g;

  const segments = [];
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }

    const token = match[0];

    if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      segments.push({ type: 'bold', content: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ type: 'code', content: token.slice(1, -1) });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segments.push({ type: 'math', content: formatMathExpression(token.slice(1, -1)) });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ type: 'math', content: formatMathExpression(token.slice(2, -2)) });
    } else if (token.startsWith('[Source ')) {
      const srcMatch = token.match(/^\[Source\s+(\d+):\s*([^,\]]+)(?:,\s*([^\]]+))?\]$/i);
      if (srcMatch) {
        segments.push({
          type: 'citation',
          num: srcMatch[1],
          doc: formatDocumentTitle(srcMatch[2].trim()),
          page: srcMatch[3] ? srcMatch[3].trim() : '',
        });
      } else {
        segments.push({ type: 'text', content: token });
      }
    } else if (token.startsWith('[') && token.includes('](')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        segments.push({ type: 'link', label: linkMatch[1], url: linkMatch[2] });
      } else {
        segments.push({ type: 'text', content: token });
      }
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      const cleanUrl = token.replace(/[.,;!?)]+$/, '');
      const trailing = token.slice(cleanUrl.length);
      segments.push({ type: 'link', label: cleanUrl, url: cleanUrl });
      if (trailing) segments.push({ type: 'text', content: trailing });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ type: 'italic', content: token.slice(1, -1) });
    } else {
      segments.push({ type: 'text', content: token });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) });
  }

  return segments;
};

const isTableSeparator = (line) =>
  /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);

const splitTableRow = (line) => {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
};

export const parseBlocks = (markdown) => {
  if (!markdown || typeof markdown !== 'string') return [];
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    // Display math block $$ ... $$ or \[ ... \]
    if (trimmed.startsWith('$$') || trimmed.startsWith('\\[')) {
      const closeDelim = trimmed.startsWith('$$') ? '$$' : '\\]';
      const innerStart = trimmed.slice(2);
      if (innerStart.includes(closeDelim)) {
        const expr = innerStart.slice(0, innerStart.indexOf(closeDelim));
        blocks.push({ type: 'mathBlock', content: formatMathExpression(expr) });
        i += 1;
        continue;
      }
      const mathLines = [innerStart];
      i += 1;
      while (i < lines.length && !lines[i].includes(closeDelim)) {
        mathLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const last = lines[i];
        mathLines.push(last.slice(0, last.indexOf(closeDelim)));
        i += 1;
      }
      blocks.push({ type: 'mathBlock', content: formatMathExpression(mathLines.join(' ')) });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        content: stripHeadingMarkdown(headingMatch[2]),
      });
      i += 1;
      continue;
    }

    // Table (header row + separator row)
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('```')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', content: quoteLines.join('\n') });
      continue;
    }

    // Ordered or unordered list
    const bulletMatch = line.match(/^(\s*)([-*•])\s+(.+)$/);
    const orderedMatch = line.match(/^(\s*)(\d+)[.)]\s+(.+)$/);
    if (bulletMatch || orderedMatch) {
      const items = [];
      while (i < lines.length) {
        const currLine = lines[i];
        const bMatch = currLine.match(/^(\s*)([-*•])\s+(.+)$/);
        const oMatch = currLine.match(/^(\s*)(\d+)[.)]\s+(.+)$/);
        if (bMatch) {
          items.push({
            ordered: false,
            marker: '•',
            indent: Math.min(2, Math.floor(bMatch[1].length / 2)),
            content: bMatch[3],
          });
          i += 1;
        } else if (oMatch) {
          items.push({
            ordered: true,
            marker: `${oMatch[2]}.`,
            indent: Math.min(2, Math.floor(oMatch[1].length / 2)),
            content: oMatch[3],
          });
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // Standard paragraph (collect consecutive normal text lines)
    const paraLines = [];
    while (i < lines.length) {
      const curr = lines[i];
      const currTrim = curr.trim();
      if (
        !currTrim ||
        currTrim.startsWith('```') ||
        currTrim.startsWith('$$') ||
        currTrim.startsWith('\\[') ||
        currTrim.startsWith('>') ||
        /^(#{1,4})\s+/.test(currTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(currTrim) ||
        /^(\s*)([-*•])\s+/.test(curr) ||
        /^(\s*)(\d+)[.)]\s+/.test(curr) ||
        (currTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(currTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', content: paraLines.join(' ') });
    }
  }

  return blocks;
};

const CodeBlock = ({ lang, content, styles }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(content);
    if (ok || Platform.OS === 'web') {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <View style={styles.codeBlock}>
      <View style={styles.codeHeader}>
        <Text style={styles.codeLang}>{lang || 'code'}</Text>
        <TouchableOpacity onPress={handleCopy} style={styles.codeCopyBtn} activeOpacity={0.75}>
          <Ionicons
            name={copied ? 'checkmark-outline' : 'copy-outline'}
            size={13}
            color={copied ? COLORS.success : '#CBD5E1'}
          />
          <Text style={[styles.codeCopyText, copied && { color: COLORS.success }]}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Text selectable style={styles.codeText}>
          {content}
        </Text>
      </ScrollView>
    </View>
  );
};

export const MarkdownRenderer = ({ content, textStyle }) => {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const blocks = useMemo(() => parseBlocks(content), [content]);

  const renderInline = (text, baseStyle) => {
    const segments = parseInlineSegments(text);
    return (
      <Text selectable style={[styles.bodyText, baseStyle]}>
        {segments.map((seg, idx) => {
          if (seg.type === 'bold') {
            return (
              <Text key={idx} style={styles.boldText}>
                {seg.content}
              </Text>
            );
          }
          if (seg.type === 'italic') {
            return (
              <Text key={idx} style={styles.italicText}>
                {seg.content}
              </Text>
            );
          }
          if (seg.type === 'code') {
            return (
              <Text key={idx} style={styles.inlineCode}>
                {` ${seg.content} `}
              </Text>
            );
          }
          if (seg.type === 'math') {
            return (
              <Text key={idx} style={styles.inlineMath}>
                {seg.content}
              </Text>
            );
          }
          if (seg.type === 'link') {
            return (
              <Text
                key={idx}
                style={styles.linkText}
                onPress={() => Linking.openURL(seg.url).catch(() => {})}
              >
                {seg.label}
              </Text>
            );
          }
          if (seg.type === 'citation') {
            return (
              <Text key={idx} style={styles.inlineCitation}>
                {` [Source ${seg.num}${seg.page ? `, ${seg.page}` : ''}]`}
              </Text>
            );
          }
          return <Text key={idx}>{seg.content}</Text>;
        })}
      </Text>
    );
  };

  if (!blocks.length) {
    return null;
  }

  return (
    <View style={styles.root}>
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          const hStyle =
            block.level === 1
              ? styles.h1
              : block.level === 2
                ? styles.h2
                : styles.h3;
          return (
            <Text key={index} selectable style={hStyle}>
              {block.content}
            </Text>
          );
        }

        if (block.type === 'hr') {
          return <View key={index} style={styles.hr} />;
        }

        if (block.type === 'code') {
          return <CodeBlock key={index} lang={block.lang} content={block.content} styles={styles} />;
        }

        if (block.type === 'mathBlock') {
          return (
            <View key={index} style={styles.mathBlock}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text selectable style={styles.mathBlockText}>
                  {block.content}
                </Text>
              </ScrollView>
            </View>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <View key={index} style={styles.blockquote}>
              {renderInline(block.content, styles.blockquoteText)}
            </View>
          );
        }

        if (block.type === 'list') {
          return (
            <View key={index} style={styles.listContainer}>
              {block.items.map((item, itemIdx) => (
                <View
                  key={itemIdx}
                  style={[styles.listItemRow, { paddingLeft: item.indent * 16 }]}
                >
                  <Text style={item.ordered ? styles.orderedMarker : styles.bulletMarker}>
                    {item.marker}
                  </Text>
                  <View style={styles.listItemBody}>
                    {renderInline(item.content, textStyle)}
                  </View>
                </View>
              ))}
            </View>
          );
        }

        if (block.type === 'table') {
          return (
            <View key={index} style={styles.tableWrapper}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={[styles.tableRow, styles.tableHeaderRow]}>
                    {block.headers.map((head, hIdx) => (
                      <View key={hIdx} style={styles.tableCell}>
                        <Text style={styles.tableHeaderText}>{stripHeadingMarkdown(head)}</Text>
                      </View>
                    ))}
                  </View>
                  {block.rows.map((row, rIdx) => (
                    <View
                      key={rIdx}
                      style={[
                        styles.tableRow,
                        rIdx === block.rows.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      {block.headers.map((_, cIdx) => (
                        <View key={cIdx} style={styles.tableCell}>
                          {renderInline(row[cIdx] || '', styles.tableCellText)}
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          );
        }

        return (
          <View key={index} style={styles.paragraph}>
            {renderInline(block.content, textStyle)}
          </View>
        );
      })}
    </View>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    root: {
      gap: 8,
    },
    paragraph: {
      marginBottom: 2,
    },
    bodyText: {
      color: colors.textPrimary,
      fontSize: SIZES.fontMd,
      lineHeight: 23,
    },
    boldText: {
      fontWeight: '700',
      color: colors.textPrimary,
    },
    italicText: {
      fontStyle: 'italic',
      color: colors.textPrimary,
    },
    inlineCode: {
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      fontSize: 13,
      backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
      color: isDark ? '#C4B5FD' : '#4338CA',
      borderRadius: 4,
    },
    inlineMath: {
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      fontSize: 14,
      color: isDark ? '#93C5FD' : '#1D4ED8',
      fontWeight: '600',
    },
    linkText: {
      color: isDark ? '#818CF8' : COLORS.primary,
      textDecorationLine: 'underline',
      fontWeight: '600',
    },
    inlineCitation: {
      fontSize: 12,
      fontWeight: '600',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    h1: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.textPrimary,
      marginTop: 6,
      marginBottom: 2,
      lineHeight: 26,
    },
    h2: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
      marginTop: 6,
      marginBottom: 2,
      lineHeight: 24,
    },
    h3: {
      fontSize: 15.5,
      fontWeight: '700',
      color: colors.textPrimary,
      marginTop: 4,
      marginBottom: 2,
      lineHeight: 22,
    },
    hr: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 6,
    },
    blockquote: {
      borderLeftWidth: 3,
      borderLeftColor: COLORS.primary,
      backgroundColor: isDark ? '#1E1B4B45' : '#F8FAFC',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderTopRightRadius: 8,
      borderBottomRightRadius: 8,
      marginVertical: 2,
    },
    blockquoteText: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 21,
    },
    listContainer: {
      gap: 6,
      marginVertical: 2,
    },
    listItemRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    bulletMarker: {
      width: 18,
      fontSize: 15,
      lineHeight: 23,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    orderedMarker: {
      minWidth: 24,
      marginRight: 4,
      fontSize: 14,
      lineHeight: 23,
      fontWeight: '700',
      color: isDark ? '#A5B4FC' : COLORS.primary,
    },
    listItemBody: {
      flex: 1,
    },
    codeBlock: {
      backgroundColor: '#0F172A',
      borderRadius: 12,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: '#1E293B',
      marginVertical: 4,
    },
    codeHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#1E293B',
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    codeLang: {
      fontSize: 11,
      fontWeight: '700',
      color: '#94A3B8',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    codeCopyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    codeCopyText: {
      fontSize: 11,
      fontWeight: '600',
      color: '#CBD5E1',
    },
    codeText: {
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      fontSize: 12.5,
      lineHeight: 19,
      color: '#E2E8F0',
      padding: 12,
    },
    mathBlock: {
      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginVertical: 4,
      alignItems: 'center',
    },
    mathBlockText: {
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      fontSize: 15,
      fontWeight: '600',
      color: isDark ? '#93C5FD' : '#1E3A8A',
      letterSpacing: 0.3,
    },
    tableWrapper: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      marginVertical: 4,
      backgroundColor: colors.surface,
    },
    tableRow: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    tableHeaderRow: {
      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
    },
    tableCell: {
      minWidth: 120,
      maxWidth: 240,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRightWidth: 1,
      borderRightColor: colors.border,
      justifyContent: 'center',
    },
    tableHeaderText: {
      fontSize: 12.5,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    tableCellText: {
      fontSize: 13,
      lineHeight: 19,
    },
  });

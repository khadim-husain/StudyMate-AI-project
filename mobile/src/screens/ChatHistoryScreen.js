import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';

export const ChatHistoryScreen = ({ navigation }) => {
  const {
    chatHistories,
    deleteChatHistory,
    loadConversation,
    clearChat,
    themeColors,
    isDark,
  } = useApp();
  const styles = useMemo(() => getStyles(themeColors, isDark), [themeColors, isDark]);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredHistory = chatHistories.filter(
    (item) =>
      (item.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.lastMessage && item.lastMessage.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleDelete = (item) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete conversation "${item.title}"?`)) {
        deleteChatHistory(item.id);
      }
      return;
    }
    Alert.alert(
      'Delete Conversation',
      `Delete "${item.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteChatHistory(item.id),
        },
      ]
    );
  };

  const navigateToChat = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MAIN_TABS, { screen: ROUTES.TAB_CHAT });
    }
  };

  const handleOpenChat = async (item) => {
    if (loadConversation) {
      await loadConversation(item.id);
    }
    navigateToChat();
  };

  const handleNewChat = () => {
    if (clearChat) {
      clearChat();
    }
    navigateToChat();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.headerOuter}>
        <View style={styles.headerInner}>
          <TouchableOpacity
            onPress={navigateToChat}
            style={styles.backBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={24} color={themeColors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Chat History</Text>
          <TouchableOpacity
            onPress={handleNewChat}
            style={styles.newChatBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Start new chat"
          >
            <Ionicons name="create-outline" size={20} color={isDark ? '#A5B4FC' : COLORS.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.container}>
        {/* Search Bar */}
        <View style={[styles.searchBar, SHADOWS.subtle]}>
          <Ionicons name="search-outline" size={18} color={themeColors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search study conversations..."
            placeholderTextColor={themeColors.textMuted}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={themeColors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* History List */}
        <FlatList
          data={filteredHistory}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={[styles.emptyBox, SHADOWS.subtle]}>
              <Ionicons name="chatbubbles-outline" size={40} color={themeColors.textMuted} />
              <Text style={styles.emptyTitle}>
                {searchQuery ? 'No Matching Conversations' : 'No Saved Conversations Yet'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? 'Try another search term or start a new study chat.'
                  : 'Ask StudyMate AI a question to save your study history here.'}
              </Text>
              <TouchableOpacity style={styles.startBtn} onPress={handleNewChat} activeOpacity={0.8}>
                <Text style={styles.startBtnText}>Start New Chat</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.historyItemCard, SHADOWS.subtle]}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Open conversation ${item.title}`}
              onPress={() => handleOpenChat(item)}
            >
              <View style={styles.iconCircle}>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={18}
                  color={isDark ? '#A5B4FC' : COLORS.primary}
                />
              </View>

              <View style={styles.textColumn}>
                <Text style={styles.itemTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                {item.lastMessage ? (
                  <Text style={styles.itemPreview} numberOfLines={1}>
                    {item.lastMessage}
                  </Text>
                ) : null}
                <Text style={styles.itemDate}>{item.date}</Text>
              </View>

              <TouchableOpacity
                onPress={() => handleDelete(item)}
                style={styles.deleteBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="trash-outline" size={18} color={themeColors.textMuted} />
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      </View>
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    headerOuter: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    headerInner: {
      width: '100%',
      maxWidth: 860,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      height: 54,
    },
    backBtn: {
      padding: 4,
    },
    headerTitle: {
      fontSize: SIZES.fontLg,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    newChatBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    container: {
      flex: 1,
      width: '100%',
      maxWidth: 860,
      alignSelf: 'center',
      paddingHorizontal: 18,
      paddingTop: 14,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 14,
      paddingHorizontal: 14,
      height: 44,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 14,
    },
    searchInput: {
      flex: 1,
      fontSize: SIZES.fontSm,
      color: colors.textPrimary,
      marginLeft: 8,
      ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
    },
    listContent: {
      paddingBottom: 40,
      flexGrow: 1,
    },
    historyItemCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 13,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    iconCircle: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: isDark ? '#1E1B4B' : '#EEF2FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    textColumn: {
      flex: 1,
      minWidth: 0,
    },
    itemTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    itemPreview: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 3,
    },
    itemDate: {
      fontSize: 11,
      color: colors.textMuted,
    },
    deleteBtn: {
      padding: 6,
    },
    emptyBox: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 32,
      alignItems: 'center',
      marginTop: 24,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.textPrimary,
      marginTop: 12,
      marginBottom: 6,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
      marginBottom: 16,
    },
    startBtn: {
      backgroundColor: COLORS.primary,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 12,
    },
    startBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#FFFFFF',
    },
  });

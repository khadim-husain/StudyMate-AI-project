import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, storage } from '../services/api';
import { COLORS, getThemeColors } from '../constants/theme';
import { TRANSLATIONS } from '../constants/translations';

const AppContext = createContext(null);

const DEFAULT_PREFERENCES = {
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

const EMPTY_DASHBOARD_STATS = {
  totalDocuments: 0,
  totalTasks: 0,
  completedTasks: 0,
  pendingTasks: 0,
  totalQuizzes: 0,
  averageQuizScore: 0,
  totalFlashcards: 0,
  masteredFlashcards: 0,
  studyStreakDays: 1,
  totalStudyHours: 0,
  weeklyStudyHours: 0,
  dailyStudyHours: 0,
};

const mapDashboardStats = (stats) => ({
  totalDocuments: stats?.total_documents || 0,
  totalTasks: stats?.total_tasks || 0,
  completedTasks: stats?.completed_tasks || 0,
  pendingTasks: stats?.pending_tasks || 0,
  totalQuizzes: stats?.total_quizzes || 0,
  averageQuizScore: stats?.average_quiz_score || 0,
  totalFlashcards: stats?.total_flashcards || 0,
  masteredFlashcards: stats?.mastered_flashcards || 0,
  studyStreakDays: stats?.study_streak_days || 1,
  totalStudyHours: stats?.total_study_hours ?? 0,
  weeklyStudyHours: stats?.weekly_study_hours ?? 0,
  dailyStudyHours: stats?.daily_study_hours ?? 0,
});

const USER_CACHE_KEY = '@studymate_cached_user';

const cacheUserProfile = (profile) => {
  if (profile) {
    AsyncStorage.setItem(USER_CACHE_KEY, JSON.stringify(profile)).catch(() => {});
  } else {
    AsyncStorage.removeItem(USER_CACHE_KEY).catch(() => {});
  }
};

export const AppProvider = ({ children }) => {
  // Auth state
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  // App Theme & Preferences
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState('system'); // 'light' | 'dark' | 'system'
  const [language, setLanguageState] = useState('en');
  const [userPreferences, setUserPreferences] = useState(DEFAULT_PREFERENCES);

  const isDark = themeMode === 'system' ? systemScheme === 'dark' : themeMode === 'dark';
  const themeColors = getThemeColors(isDark);

  const t = useCallback((key) => {
    const langDict = TRANSLATIONS[language] || TRANSLATIONS.en;
    return langDict[key] || TRANSLATIONS.en[key] || key;
  }, [language]);

  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [studyReminderTime, setStudyReminderTime] = useState('18:00');
  const [dailyGoalHours, setDailyGoalHours] = useState(2);

  // Data States
  const [documents, setDocuments] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [flashcards, setFlashcards] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatHistories, setChatHistories] = useState([]);
  const [activeDocumentContext, setActiveDocumentContext] = useState(null);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [dashboardStats, setDashboardStats] = useState(EMPTY_DASHBOARD_STATS);

  const syncPreferencesState = useCallback((prefs) => {
    if (!prefs) return;
    setUserPreferences((prev) => ({ ...prev, ...prefs }));
    if (prefs.theme) {
      setThemeModeState(prefs.theme);
      AsyncStorage.setItem('@studymate_theme', prefs.theme).catch(() => {});
    }
    if (prefs.language) {
      setLanguageState(prefs.language);
      AsyncStorage.setItem('@studymate_lang', prefs.language).catch(() => {});
    }
    if (prefs.notifications_enabled !== undefined) {
      setNotificationsEnabled(prefs.notifications_enabled);
    }
    if (prefs.daily_goal_hours !== undefined && prefs.daily_goal_hours !== null) {
      setDailyGoalHours(prefs.daily_goal_hours);
    }
    if (prefs.study_reminder_time) {
      setStudyReminderTime(prefs.study_reminder_time);
    }
  }, []);

  const fetchUserPreferences = useCallback(async () => {
    try {
      const prefs = await api.users.getPreferences();
      syncPreferencesState(prefs);
      return prefs;
    } catch (_) {
      return null;
    }
  }, [syncPreferencesState]);

  const refreshDashboardStats = useCallback(async () => {
    try {
      const stats = await api.analytics.getDashboard();
      if (stats) {
        setDashboardStats(mapDashboardStats(stats));
      }
    } catch (err) {
      console.warn('Dashboard stats refresh error:', err);
    }
  }, []);

  const refreshQuizzes = useCallback(async () => {
    try {
      const q = await api.quizzes.getAll();
      setQuizzes(q);
      return q;
    } catch (err) {
      return [];
    }
  }, []);

  // Load all user data from backend
  const refreshUserData = useCallback(async () => {
    try {
      const [docs, userTasks, histories, cards, dash, qList] = await Promise.allSettled([
        api.documents.getAll(),
        api.tasks.getAll(),
        api.chatHistory.getAll(),
        api.ai.listFlashcards(),
        api.analytics.getDashboard(),
        api.quizzes.getAll(),
      ]);

      if (docs.status === 'fulfilled') setDocuments(docs.value);
      if (userTasks.status === 'fulfilled') setTasks(userTasks.value);
      if (histories.status === 'fulfilled') setChatHistories(histories.value);
      if (cards.status === 'fulfilled') setFlashcards(cards.value);
      if (qList.status === 'fulfilled') setQuizzes(qList.value);
      if (dash.status === 'fulfilled' && dash.value) {
        setDashboardStats(mapDashboardStats(dash.value));
      }
    } catch (err) {
      console.warn('Error refreshing user data:', err);
    }
  }, []);

  // Check stored auth on launch
  useEffect(() => {
    const checkAuth = async () => {
      try {
        // Load cached theme & language
        const cachedTheme = await AsyncStorage.getItem('@studymate_theme');
        if (cachedTheme) setThemeModeState(cachedTheme);
        const cachedLang = await AsyncStorage.getItem('@studymate_lang');
        if (cachedLang) setLanguageState(cachedLang);

        const token = await storage.getToken();
        const refreshTok = await storage.getRefreshToken();
        if (token || refreshTok) {
          try {
            const profile = await api.auth.getProfile();
            setUser(profile);
            cacheUserProfile(profile);
            setIsAuthenticated(true);
            await Promise.allSettled([refreshUserData(), fetchUserPreferences()]);
          } catch (profileErr) {
            const isAuthRejection =
              profileErr?.status === 401 || profileErr?.status === 403;
            if (isAuthRejection) {
              console.warn('Stored token invalid or expired:', profileErr.message);
              await storage.clearAuthTokens();
              cacheUserProfile(null);
              setIsAuthenticated(false);
              setUser(null);
            } else {
              console.warn('Transient error verifying session:', profileErr.message);
              const cachedRaw = await AsyncStorage.getItem(USER_CACHE_KEY).catch(() => null);
              if (cachedRaw) {
                try {
                  setUser(JSON.parse(cachedRaw));
                } catch (_) {}
              }
              setIsAuthenticated(true);
            }
          }
        } else {
          setIsAuthenticated(false);
          setUser(null);
        }
      } catch (err) {
        console.warn('Auth check error:', err);
        setIsAuthenticated(false);
      } finally {
        setAuthLoading(false);
      }
    };
    checkAuth();
  }, [refreshUserData, fetchUserPreferences]);

  // Auth Handlers
  const login = async (email, password) => {
    setAuthLoading(true);
    try {
      const res = await api.auth.login(email, password);
      setUser(res.user);
      cacheUserProfile(res.user);
      setIsAuthenticated(true);
      await Promise.allSettled([refreshUserData(), fetchUserPreferences()]);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const register = async (name, email, password, avatarFile = null, options = {}) => {
    setAuthLoading(true);
    try {
      const res = await api.auth.register(name, email, password);
      let currentUser = res.user;
      let avatarError = null;

      if (avatarFile?.uri) {
        try {
          const uploadedUser = await api.users.uploadAvatar(avatarFile, {
            onProgress: options.onAvatarProgress,
          });
          currentUser = {
            ...currentUser,
            ...uploadedUser,
            name: uploadedUser.full_name || currentUser?.name,
          };
        } catch (avErr) {
          avatarError = avErr.message || 'Profile photo could not be uploaded right now.';
          console.warn('Registration avatar upload failed:', avatarError);
        }
      }

      setUser(currentUser);
      cacheUserProfile(currentUser);
      setIsAuthenticated(true);
      await Promise.allSettled([refreshUserData(), fetchUserPreferences()]);
      return { success: true, avatarError };
    } catch (error) {
      return { success: false, error: error.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const loginWithGoogle = async (googleUser) => {
    setAuthLoading(true);
    try {
      const res = await api.auth.googleLogin(googleUser);
      setUser(res.user);
      cacheUserProfile(res.user);
      setIsAuthenticated(true);
      await Promise.allSettled([refreshUserData(), fetchUserPreferences()]);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } catch (_) {}
    await storage.clearAuthTokens();
    cacheUserProfile(null);
    setUser(null);
    setDocuments([]);
    setTasks([]);
    setQuizzes([]);
    setFlashcards([]);
    setDashboardStats(EMPTY_DASHBOARD_STATS);
    setUserPreferences(DEFAULT_PREFERENCES);
    setNotificationsEnabled(DEFAULT_PREFERENCES.notifications_enabled);
    setDailyGoalHours(DEFAULT_PREFERENCES.daily_goal_hours);
    setStudyReminderTime(DEFAULT_PREFERENCES.study_reminder_time);
    setChatMessages([]);
    setChatHistories([]);
    setActiveDocumentContext(null);
    setActiveConversationId(null);
    setIsAuthenticated(false);
  };

  const updateUserPreferences = async (partial) => {
    const previous = { ...userPreferences };
    syncPreferencesState(partial);
    try {
      if (isAuthenticated) {
        const saved = await api.users.updatePreferences(partial);
        syncPreferencesState(saved);
        return { success: true, preferences: saved };
      }
      return { success: true, preferences: { ...previous, ...partial } };
    } catch (err) {
      console.warn('Failed to save preferences to backend:', err);
      syncPreferencesState(previous);
      return { success: false, error: err.message };
    }
  };

  const setThemeMode = async (mode) => {
    return await updateUserPreferences({ theme: mode });
  };

  const setLanguage = async (lang) => {
    return await updateUserPreferences({ language: lang });
  };

  const refreshUserProfile = useCallback(async () => {
    try {
      const p = await api.users.getProfile();
      if (p) {
        setUser((prev) => ({
          ...prev,
          ...p,
          name: p.full_name || p.name || prev?.name,
        }));
      }
      return p;
    } catch (e) {
      return null;
    }
  }, []);

  const uploadUserAvatar = async (file, options = {}) => {
    try {
      const updatedUser = await api.users.uploadAvatar(file, options);
      setUser((prev) => ({
        ...prev,
        ...updatedUser,
        name: updatedUser.full_name || prev?.name,
      }));
      return { success: true, avatar_url: updatedUser.avatar_url };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const removeUserAvatar = async () => {
    try {
      const updatedUser = await api.users.removeAvatar();
      setUser((prev) => ({
        ...prev,
        ...updatedUser,
        name: updatedUser.full_name || prev?.name,
      }));
      return { success: true, user: updatedUser };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const updateUserProfile = async (updates) => {
    try {
      const updated = await api.users.updateProfile(updates);
      setUser((prev) => ({ ...prev, ...updated }));
      return { success: true, user: updated };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  // Document Handlers
  const refreshDocuments = useCallback(async (params = {}) => {
    try {
      const docs = await api.documents.getAll(params);
      setDocuments(docs);
      return docs;
    } catch (err) {
      console.warn('Failed to refresh documents:', err);
      return [];
    }
  }, []);

  const addDocument = (newDoc) => {
    setDocuments((prev) => [newDoc, ...prev.filter((d) => d.id !== newDoc.id)]);
    refreshDashboardStats();
  };

  const renameDocument = async (id, filename) => {
    try {
      const updated = await api.documents.rename(id, filename);
      setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...updated } : d)));
      if (activeDocumentContext?.id === id) {
        setActiveDocumentContext((prev) => ({ ...prev, ...updated }));
      }
      return { success: true, document: updated };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const retryDocument = async (id) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: 'Processing', processingError: null } : d))
    );
    try {
      const updated = await api.documents.retry(id);
      setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...updated } : d)));
      if (activeDocumentContext?.id === id) {
        setActiveDocumentContext((prev) => ({ ...prev, ...updated }));
      }
      refreshDashboardStats();
      return { success: true, document: updated };
    } catch (err) {
      await refreshDocuments();
      return { success: false, error: err.message };
    }
  };

  const removeDocument = async (id) => {
    try {
      await api.documents.delete(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      if (activeDocumentContext?.id === id) {
        setActiveDocumentContext(null);
      }
      refreshDashboardStats();
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  // Task Handlers
  const refreshTasks = async () => {
    try {
      const fetchedTasks = await api.tasks.getAll();
      setTasks(fetchedTasks);
      return fetchedTasks;
    } catch (err) {
      console.warn('Failed to fetch tasks:', err);
      return [];
    }
  };

  const toggleTask = async (taskId) => {
    const current = tasks.find((t) => t.id === taskId);
    if (!current) return;
    const newCompleted = !current.completed;

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: newCompleted } : t))
    );

    try {
      await api.tasks.update(taskId, { completed: newCompleted });
      refreshDashboardStats();
    } catch (err) {
      // Rollback on error
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, completed: !newCompleted } : t))
      );
    }
  };

  const addTask = async (taskData) => {
    try {
      const created = await api.tasks.create(taskData);
      setTasks((prev) => [created, ...prev]);
      refreshDashboardStats();
      return { success: true, task: created };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const updateTask = async (taskId, updates) => {
    try {
      const updated = await api.tasks.update(taskId, updates);
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...updated } : t))
      );
      return { success: true, task: updated };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const deleteTask = async (taskId) => {
    const previousTasks = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    try {
      await api.tasks.delete(taskId);
      refreshDashboardStats();
      return { success: true };
    } catch (err) {
      console.warn('Failed to delete task on backend:', err);
      setTasks(previousTasks);
      return { success: false, error: err.message };
    }
  };

  // Chat Handlers
  const sendChatMessage = async (text) => {
    const tempId = `msg_${Date.now()}`;
    const userMsg = {
      id: tempId,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setChatMessages((prev) => [...prev, userMsg]);

    try {
      const aiReply = await api.ai.chat(
        text,
        activeDocumentContext?.id,
        activeConversationId
      );
      if (aiReply.conversationId) {
        setActiveConversationId(aiReply.conversationId);
      }
      setChatMessages((prev) => [
        ...prev,
        {
          ...aiReply,
          promptText: text,
          animateTyping: true,
          feedback: null,
        },
      ]);
      // Refresh chat histories in background
      api.chatHistory.getAll().then(setChatHistories).catch(() => {});
    } catch (error) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `msg_err_${Date.now()}`,
          sender: 'ai',
          text: error.message || 'Sorry, I encountered a problem analyzing that query. Please try again.',
          timestamp: 'Just now',
          isError: true,
          retryText: text,
        },
      ]);
    }
  };

  const regenerateChatMessage = async (aiMessage) => {
    if (!aiMessage) return;
    let promptText = aiMessage.promptText;

    if (!promptText) {
      const idx = chatMessages.findIndex((m) => m.id === aiMessage.id);
      if (idx > 0) {
        for (let i = idx - 1; i >= 0; i--) {
          if (chatMessages[i]?.sender === 'user') {
            promptText = chatMessages[i].text;
            break;
          }
        }
      }
    }

    if (!promptText) return;

    try {
      const aiReply = await api.ai.chat(
        promptText,
        activeDocumentContext?.id,
        activeConversationId
      );
      if (aiReply.conversationId) {
        setActiveConversationId(aiReply.conversationId);
      }
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === aiMessage.id
            ? {
                ...aiReply,
                promptText,
                animateTyping: true,
                feedback: null,
              }
            : m
        )
      );
      api.chatHistory.getAll().then(setChatHistories).catch(() => {});
    } catch (error) {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === aiMessage.id
            ? {
                ...m,
                text: error.message || 'Could not regenerate response. Please try again.',
                isError: true,
                retryText: promptText,
                animateTyping: false,
              }
            : m
        )
      );
    }
  };

  const setMessageFeedback = (messageId, feedback) => {
    setChatMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback } : m))
    );
  };

  const markMessageAnimationDone = useCallback((messageId) => {
    setChatMessages((prev) =>
      prev.map((m) => (m.id === messageId && m.animateTyping ? { ...m, animateTyping: false } : m))
    );
  }, []);

  const loadConversation = async (conversationId) => {
    try {
      setActiveConversationId(conversationId);
      const data = await api.chatHistory.getById(conversationId);
      if (data && data.messages && data.messages.length > 0) {
        let lastUserPrompt = '';
        const enriched = data.messages.map((m) => {
          if (m.sender === 'user') {
            lastUserPrompt = m.text;
            return m;
          }
          return {
            ...m,
            promptText: lastUserPrompt,
            animateTyping: false,
          };
        });
        setChatMessages(enriched);
      } else {
        setChatMessages([]);
      }
      return data;
    } catch (err) {
      console.warn('Failed to load conversation:', err);
    }
  };

  const clearChat = () => {
    setActiveConversationId(null);
    setChatMessages([]);
  };

  const deleteChatHistory = async (id) => {
    setChatHistories((prev) => prev.filter((h) => h.id !== id));
    if (activeConversationId === id) {
      clearChat();
    }
    try {
      await api.chatHistory.delete(id);
    } catch (err) {
      console.warn('Failed to delete conversation on backend:', err);
    }
  };

  // Flashcards Handlers
  const markFlashcard = async (id, isKnown) => {
    setFlashcards((prev) =>
      prev.map((fc) => (fc.id === id ? { ...fc, isKnown } : fc))
    );
    try {
      await api.ai.reviewFlashcard(id, isKnown);
    } catch (err) {
      console.warn('Failed to persist flashcard review:', err);
    }
  };

  const changeUserPassword = async (currentPassword, newPassword) => {
    try {
      await api.users.changePassword(currentPassword, newPassword);
      await refreshUserProfile();
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const getLearningProgress = useCallback(() => {
    const totalT = dashboardStats.totalTasks || tasks.length;
    const completedT = dashboardStats.completedTasks || tasks.filter((t) => t.completed).length;
    const totalF = dashboardStats.totalFlashcards || flashcards.length;
    const masteredF = dashboardStats.masteredFlashcards || flashcards.filter((f) => f.isKnown).length;
    const totalQ = dashboardStats.totalQuizzes || quizzes.length;

    const totalItems = totalT + totalF + totalQ;
    const completedItems = completedT + masteredF + totalQ;

    const targetHours = (dailyGoalHours || 2) * 7;

    if (totalItems === 0) {
      return {
        percent: 0,
        completedHours: 0,
        targetHours,
        goalText: 'Upload a document or create tasks to begin tracking',
      };
    }

    const percent = Math.min(100, Math.round((completedItems / totalItems) * 100));
    const computedFallbackHours = Math.round((completedT * 1.5 + totalQ * 0.5 + masteredF * 0.2) * 10) / 10;
    const completedHours =
      dashboardStats.weeklyStudyHours > 0
        ? dashboardStats.weeklyStudyHours
        : dashboardStats.totalStudyHours > 0
          ? dashboardStats.totalStudyHours
          : computedFallbackHours;
    const goalText = `${completedT} of ${totalT} study tasks completed`;

    return { percent, completedHours, targetHours, goalText };
  }, [dashboardStats, tasks, flashcards, quizzes, dailyGoalHours]);

  const resetFlashcards = () => {
    setFlashcards((prev) => prev.map((fc) => ({ ...fc, isKnown: false })));
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        isAuthenticated,
        authLoading,
        login,
        register,
        loginWithGoogle,
        logout,
        updateUserProfile,
        changeUserPassword,
        themeMode,
        setThemeMode,
        isDark,
        themeColors,
        language,
        setLanguage,
        t,
        userPreferences,
        updateUserPreferences,
        fetchUserPreferences,
        refreshUserProfile,
        uploadUserAvatar,
        removeUserAvatar,
        notificationsEnabled,
        setNotificationsEnabled,
        studyReminderTime,
        setStudyReminderTime,
        dailyGoalHours,
        setDailyGoalHours,
        documents,
        refreshDocuments,
        addDocument,
        renameDocument,
        retryDocument,
        removeDocument,
        tasks,
        refreshTasks,
        toggleTask,
        addTask,
        updateTask,
        deleteTask,
        quizzes,
        refreshQuizzes,
        flashcards,
        setFlashcards,
        markFlashcard,
        resetFlashcards,
        dashboardStats,
        refreshDashboardStats,
        getLearningProgress,
        refreshUserData,
        chatMessages,
        sendChatMessage,
        regenerateChatMessage,
        setMessageFeedback,
        markMessageAnimationDone,
        clearChat,
        chatHistories,
        loadConversation,
        deleteChatHistory,
        activeConversationId,
        activeDocumentContext,
        setActiveDocumentContext,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

export const useTheme = () => {
  const context = useContext(AppContext);
  if (!context) {
    return {
      colors: COLORS,
      themeColors: COLORS,
      isDark: false,
      themeMode: 'light',
      setThemeMode: () => {},
    };
  }
  return {
    colors: context.themeColors || COLORS,
    themeColors: context.themeColors || COLORS,
    isDark: context.isDark,
    themeMode: context.themeMode,
    setThemeMode: context.setThemeMode,
  };
};

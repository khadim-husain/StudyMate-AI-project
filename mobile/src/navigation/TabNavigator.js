import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES, SHADOWS } from '../constants/theme';
import { ROUTES } from '../constants/routes';
import { useApp } from '../context/AppContext';

// Tab Screens
import { HomeScreen } from '../screens/HomeScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { MaterialsScreen } from '../screens/MaterialsScreen';
import { PlannerScreen } from '../screens/PlannerScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

const Tab = createBottomTabNavigator();

export const TabNavigator = () => {
  const { themeColors, isDark, t } = useApp();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 20 : 10);

  return (
    <Tab.Navigator
      initialRouteName={ROUTES.TAB_HOME}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: themeColors?.textMuted || COLORS.textMuted,
        tabBarStyle: [
          styles.tabBar,
          {
            height: 66 + bottomInset,
            paddingBottom: bottomInset,
            backgroundColor: themeColors?.surface || COLORS.surface,
            borderTopColor: themeColors?.border || COLORS.borderLight,
          },
        ],
        tabBarItemStyle: styles.tabItem,
        tabBarLabelStyle: styles.tabLabel,
        tabBarHideOnKeyboard: true,
        tabBarIcon: ({ focused }) => {
          let iconName;

          if (route.name === ROUTES.TAB_HOME) {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === ROUTES.TAB_CHAT) {
            iconName = focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline';
          } else if (route.name === ROUTES.TAB_MATERIALS) {
            iconName = focused ? 'document-text' : 'document-text-outline';
          } else if (route.name === ROUTES.TAB_PLANNER) {
            iconName = focused ? 'calendar' : 'calendar-outline';
          } else if (route.name === ROUTES.TAB_PROFILE) {
            iconName = focused ? 'person' : 'person-outline';
          }

          return (
            <View
              style={[
                styles.iconContainer,
                focused && {
                  backgroundColor: isDark ? '#1E1B4B' : COLORS.violetLight,
                },
              ]}
            >
              <Ionicons
                name={iconName}
                size={22}
                color={focused ? COLORS.primary : themeColors?.textMuted || COLORS.textMuted}
              />
            </View>
          );
        },
      })}
    >
      <Tab.Screen
        name={ROUTES.TAB_HOME}
        component={HomeScreen}
        options={{ tabBarLabel: t('tabHome') || 'Home' }}
      />
      <Tab.Screen
        name={ROUTES.TAB_CHAT}
        component={ChatScreen}
        options={{ tabBarLabel: t('tabChat') || 'Chat' }}
      />
      <Tab.Screen
        name={ROUTES.TAB_MATERIALS}
        component={MaterialsScreen}
        options={{ tabBarLabel: t('tabMaterials') || 'Materials' }}
      />
      <Tab.Screen
        name={ROUTES.TAB_PLANNER}
        component={PlannerScreen}
        options={{ tabBarLabel: t('tabPlanner') || 'Planner' }}
      />
      <Tab.Screen
        name={ROUTES.TAB_PROFILE}
        component={ProfileScreen}
        options={{ tabBarLabel: t('tabProfile') || 'Profile' }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingTop: 6,
    ...SHADOWS.medium,
  },
  tabItem: {
    paddingVertical: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
    marginTop: 2,
    marginBottom: 0,
  },
  iconContainer: {
    width: 44,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  iconContainerActive: {
    backgroundColor: COLORS.violetLight,
  },
});

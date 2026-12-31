import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cinema } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { incomingRequests } = useAuth();
  // Keep the tab bar clear of on-screen navigation buttons (Android
  // gesture/button bar, iPhone home indicator) via the bottom inset.
  const navPad = Math.max(insets.bottom, Platform.OS === 'ios' ? 24 : 8);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Cinema.background,
          borderTopColor: Cinema.border,
          borderTopWidth: 1,
          height: 62 + navPad,
          paddingBottom: navPad,
          paddingTop: 6,
        },
        tabBarActiveTintColor: Cinema.blue,
        tabBarInactiveTintColor: Cinema.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Discover',
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              size={size}
              tintColor={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="diary"
        options={{
          title: 'Diary',
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{ ios: 'book.closed', android: 'menu_book', web: 'book' }}
              size={size}
              tintColor={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Library',
          tabBarBadge: incomingRequests.length > 0 ? incomingRequests.length : undefined,
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{ ios: 'person.crop.rectangle.stack', android: 'person', web: 'person' }}
              size={size}
              tintColor={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}

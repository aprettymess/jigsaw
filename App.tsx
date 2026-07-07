import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';

import { AppNavigator } from './src/navigation/AppNavigator';
import { initAds } from './src/services/ads';
import { useAuthStore } from './src/state/useAuthStore';
import { useCatalogStore } from './src/state/useCatalogStore';
import { colors } from './src/config/theme';

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    primary: colors.primary,
    text: colors.text,
    border: colors.border,
  },
};

export default function App() {
  useEffect(() => {
    // Boot sequence: sign in (anonymous by default), then load the catalog.
    // Both fall back to local/placeholder data when Supabase is not configured.
    void useAuthStore.getState().initialize();
    void useCatalogStore.getState().loadCatalog();
    void initAds(); // no-op in Expo Go / web
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <NavigationContainer theme={navTheme}>
          <StatusBar style="light" />
          <AppNavigator />
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { Difficulty, TabStyle } from '../types';
import { MainMenuScreen } from '../screens/MainMenuScreen';
import { CategorySelectScreen } from '../screens/CategorySelectScreen';
import { LevelSelectScreen } from '../screens/LevelSelectScreen';
import { DifficultyPickerScreen } from '../screens/DifficultyPickerScreen';
import { GameScreen } from '../screens/GameScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { CreditsScreen } from '../screens/CreditsScreen';

export type RootStackParamList = {
  MainMenu: undefined;
  CategorySelect: undefined;
  LevelSelect: { categoryId: string };
  DifficultyPicker: { puzzleId: string };
  Game: { puzzleId: string; difficulty: Difficulty; tabStyle: TabStyle; rotationEnabled: boolean };
  Settings: undefined;
  Credits: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  return (
    <Stack.Navigator initialRouteName="MainMenu" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MainMenu" component={MainMenuScreen} />
      <Stack.Screen name="CategorySelect" component={CategorySelectScreen} />
      <Stack.Screen name="LevelSelect" component={LevelSelectScreen} />
      <Stack.Screen name="DifficultyPicker" component={DifficultyPickerScreen} />
      <Stack.Screen name="Game" component={GameScreen} options={{ gestureEnabled: false }} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="Credits" component={CreditsScreen} />
    </Stack.Navigator>
  );
}

import type { ViewStyle } from 'react-native';

/** StyleSheet.absoluteFillObject is absent from this RN version's types. */
export const absoluteFill: ViewStyle = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

export const colors = {
  background: '#101418',
  surface: '#1B222B',
  surfaceAlt: '#232C37',
  border: '#2E3945',
  text: '#F2F5F7',
  textDim: '#93A1B0',
  primary: '#4E9AF1',
  primaryDark: '#2F6FB8',
  accent: '#F5B942',
  success: '#4CC38A',
  danger: '#E5534B',
  overlay: 'rgba(8, 10, 14, 0.78)',
  canvasBackground: '#0B1015',
  pieceStroke: 'rgba(0, 0, 0, 0.45)',
  boardFrame: 'rgba(255, 255, 255, 0.28)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
};

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 28,
  title: 40,
};

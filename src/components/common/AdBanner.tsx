import React from 'react';
import { View } from 'react-native';

import { getBannerConfig } from '../../services/ads';

/**
 * Anchored adaptive banner. Renders nothing when ads are unavailable
 * (Expo Go, web, EXPO_PUBLIC_ADS=off, or initialization failure) so layouts
 * never depend on it.
 */
export function AdBanner() {
  const config = getBannerConfig();
  if (!config) return null;
  const { BannerAd, unitId, size } = config;
  return (
    <View>
      <BannerAd unitId={unitId} size={size} />
    </View>
  );
}

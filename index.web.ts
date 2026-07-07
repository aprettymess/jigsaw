/**
 * Web entry point: CanvasKit (Skia's wasm build) must finish loading before
 * anything renders a <Canvas>, so App registration is deferred behind
 * LoadSkiaWeb. Metro picks this file over index.ts on web automatically.
 */
import '@expo/metro-runtime'; // web Fast Refresh / error overlay
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

void LoadSkiaWeb().then(async () => {
  const { registerRootComponent } = await import('expo');
  const { default: App } = await import('./App');
  registerRootComponent(App);
});

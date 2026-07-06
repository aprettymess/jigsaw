module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo auto-configures the Reanimated/Worklets babel plugin
    // for the installed reanimated major — do not add it manually here.
    presets: ['babel-preset-expo'],
  };
};

const fs = require('fs');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Expo's monorepo detection adds the workspace root's `node_modules` to
// `watchFolders` even when dependencies are installed inside `apps/maktaba`.
// Metro's Transformer throws ENOENT on missing watchFolders, leaving
// `bundler._transformer` undefined.
config.watchFolders = (config.watchFolders ?? []).filter((folder) =>
  fs.existsSync(folder)
);

module.exports = config;

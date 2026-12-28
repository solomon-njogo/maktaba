const {
  withAppBuildGradle,
  withGradleProperties,
  withSettingsGradle,
} = require("expo/config-plugins");

const APPLY_MARKER = "windows-cmake-short-path.gradle";
const APPLY_LINE =
  'apply from: new File(settingsDir, "../scripts/windows-cmake-short-path.gradle")';
const AUTOLINKING_MARKER = "invalidate-stale-autolinking.gradle";
const AUTOLINKING_LINE =
  'apply from: new File(settingsDir, "../scripts/invalidate-stale-autolinking.gradle")';

const CMAKE_VERSION_KEY = "android.cmakeVersion";
const CMAKE_VERSION_VALUE = "3.31.6";

const STAGING_BLOCK = `    // Windows MAX_PATH: keep app CMake staging short under C:/b.
    externalNativeBuild {
        cmake {
            buildStagingDirectory "C:/b"
        }
    }`;

/**
 * Persist native Gradle fixes across `expo prebuild`.
 * Autolinking cache invalidation always applies. Windows CMake long-path
 * fixes are skipped on non-Windows so EAS/Linux prebuild stays on AGP defaults.
 * @param {import('@expo/config-plugins').ConfigPlugin.Config} config
 */
function withWindowsCmakeShortPath(config) {
  config = withSettingsGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") return cfg;
    if (!cfg.modResults.contents.includes(AUTOLINKING_MARKER)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /extensions\.configure\(com\.facebook\.react\.ReactSettingsExtension\)/,
        `${AUTOLINKING_LINE}\n\nextensions.configure(com.facebook.react.ReactSettingsExtension)`,
      );
      if (!cfg.modResults.contents.includes(AUTOLINKING_MARKER)) {
        cfg.modResults.contents = `${cfg.modResults.contents.trimEnd()}\n\n${AUTOLINKING_LINE}\n`;
      }
    }
    return cfg;
  });

  if (process.platform !== "win32") {
    return config;
  }

  config = withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    const existing = props.find(
      (item) => item.type === "property" && item.key === CMAKE_VERSION_KEY,
    );
    if (existing) {
      existing.value = CMAKE_VERSION_VALUE;
    } else {
      props.push({
        type: "property",
        key: CMAKE_VERSION_KEY,
        value: CMAKE_VERSION_VALUE,
      });
    }
    return cfg;
  });

  config = withSettingsGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") return cfg;
    if (!cfg.modResults.contents.includes(APPLY_MARKER)) {
      cfg.modResults.contents = `${cfg.modResults.contents.trimEnd()}\n\n${APPLY_LINE}\n`;
    }
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") return cfg;
    if (cfg.modResults.contents.includes('buildStagingDirectory "C:/b"')) {
      return cfg;
    }
    if (cfg.modResults.contents.includes("androidResources {")) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /androidResources \{[\s\S]*?\n    \}/,
        (match) => `${match}\n${STAGING_BLOCK}`,
      );
    }
    return cfg;
  });

  return config;
}

module.exports = withWindowsCmakeShortPath;

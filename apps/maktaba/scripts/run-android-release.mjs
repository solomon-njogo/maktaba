#!/usr/bin/env node
/**
 * Build and install a standalone Android release APK via Gradle.
 *
 * - Defaults to `-PreactNativeArchitectures=arm64-v8a` (override with `--arch <abi>`
 *   or `--all-abis`) so local device installs don't compile C++ for all 4 ABIs.
 * - Prepends `apps/maktaba/node_modules` to `NODE_PATH` so hoisted `@expo/cli`'s
 *   `@expo/router-server` resolves `expo-router/internal/routing`.
 * - Loads `EXPO_PUBLIC_*` from `apps/maktaba/.env` if not already set.
 * - Uses `V:\packages\gradle` as `GRADLE_USER_HOME` on Windows if present and unset.
 * - Passes `--no-daemon` so Gradle always inherits env vars and frees RAM afterward.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const androidDir = path.join(appRoot, "android");

function invalidateStaleAutolinking(androidRoot) {
  const cacheFile = path.join(androidRoot, "build", "generated", "autolinking", "autolinking.json");
  if (!existsSync(cacheFile)) return;
  try {
    const parsed = JSON.parse(readFileSync(cacheFile, "utf8"));
    const stale = Object.values(parsed.dependencies ?? {}).some((dep) => {
      const sourceDir = dep?.platforms?.android?.sourceDir;
      return Boolean(sourceDir) && !existsSync(sourceDir);
    });
    if (stale) {
      unlinkSync(cacheFile);
      console.log(
        "run-android-release: dropped stale autolinking.json after native module paths moved",
      );
    }
  } catch {
    unlinkSync(cacheFile);
  }
}

if (!existsSync(androidDir)) {
  console.error(
    "run-android-release: android/ directory missing. Run `npx expo prebuild --platform android --no-install` first.",
  );
  process.exit(1);
}

invalidateStaleAutolinking(androidDir);

const env = { ...process.env };

// Load EXPO_PUBLIC_* from apps/maktaba/.env when not already set in env.
const envFile = path.join(appRoot, ".env");
if (existsSync(envFile)) {
  for (const rawLine of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key.startsWith("EXPO_PUBLIC_") || env[key]?.trim()) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value) env[key] = value;
  }
}

// Workspace resolution fix for hoisted @expo/cli -> nested expo-router.
const workspaceNodeModules = path.join(appRoot, "node_modules");
env.NODE_PATH = env.NODE_PATH?.trim()
  ? `${workspaceNodeModules}${path.delimiter}${env.NODE_PATH.trim()}`
  : workspaceNodeModules;

// Reuse local Windows Dev Drive Gradle cache if available.
if (process.platform === "win32" && !env.GRADLE_USER_HOME && existsSync("V:\\packages\\gradle")) {
  env.GRADLE_USER_HOME = "V:\\packages\\gradle";
}

// Parse optional CLI flags: --arch <abi>, --all-abis, --device <serial>
const rawArgs = process.argv.slice(2);
let arch = "arm64-v8a";
let allAbis = false;
const extraGradleArgs = [];

for (let i = 0; i < rawArgs.length; i++) {
  const arg = rawArgs[i];
  if (arg === "--all-abis") {
    allAbis = true;
  } else if (arg === "--arch" && rawArgs[i + 1]) {
    arch = rawArgs[++i];
  } else if (arg.startsWith("--arch=")) {
    arch = arg.slice("--arch=".length);
  } else if (arg === "--device" && rawArgs[i + 1]) {
    env.ANDROID_SERIAL = rawArgs[++i];
  } else if (arg.startsWith("--device=")) {
    env.ANDROID_SERIAL = arg.slice("--device=".length);
  } else {
    extraGradleArgs.push(arg);
  }
}

const gradleArgs = [":app:installRelease", "--no-daemon"];
if (process.platform === "win32") {
  gradleArgs.push("--init-script", path.join(__dirname, "windows-cmake-short-path.gradle"));
}
if (!allAbis) {
  gradleArgs.push(`-PreactNativeArchitectures=${arch}`);
}
gradleArgs.push(...extraGradleArgs);

console.log(
  `run-android-release: gradle ${gradleArgs.join(" ")} (GRADLE_USER_HOME=${env.GRADLE_USER_HOME ?? "(default)"}${env.ANDROID_SERIAL ? `, device=${env.ANDROID_SERIAL}` : ""})`,
);

const isWin = process.platform === "win32";
const gradlew = path.join(androidDir, isWin ? "gradlew.bat" : "gradlew");
const result = isWin
  ? spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/c", gradlew, ...gradleArgs], {
      cwd: androidDir,
      env,
      stdio: "inherit",
    })
  : spawnSync(gradlew, gradleArgs, {
      cwd: androidDir,
      env,
      stdio: "inherit",
    });

if (result.error) {
  console.error(`run-android-release: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);

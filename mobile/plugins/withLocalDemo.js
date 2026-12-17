const { withAndroidManifest } = require("expo/config-plugins");
module.exports = (config) =>
  withAndroidManifest(config, (config) => {
    // Production refuses cleartext traffic; demo retains local HTTP support.
    config.modResults.manifest.application[0].$[
      "android:usesCleartextTraffic"
    ] = ["pilot", "production"].includes(process.env.EXPO_PUBLIC_APP_ENV)
      ? "false"
      : "true";
    return config;
  });

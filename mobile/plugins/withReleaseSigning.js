const { withAppBuildGradle } = require("expo/config-plugins");
module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    if (!["pilot", "production"].includes(process.env.EXPO_PUBLIC_APP_ENV))
      return config;
    const file = config.modResults;
    const marker = "// Kirana explicit release signing";
    if (!file.contents.includes(marker))
      file.contents += `
${marker}
def kiranaStore = System.getenv('KIRANA_ANDROID_KEYSTORE')
def kiranaPassword = System.getenv('KIRANA_ANDROID_KEYSTORE_PASSWORD')
if (!kiranaStore || !kiranaPassword) throw new GradleException('Release signing credentials are required')
android.signingConfigs.create('kiranaRelease') {
    storeFile file(kiranaStore)
    storePassword kiranaPassword
    keyAlias 'kirana'
    keyPassword kiranaPassword
}
android.buildTypes.release.signingConfig = android.signingConfigs.kiranaRelease
`;
    return config;
  });

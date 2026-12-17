module.exports = ({ config }) => {
  const pilot = process.env.EXPO_PUBLIC_APP_ENV === "pilot";
  if (!pilot && process.env.EXPO_PUBLIC_APP_ENV !== "production") return config;
  const endpoint = new URL(process.env.EXPO_PUBLIC_API_URL || "http://invalid");
  if (
    endpoint.protocol !== "https:" ||
    endpoint.pathname !== "/" ||
    endpoint.search ||
    endpoint.hash ||
    endpoint.username ||
    endpoint.password
  )
    throw new Error("Set EXPO_PUBLIC_API_URL to the production HTTPS origin");
  const versionCode = Number(process.env.KIRANA_ANDROID_VERSION_CODE);
  if (!Number.isSafeInteger(versionCode) || versionCode < 2)
    throw new Error("Set an increasing KIRANA_ANDROID_VERSION_CODE >= 2");
  return {
    ...config,
    name: pilot ? "Kirana Quick Pilot Demo" : "Kirana Quick",
    scheme: pilot ? "kiranaquickpilot" : "kiranaquick",
    android: {
      ...config.android,
      blockedPermissions: [
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.RECORD_AUDIO",
        "android.permission.CAMERA",
      ],
      package: pilot ? "com.kiranaquick.pilot" : "com.kiranaquick.app",
      versionCode,
    },
  };
};

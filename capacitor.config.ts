import type { CapacitorConfig } from '@capacitor/cli'

/**
 * The Android app is a native shell around the live RoadSense website, plus a native
 * sensor service (android/app/src/main/java/.../RoadSenseSensorsPlugin.java) that keeps
 * detecting with the screen off. Set ROADSENSE_URL to your site's https address when building
 * (the GitHub Actions workflow reads it from the repository variable of the same name).
 */
const url = process.env.ROADSENSE_URL || 'https://roadsense.onrender.com'

const config: CapacitorConfig = {
  appId: 'app.roadsense.rider',
  appName: 'RoadSense',
  webDir: 'native-shell',
  server: {
    url,
    // Shown when the site cannot be reached before it was ever cached.
    errorPath: 'index.html',
  },
  android: {
    backgroundColor: '#100e0d',
  },
}

export default config

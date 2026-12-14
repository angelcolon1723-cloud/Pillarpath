package com.pillarpath.app;

import com.getcapacitor.BridgeActivity;

/**
 * Standalone app entry. Deliberately bare: the native feel is declared,
 * not coded here —
 *  - portrait lock + pillarpath://auth deep link: AndroidManifest.xml
 *  - brand #060614 window/system bars, light bar icons, medallion
 *    splash: res/values/styles.xml (+ values-v31 splash pinning)
 *  - edge-to-edge safe-area insets + dark bars: Capacitor SystemBars
 *    plugin config in capacitor.config.ts; splash launchAutoHide=false,
 *    the bundle hides it once painted (native-app/src/main.tsx)
 *  - FLAG_SECURE stays OFF (King's development ruling: screenshots and
 *    screen recordings must keep working while he judges builds).
 */
public class MainActivity extends BridgeActivity {}

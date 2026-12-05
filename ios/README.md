# Notɑs for iOS

This branch adds an independent iOS ARM64 wrapper around the unchanged Notɑs 1.0.23 web app; the public PWA on main is not modified.

- Bundle identifier: com.demianmax.typo
- Portrait only, iPhone iOS 16+
- WKWebView, local bundled resources and a persistent per-installation origin
- Native selection feedback for keyboard presses and suggestions, light feedback for test/reveal
- First paint gated by measured native safe areas and stable web geometry
- Native clipboard/share of the public preset link; no automatic transfer of PWA browser data
- One automatic check per real launch, manual checks in Settings; updates from the same repository
- Each new release downloads from a pinned public Git commit, validates every Git blob and version markers, then stages atomically. Data in the web view are not removed. An incompatible web release is left unapplied.
- Native-only code changes still require a fresh IPA. An unsigned/ad-hoc-signed package must be signed with an authorized device profile before installation.

Run `bash ios/build.sh` on macOS with Xcode. The GitHub Actions workflow compiles and uploads the IPA. The JS regression tests are executed before compilation. Physical vibration and iOS first-frame behavior require testing on a real phone; unit and compilation tests cannot prove those properties.

## 1.0.26
The native bridge supports Sutil (soft impact), Natural (selection feedback, unchanged keyboard default), and Marcante (medium impact). The test uses the same selected profile as the keyboard. Web-only and older IPA builds do not display the selector. Physical feel must be verified on a real device.

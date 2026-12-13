# Notɑs for iOS

Native iOS ARM64 wrapper, bundle identifier `com.demianmax.typo`, portrait, iPhone iOS 16+

Version 1.0.26 offers native haptic feedback levels Sutil, Natural and Marcante, Natural preserves existing keyboard feedback

The notes view opens directly without an additional confirmation screen

Build using `bash ios/build.sh` on macOS with Xcode, or download the GitHub Actions IPA artifact

Native-only changes require a new signed IPA for the authorized device, web content updates continue through GitHub

The regression tests cover native haptic bridge compatibility, typing, and dual-participant handoff without a dialog

CI validates the restored direct-entry flow without an obsolete confirmation helper

Version 1.0.27: optional 319,480-entry dictionary, lazy indexed without changing default categories or the native haptics bridge

Full dictionary verification in CI: exact entries, compound normalization and approximate-candidate bounds

# 3.6.1
Android build (GitHub Actions): Maven Central answered HTTP 429 (Too Many Requests). Workflow now uses Google's Maven Central mirror, caches Gradle downloads and retries the build up to 3 times. No app code changed.

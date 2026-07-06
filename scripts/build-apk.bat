@echo off
rem Builds the release APK from the generated android/ project.
rem Run from anywhere:  scripts\build-apk.bat
rem Prereqs: Android Studio installed, `npx expo prebuild --platform android` run once.
rem
rem C:\AndroidSdk must be a junction to %LOCALAPPDATA%\Android\Sdk — the real
rem path contains a space, which breaks NDK clang++ on Windows (8.3 short
rem names strip the "++" and the C++ stdlib silently isn't linked). Create it
rem once with:
rem   New-Item -ItemType Junction -Path C:\AndroidSdk -Target "$env:LOCALAPPDATA\Android\Sdk"
set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
set "ANDROID_HOME=C:\AndroidSdk"
cd /d %~dp0..\android
echo sdk.dir=C\:\\AndroidSdk> local.properties
call gradlew.bat assembleRelease -x lint -x lintVitalRelease -x lintVitalAnalyzeRelease -Dorg.gradle.jvmargs="-Xmx2048m -XX:MaxMetaspaceSize=1024m" %*
if errorlevel 1 exit /b 1
echo.
echo APK: %~dp0..\android\app\build\outputs\apk\release\app-release.apk

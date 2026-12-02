# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# Compile-only annotations referenced by Google Tink inside androidx.security:security-crypto
-dontwarn com.google.errorprone.annotations.CanIgnoreReturnValue
-dontwarn com.google.errorprone.annotations.CheckReturnValue
-dontwarn com.google.errorprone.annotations.Immutable
-dontwarn com.google.errorprone.annotations.RestrictedApi
-dontwarn javax.annotation.Nullable
-dontwarn javax.annotation.concurrent.GuardedBy

# Preserve Agnnu Capacitor plugins and WorkManager background sync worker
-keep class com.anvesha.iloveyou.AgnnuSqlitePlugin { *; }
-keep class com.anvesha.iloveyou.AppPermissionsPlugin { *; }
-keep class com.anvesha.iloveyou.AgnnuSyncWorker { *; }
-keep class com.anvesha.iloveyou.AgnnuSecurePrefs { *; }
-keep class com.anvesha.iloveyou.PartnerSyncService { *; }
-keep class com.anvesha.iloveyou.AgnnuCoupleWidgetProvider { *; }
-keep class com.anvesha.iloveyou.AgnnuWidgetStore { *; }

# Keep Security Crypto, Android Tink AEAD/DAEAD/Protobufs, WorkManager, and Startup Initializers intact
-keep class androidx.security.crypto.** { *; }
-keep class com.google.crypto.tink.integration.android.** { *; }
-keep class com.google.crypto.tink.aead.** { *; }
-keep class com.google.crypto.tink.daead.** { *; }
-keep class com.google.crypto.tink.proto.** { *; }
-keep class com.google.crypto.tink.shaded.protobuf.** { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
-dontwarn com.google.errorprone.annotations.InlineMe
-dontwarn javax.annotation.concurrent.ThreadSafe

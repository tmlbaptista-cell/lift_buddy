# JNA and the UniFFI bindings are called reflectively from native code.
-keep class com.sun.jna.** { *; }
-keep class * implements com.sun.jna.** { *; }
-keep class app.liftbuddy.rust.** { *; }
-dontwarn java.awt.**

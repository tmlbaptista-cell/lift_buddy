pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "LiftBuddy"
include(":app")

// Find the Android SDK by itself, so a fresh copy of the project builds without
// you writing local.properties by hand. Order: ANDROID_HOME, ANDROID_SDK_ROOT,
// then Android Studio's default folders. An existing local.properties is kept.
run {
    val props = file("local.properties")
    if (!props.exists() || props.readLines().none { it.trim().startsWith("sdk.dir=") }) {
        val home = System.getProperty("user.home")
        val sdk = listOfNotNull(
            System.getenv("ANDROID_HOME"),
            System.getenv("ANDROID_SDK_ROOT"),
            "$home/Android/Sdk",              // Linux
            "$home/Library/Android/sdk",      // macOS
            System.getenv("LOCALAPPDATA")?.let { "$it/Android/Sdk" }, // Windows
        ).map(::File).firstOrNull { File(it, "platforms").isDirectory || File(it, "platform-tools").isDirectory }
        if (sdk != null) {
            props.appendText("sdk.dir=" + sdk.absolutePath.replace("\\", "\\\\") + "\n")
            println("Lift Buddy: using the Android SDK at ${sdk.absolutePath} (saved to local.properties)")
        } else {
            println("Lift Buddy: no Android SDK found. Install Android Studio, open it once, or set ANDROID_HOME.")
        }
    }
}

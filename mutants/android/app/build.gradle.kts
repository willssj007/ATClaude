plugins {
    id("com.android.application")
}

android {
    namespace = "fr.cerebrowars"
    compileSdk = 35

    defaultConfig {
        applicationId = "fr.cerebrowars.app"
        minSdk = 24
        targetSdk = 35
        versionCode = (project.findProperty("versionCode") as String?)?.toInt() ?: 1
        versionName = (project.findProperty("versionName") as String?) ?: "1.0.0"
    }

    signingConfigs {
        // Same key for every build, so a new APK installs over the old one and keeps the save.
        create("shared") {
            storeFile = file("cerebro.keystore")
            storePassword = "android"
            keyAlias = "cerebro"
            keyPassword = "android"
        }
    }

    buildTypes {
        getByName("debug") { signingConfig = signingConfigs.getByName("shared") }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("shared")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

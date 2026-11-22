// Mimi Food Android — competition client cho #BuildHybridAI 2026 (roadmap 22/11, Stage 3+).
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
rootProject.name = "MimiFood"
include(":app")

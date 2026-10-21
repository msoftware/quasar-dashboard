rootProject.name = "reporting-service"

// Builds against the library sources of this repository: Gradle substitutes the dependency
// de.jentsch.quasardashboard:quasar-dashboard-backend with the included project. In an own repository
// drop this line and resolve the published artifact instead (mavenLocal() after
// ./gradlew publishToMavenLocal, or the company repository).
includeBuild("../..")

dependencyResolutionManagement {
    repositories {
        mavenCentral()
    }
}

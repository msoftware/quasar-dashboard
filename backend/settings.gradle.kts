rootProject.name = "quasar-dashboard-backend-parent"

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories {
        mavenCentral()
    }
}

include(
    // the library: REST API, metadata store and SQL query engine (Spring Boot auto-configuration)
    "quasar-dashboard-backend",
    // the sample datasets, charts and dashboards of the mock backend (tests and demo)
    "quasar-dashboard-backend-sample-data",
    // runnable Spring Boot application that serves the sample data
    "quasar-dashboard-backend-demo",
)

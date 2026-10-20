plugins {
    alias(libs.plugins.spring.boot)
}

description = "Runnable demo backend with the sample data (H2 in memory by default, PostgreSQL optional)"

dependencies {
    implementation(project(":quasar-dashboard-backend"))
    implementation(project(":quasar-dashboard-backend-sample-data"))
    runtimeOnly(libs.h2)
    runtimeOnly(libs.postgresql)

    testImplementation(libs.spring.boot.starter.test)
    testImplementation(libs.spring.boot.starter.webmvc.test)
}

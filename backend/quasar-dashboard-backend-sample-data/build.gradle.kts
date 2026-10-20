plugins {
    `java-library`
}

description = "Sample datasets, charts and dashboards (identical to the mock backend's seed data)"

dependencies {
    api(platform(libs.spring.boot.bom))
    api(project(":quasar-dashboard-backend"))

    testImplementation(libs.spring.boot.starter.test)
    testRuntimeOnly(libs.h2)
}

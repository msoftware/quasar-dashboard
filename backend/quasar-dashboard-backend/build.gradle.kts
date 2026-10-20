plugins {
    `java-library`
}

description = "Superset-like REST backend for @jentsch/quasar-dashboard (Spring Boot auto-configuration)"

dependencies {
    api(platform(libs.spring.boot.bom))
    api(libs.spring.boot.starter.webmvc)
    api(libs.spring.boot.starter.jdbc)
    annotationProcessor(libs.spring.boot.configuration.processor)

    testImplementation(project(":quasar-dashboard-backend-sample-data"))
    testImplementation(libs.spring.boot.starter.test)
    testImplementation(libs.spring.boot.starter.webmvc.test)
    testImplementation(platform(libs.embedded.postgres.binaries.bom))
    testImplementation(libs.embedded.postgres)
    testRuntimeOnly(libs.h2)
    testRuntimeOnly(libs.postgresql)
}

tasks.named<JacocoCoverageVerification>("jacocoTestCoverageVerification") {
    violationRules {
        rule {
            limit {
                counter = "LINE"
                minimum = "0.90".toBigDecimal()
            }
            limit {
                counter = "BRANCH"
                minimum = "0.80".toBigDecimal()
            }
        }
    }
}

tasks.named("check") {
    dependsOn("jacocoTestCoverageVerification")
}

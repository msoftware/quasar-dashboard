// Example of a host application: an own Spring Boot backend that embeds quasar-dashboard-backend.
// See docs/backend-handbuch/03-integrationsguide.md for the walkthrough of every file.
plugins {
    java
    id("org.springframework.boot") version "4.1.1"
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(21)
}

dependencies {
    implementation(platform("org.springframework.boot:spring-boot-dependencies:4.1.1"))
    // the library: REST API, qd_* metadata and query engine (auto-configured)
    implementation("de.jentsch.quasardashboard:quasar-dashboard-backend:0.1.0-SNAPSHOT")
    // the host decides about authentication and the schema migrations
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    runtimeOnly("com.h2database:h2")
    runtimeOnly("org.postgresql:postgresql")
    runtimeOnly("org.flywaydb:flyway-database-postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.security:spring-security-test")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
    // DuckDbDialectTest: the query engine with an own SQL dialect
    testRuntimeOnly("org.duckdb:duckdb_jdbc:1.5.6.0")
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.compilerArgs.addAll(listOf("-parameters", "-Xlint:all,-processing", "-Werror"))
}

tasks.test {
    useJUnitPlatform()
    testLogging {
        events("passed", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

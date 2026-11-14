// Example of a host application WITHOUT Spring Boot: plain Spring Framework, JPA (Hibernate),
// QueryDSL and Jetty, with the dashboard API in an own DispatcherServlet.
// See docs/integration-bestehende-anwendung.md for the walkthrough of every file.
plugins {
    java
    application
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(21)
}

application {
    mainClass = "com.example.app.HostServer"
}

dependencies {
    // ---- what the application already has ----
    implementation(libs.bundles.spring)
    implementation(libs.hibernate.core)
    implementation(libs.querydsl.jpa)
    implementation(libs.hikaricp)
    implementation(libs.liquibase)
    implementation(libs.jetty.server)
    implementation(libs.jetty.servlet)
    implementation(libs.logback.classic)
    runtimeOnly(libs.h2)
    annotationProcessor(variantOf(libs.querydsl.apt) { classifier("jpa") })
    annotationProcessor(libs.jakarta.persistence.api)

    // ---- new for the dashboard API ----
    // the library without Spring Boot: no starters, no auto-configuration, no embedded Tomcat
    implementation(libs.quasar.dashboard.backend) {
        exclude(group = "org.springframework.boot")
    }
    implementation(libs.spring.webmvc)
    implementation(libs.jackson3.databind)
    // reporting database in production; the example itself runs on H2
    runtimeOnly(libs.postgresql)

    testImplementation(libs.junit4)
    testImplementation(libs.spring.test)
    // DashboardApiOnPostgresTest: the same tests on a real PostgreSQL
    testImplementation(platform(libs.embedded.postgres.binaries.bom))
    testImplementation(libs.embedded.postgres)
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    // -classfile: annotations whose classes are not on the classpath on purpose (Spring Boot's
    // @ConfigurationProperties on QuasarDashboardProperties, JetBrains annotations in QueryDSL)
    options.compilerArgs.addAll(listOf("-parameters", "-Xlint:all,-processing,-classfile", "-Werror"))
}

tasks.test {
    useJUnit()
    testLogging {
        events("passed", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

plugins {
    alias(libs.plugins.spring.boot) apply false
}

allprojects {
    group = "de.jentsch.quasardashboard"
    version = "0.1.0-SNAPSHOT"
}

subprojects {
    apply(plugin = "java")
    apply(plugin = "jacoco")

    extensions.configure<JavaPluginExtension> {
        toolchain.languageVersion = JavaLanguageVersion.of(21)
        withSourcesJar()
    }

    dependencies {
        "implementation"(platform(rootProject.libs.spring.boot.bom))
        "annotationProcessor"(platform(rootProject.libs.spring.boot.bom))
        "testImplementation"(platform(rootProject.libs.spring.boot.bom))
        "testRuntimeOnly"(rootProject.libs.junit.platform.launcher)
    }

    tasks.withType<JavaCompile>().configureEach {
        options.encoding = "UTF-8"
        // -parameters: method parameter names for Spring (path variables, records)
        options.compilerArgs.addAll(listOf("-parameters", "-Xlint:all,-processing,-serial", "-Werror"))
    }

    tasks.withType<Test>().configureEach {
        useJUnitPlatform()
        // results are UTC everywhere; make the JVM default explicit so no test depends on the host
        systemProperty("user.timezone", "UTC")
        jvmArgs("-Duser.language=en", "-Duser.country=US", "-XX:+EnableDynamicAgentLoading")
        testLogging {
            events("failed")
            exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
        }
        finalizedBy("jacocoTestReport")
    }

    tasks.withType<JacocoReport>().configureEach {
        reports {
            xml.required = true
            html.required = true
        }
    }

    // libraries are published (./gradlew publishToMavenLocal or a repository of the host), the demo is not
    plugins.withId("java-library") {
        apply(plugin = "maven-publish")
        extensions.configure<PublishingExtension> {
            publications {
                create<MavenPublication>("maven") {
                    from(components["java"])
                    pom {
                        name = project.name
                        description = provider { project.description }
                    }
                }
            }
        }
    }
}

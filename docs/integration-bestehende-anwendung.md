# Integration in eine bestehende Anwendung ohne Spring Boot

Diese Anleitung führt Schritt für Schritt durch den Einbau des Dashboards in eine Anwendung, die es schon gibt: im Backend **Java 21, Spring Framework 7 (ohne Spring Boot), JPA mit Hibernate,
QueryDSL**, ausgeliefert über Jetty mit CXF (JAX-RS) und Wicket, im Frontend **Vue 3 mit Quasar**.

Sie ergänzt die beiden Handbücher und ersetzt sie nicht:

- Der [Integrationsguide im Backend-Handbuch](backend-handbuch/03-integrationsguide.md) setzt eine
  Spring-Boot-4-Anwendung mit PostgreSQL voraus. Beides trifft hier nicht zu.
- Der [Schnellstart im Entwicklerhandbuch](developer-guide/01-schnellstart.md) beschreibt das Frontend
  für eine neue Quasar-App. Abschnitt 10 dieser Anleitung nennt, was in einer vorhandenen App
  zusätzlich zu prüfen ist.

> **Die Java-Beispiele der Abschnitte 4 bis 11 sind geprüft.** Sie stammen aus der Beispielanwendung [`backend/examples/plain-spring-host`](../backend/examples/plain-spring-host/README.md) (`com.example.app`), teils gekürzt. Dort findest du jede Datei vollständig, und `./gradlew -p examples/plain-spring-host build` (im Verzeichnis `backend/`) führt ihre 58 Tests aus. Das Projekt nutzt die Versionen der Zielanwendung: Spring Framework 7.0.8, Hibernate ORM 7.4.14.Final, QueryDSL 7.7 (`io.github.openfeign.querydsl`), Jackson 3.2.4, Jetty 12.1.14 (ee11), Liquibase 4.31.1, JUnit 4, **ohne Spring Boot im Klassenpfad**. Die Tests laufen einmal mit H2 und einmal mit einem echten PostgreSQL 18 als Reporting-Datenbank.
>
> **Auch das Frontend ist geprüft.** Die Beispiele in Abschnitt 10 stammen aus der Quasar-App im selben Projekt (`frontend/`). `pnpm test:e2e:host` (im Wurzelverzeichnis) baut Frontend und Backend, startet den Server und führt 35 Browser-Tests dagegen aus; dazu kommen 25 Unit-Tests.
>
> **Was nicht geprüft ist:** Oracle, Informix und SQL Server als Datenbank der Bibliothek (Abschnitt 2), CXF und Wicket selbst (im Beispiel steht ein einfaches Servlet auf `/api/*` für CXF), die `web.xml`-Variante in Abschnitt 6 und im Frontend die Abweichungen, die das Beispiel nicht hat (Abschnitt 10). Diese Stellen sind im Text gekennzeichnet.

**Inhalt**

1. [Ausgangslage: was passt und was nicht](#1-ausgangslage-was-passt-und-was-nicht)
2. [Die Datenbankfrage](#2-die-datenbankfrage)
3. [Zielbild](#3-zielbild)
4. [Abhängigkeiten](#4-abhängigkeiten)
5. [Reporting-Datenbank anlegen](#5-reporting-datenbank-anlegen)
6. [Die API in die Anwendung einhängen](#6-die-api-in-die-anwendung-einhängen)
7. [Absichern](#7-absichern)
8. [Datasets registrieren](#8-datasets-registrieren)
9. [Daten bereitstellen mit QueryDSL](#9-daten-bereitstellen-mit-querydsl)
10. [Frontend: in die vorhandene Quasar-App einbauen](#10-frontend-in-die-vorhandene-quasar-app-einbauen)
11. [Testen](#11-testen)
12. [Betrieb](#12-betrieb)
13. [Alternativen](#13-alternativen)
14. [Fehlerbilder](#14-fehlerbilder)
15. [Checkliste](#15-checkliste)

## 1. Ausgangslage: was passt und was nicht

Die Bibliothek `quasar-dashboard-backend` ist als Spring-Boot-Auto-Konfiguration gebaut: Controller für Spring MVC, JDBC über `JdbcClient`, JSON über Jackson 3, SQL für PostgreSQL und H2. Gegenüber der Zielanwendung ergibt das dieses Bild:

| Thema       | Zielanwendung                             | Bibliothek erwartet                    | Folge                                                                                |
| ----------- | ----------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| Java        | 21                                        | 21                                     | passt                                                                                |
| Spring      | Spring Framework 7.0.8, kein Spring Boot  | Spring Boot 4.1 (Spring Framework 7.0) | Auto-Konfiguration greift nicht. Die Beans werden von Hand verdrahtet (Abschnitt 6). |
| Web         | CXF (JAX-RS), Wicket, Jetty 12.1 (ee11)   | Spring MVC (`DispatcherServlet`)       | Ein zusätzlicher `DispatcherServlet` neben CXF, neue Abhängigkeit `spring-webmvc`.   |
| JSON        | Jackson 2.22; Version 3.2.4 im Katalog    | Jackson 3 (`tools.jackson.*`)          | passt; Jackson 2 und 3 liegen in getrennten Paketen und stören sich nicht.           |
| Persistenz  | Hibernate 7.4.14, QueryDSL 7.7            | reines JDBC, keine Entities            | Keine Wechselwirkung. Entities, Repositories und Q-Klassen bleiben unverändert.      |
| Datenbank   | Oracle, Informix, SQL Server (H2 im Test) | PostgreSQL ab 14 oder H2 2.x           | **Der eigentliche Knackpunkt**, siehe Abschnitt 2.                                   |
| Migrationen | Liquibase 4.31                            | `schema.sql` oder eigene Migration     | passt; ein eigenes Changelog für die Reporting-Datenbank (Abschnitt 5).              |
| Sicherheit  | eigene Anmeldung, kein Spring Security    | prüft selbst keine Identitäten         | Ein `HandlerInterceptor` bindet die vorhandene Anmeldung an (Abschnitt 7).           |
| Frontend    | Vue 3, Quasar                             | Vue ^3.5, Quasar ^2.17, Pinia, i18n    | passt nach einer Bestandsaufnahme (Abschnitt 10).                                    |

Von Spring Boot braucht die Bibliothek zur Laufzeit nichts: Nur die Auto-Konfigurationsklasse und eine Annotation an `QuasarDashboardProperties` verweisen auf Boot-Klassen. Alle Repositories, Services und Controller sind öffentliche Klassen mit öffentlichen Konstruktoren.

## 2. Die Datenbankfrage

Die Bibliothek braucht eine Datenbank für zwei Dinge:

- **Metadaten** (`qd_*`): Datasets, gespeicherte Charts und Dashboards.
- **Analysedaten:** die Tabellen, die die Datasets abfragen.

Beides funktioniert ohne Änderung nur auf **PostgreSQL ab 14** und **H2 2.x**:

- `schema.sql` der Metadaten nutzt `BIGINT GENERATED BY DEFAULT AS IDENTITY`, `TEXT`, `BOOLEAN` und `CREATE TABLE IF NOT EXISTS`.
- Die Query-Engine erzeugt unter anderem `NULLS LAST`, `IS NOT DISTINCT FROM`, `LIMIT … OFFSET` und `ILIKE` ([Backend-Handbuch 8.1](backend-handbuch/08-erweitern.md#81-eigener-sql-dialekt)). Für SQL
  Server nennt das Handbuch nötige Änderungen am Compiler; Oracle und Informix sind dort nicht untersucht.

**Empfehlung: eine eigene Reporting-Datenbank auf PostgreSQL.** Sie nimmt die `qd_*`-Tabellen und flache Reporting-Tabellen auf, die die Anwendung aus ihren Entities befüllt (Abschnitt 9).

| Vorteil                    | Erklärung                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| Keine Arbeit am SQL        | Die Bibliothek läuft unverändert, mit allen Tests, die sie für PostgreSQL mitbringt.             |
| Entkoppelte Last           | Teure Auswertungen treffen nicht die operative Datenbank.                                        |
| Fachregeln an einer Stelle | Die Zeilen kommen aus QueryDSL-Abfragen. Soft-Delete, Mandanten und Joins gelten wie in der App. |
| Klares Modell              | Eine Tabelle je Dataset passt zur Engine, die je Dataset genau eine Tabelle ohne Joins abfragt.  |

Der Preis: eine weitere Datenbank im Betrieb und Daten, die so aktuell sind wie der letzte Ladelauf.
Wer das nicht will, findet in [Abschnitt 13](#13-alternativen) die Alternative „direkt auf Oracle“ mit ihrem Aufwand.

H2 steht im Versionskatalog und eignet sich für Tests und Prototypen, nicht für den Betrieb.

## 3. Zielbild

```mermaid
flowchart LR
  subgraph fe[Vorhandene Quasar-App]
    pages[Eigene Seiten]
    bi[Neue Seiten<br/>Qd-Komponenten]
  end
  subgraph jetty[Vorhandene Anwendung auf Jetty]
    auth[Vorhandene Anmeldung<br/>Filter auf /api/*]
    cxf[CXF-Servlet<br/>/api/*]
    ds[DispatcherServlet<br/>/api/bi/*]
    subgraph root[Anwendungskontext]
      app[Services, JPA, QueryDSL]
    end
    subgraph child[Kontext des DispatcherServlet]
      lib[quasar-dashboard-backend<br/>von Hand verdrahtet]
      export[Export-Job]
    end
  end
  pages --> auth --> cxf --> app
  bi --> auth --> ds --> lib
  app --> oltp[(Operative DB<br/>Oracle, Informix, SQL Server)]
  export -->|liest über QueryDSL| app
  export -->|schreibt| rep
  lib --> rep[(Reporting-DB PostgreSQL<br/>qd_* und Schema bi)]
```

Die wichtigste Eigenschaft dieses Aufbaus: **Alle Beans des Dashboards leben im Kontext des neuen `DispatcherServlet`.** Dieser Kontext ist ein Kind des Anwendungskontexts. Er sieht dessen Beans (etwa die `JPAQueryFactory`), aber der Anwendungskontext sieht nichts vom Dashboard. In der Beispielanwendung hat der Anwendungskontext danach weiterhin genau eine `DataSource` und einen `PlatformTransactionManager` und keine zusätzliche `Clock`, keinen `JsonMapper`, kein `TransactionTemplate` (Test `nothingOfTheDashboardLeaksIntoTheApplicationContext`). Bestehende Injektionen per Typ bleiben damit eindeutig.

## 4. Abhängigkeiten

Die Bibliothek muss in einem Repository liegen, das der Build der Anwendung erreicht:
[Integrationsguide, Schritt 1](backend-handbuch/03-integrationsguide.md#schritt-1-abhängigkeit-einbinden) beschreibt `publishToMavenLocal` und das Veröffentlichen in ein Firmen-Repository.

Ergänzungen im Versionskatalog (`libs.versions.toml`):

```toml
[versions]
postgresql = "42.7.10"

[libraries]
quasar-dashboard-backend = { group = "de.jentsch.quasardashboard", name = "quasar-dashboard-backend", version = "0.1.0-SNAPSHOT" }
spring-webmvc = { group = "org.springframework", name = "spring-webmvc", version.ref = "spring" }
jackson3-databind = { group = "tools.jackson.core", name = "jackson-databind", version.ref = "jackson3" }
postgresql = { group = "org.postgresql", name = "postgresql", version.ref = "postgresql" }
```

Im Build des Moduls, das die API aufnimmt:

```kotlin
dependencies {
    // the library without Spring Boot: no starters, no auto-configuration, no embedded Tomcat
    implementation(libs.quasar.dashboard.backend) {
        exclude(group = "org.springframework.boot")
    }
    implementation(libs.spring.webmvc)
    implementation(libs.jackson3.databind)
    runtimeOnly(libs.postgresql)
}
```

- **Der Ausschluss ist nötig.** Die Bibliothek deklariert `spring-boot-starter-webmvc` und
  `spring-boot-starter-jdbc` als API-Abhängigkeiten und importiert die Spring-Boot-BOM. Ohne Ausschluss kämen Spring Boot, ein eingebetteter Tomcat und fremde Versionsvorgaben in den Build. Kontrolle: `./gradlew dependencyInsight --dependency spring-boot --configuration runtimeClasspath` darf nichts finden.
- **`spring-jdbc` und `spring-tx`** braucht die Bibliothek ebenfalls. Beide stehen schon im Katalog.
- **Servlet-API:** Spring Framework 7 arbeitet mit Servlet 6.1. Jetty 12.1 (ee11) bringt diese
  Version mit; in der Beispielanwendung wird `jakarta.servlet-api` 6.1.0 aufgelöst.
- **Übersetzen mit `-Xlint:all -Werror`:** Der Compiler meldet dann die Annotation `@ConfigurationProperties` an `QuasarDashboardProperties`, deren Klasse durch den Ausschluss fehlt. Das ist gewollt; `-Xlint:-classfile` schaltet genau diese Meldung ab (siehe `build.gradle.kts` des Beispiels).
- Die Version des PostgreSQL-Treibers ist die, mit der geprüft wurde. Nimm die bei euch freigegebene.

## 5. Reporting-Datenbank anlegen

Die Reporting-Datenbank bekommt ein eigenes Liquibase-Changelog, getrennt von dem der operativen Datenbank. Es enthält zwei Dinge: die Metadaten-Tabellen der Bibliothek und eure Reporting-Tabellen.

1. Kopiere `de/jentsch/quasardashboard/metadata/schema.sql` aus dem JAR der Bibliothek nach `src/main/resources/db/bi/quasar-dashboard-schema.sql`. Kopieren statt referenzieren: Ändert eine neue Version der Bibliothek die Datei, würde sich sonst die Prüfsumme eines ausgeführten Changesets ändern. Schema-Änderungen neuer Versionen stehen im CHANGELOG und kommen als neues Changeset hinzu.
2. Lege das Changelog an:

```xml
<!-- src/main/resources/db/bi/changelog.xml -->
<databaseChangeLog
    xmlns="http://www.liquibase.org/xml/ns/dbchangelog"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://www.liquibase.org/xml/ns/dbchangelog
                        http://www.liquibase.org/xml/ns/dbchangelog/dbchangelog-latest.xsd">

  <!-- copy of de/jentsch/quasardashboard/metadata/schema.sql from the library JAR -->
  <changeSet id="qd-1-metadata" author="bi">
    <sqlFile path="quasar-dashboard-schema.sql" relativeToChangelogFile="true"/>
  </changeSet>

  <changeSet id="bi-1-order-facts" author="bi">
    <sqlFile path="order-facts.sql" relativeToChangelogFile="true"/>
  </changeSet>
</databaseChangeLog>
```

3. Lege je Dataset eine flache Tabelle an. Das Beispiel dieser Anleitung ist eine Zeile je Bestellposition, bereits mit dem Kundensegment verknüpft:

```sql
-- src/main/resources/db/bi/order-facts.sql
CREATE SCHEMA IF NOT EXISTS bi;

CREATE TABLE bi.order_facts (
    order_line_id    BIGINT        PRIMARY KEY,
    order_date       TIMESTAMP     NOT NULL,
    region           VARCHAR(50),
    customer_segment VARCHAR(50),
    net_amount       NUMERIC(19, 2) NOT NULL
);

CREATE INDEX order_facts_order_date ON bi.order_facts (order_date);
```

Regeln für diese Tabellen ([Backend-Handbuch 10.2](backend-handbuch/10-best-practices.md#102-datenmodell-und-datasets)):

- **Namen klein und in snake_case.** Die Engine setzt Tabellen- und Spaltennamen in Anführungszeichen, gespeicherte Metriken (`SUM(net_amount)`) stehen ungequotet im SQL. Auf
  PostgreSQL passt beides nur bei klein geschriebenen Namen zusammen.
- **Zeit in UTC** als `TIMESTAMP`. Speichert die Anwendung Ortszeit, rechnet der Export sie um.
- **Ein Index auf der Zeitspalte.** Fast jede Abfrage hat einen Zeitbereich.

Wer kein Liquibase für diese Datenbank einsetzen will, registriert stattdessen eine Bean
`new MetadataSchemaInitializer(biDataSource)`. Sie führt `schema.sql` bei jedem Start idempotent aus.

## 6. Die API in die Anwendung einhängen

### 6.1 Konfiguration des `DispatcherServlet`

Diese Klasse ersetzt die Auto-Konfiguration der Bibliothek. Sie ist die einzige Stelle, an der die
Anwendung die Klassen der Bibliothek verdrahtet:

```java
package com.example.app.bi;

/**
 * The dashboard REST API without Spring Boot: the beans of {@code QuasarDashboardAutoConfiguration},
 * wired by hand. This class is the configuration of an own {@code DispatcherServlet}; its beans
 * live in that servlet's context and are invisible to the application context (the parent).
 */
@Configuration
@EnableWebMvc
@PropertySource("classpath:dashboard.properties")
@Import({DatabaseController.class, DatasetController.class, ChartController.class, DashboardController.class, ApiExceptionHandler.class})
public class DashboardApiConfiguration implements WebMvcConfigurer {

    private final CallerRoles callerRoles;
    private final String apiPrefix;

    public DashboardApiConfiguration(CallerRoles callerRoles, @Value("${quasar-dashboard.api-prefix:/api/v1}") String apiPrefix) {
        this.callerRoles = callerRoles;
        this.apiPrefix = apiPrefix;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new DashboardAccessInterceptor(callerRoles, apiPrefix));
    }

    // ---- the reporting database: qd_* metadata and the tables of the datasets ----

    @Bean(destroyMethod = "close")
    HikariDataSource biDataSource(@Value("${bi.datasource.url}") String url, @Value("${bi.datasource.username}") String username,
            @Value("${bi.datasource.password}") String password) {
        HikariDataSource ds = new HikariDataSource();
        ds.setPoolName("bi");
        ds.setJdbcUrl(url);
        ds.setUsername(username);
        ds.setPassword(password);
        ds.setMaximumPoolSize(10);
        return ds;
    }

    /** qd_* tables and the reporting tables, versioned like the rest of the application. */
    @Bean
    SpringLiquibase biLiquibase(HikariDataSource biDataSource) {
        SpringLiquibase liquibase = new SpringLiquibase();
        liquibase.setDataSource(biDataSource);
        liquibase.setChangeLog("classpath:db/bi/changelog.xml");
        return liquibase;
    }

    // ---- the library ----

    @Bean
    QuasarDashboardProperties quasarDashboardProperties() {
        QuasarDashboardProperties properties = new QuasarDashboardProperties();
        properties.setApiPrefix(apiPrefix);
        return properties;
    }

    @Bean
    JsonMapper quasarDashboardJsonMapper() {
        return JsonMapper.builder().build();
    }

    @Bean
    SqlDialects quasarDashboardSqlDialects() {
        return new SqlDialects(List.of(new PostgresDialect(), new H2Dialect()));
    }

    @Bean
    MetadataStore quasarDashboardMetadataStore(HikariDataSource biDataSource, SqlDialects dialects, JsonMapper mapper) {
        return new MetadataStore(biDataSource, dialects, mapper);
    }

    @Bean
    DatabaseRepository quasarDashboardDatabaseRepository(MetadataStore store) {
        return new DatabaseRepository(store);
    }

    @Bean
    DatasetRepository quasarDashboardDatasetRepository(MetadataStore store) {
        return new DatasetRepository(store);
    }

    @Bean
    ChartRepository quasarDashboardChartRepository(MetadataStore store) {
        return new ChartRepository(store);
    }

    @Bean
    DashboardRepository quasarDashboardDashboardRepository(MetadataStore store) {
        return new DashboardRepository(store);
    }

    /** Every logical database is the reporting database. */
    @Bean
    AnalyticsDataSourceProvider quasarDashboardDataSourceProvider(HikariDataSource biDataSource) {
        return database -> biDataSource;
    }

    /** Own transaction manager for the reporting database, deliberately not a bean. */
    @Bean
    TransactionTemplate quasarDashboardTransactionTemplate(HikariDataSource biDataSource) {
        return new TransactionTemplate(new DataSourceTransactionManager(biDataSource));
    }

    @Bean
    ResultCache quasarDashboardResultCache() {
        return new ResultCache(Duration.ofMinutes(5), 500, 10_000, Clock.systemUTC());
    }

    @Bean
    QueryExecutor quasarDashboardQueryExecutor() {
        return new QueryExecutor(Duration.ofSeconds(30));
    }

    @Bean
    DatasetService quasarDashboardDatasetService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources, SqlDialects dialects,
            QueryExecutor executor, JsonMapper mapper) {
        return new DatasetService(datasets, dataSources, dialects, executor, mapper, Clock.systemUTC());
    }

    @Bean
    DashboardService quasarDashboardDashboardService(DashboardRepository dashboards, ChartRepository charts, TransactionTemplate tx) {
        return new DashboardService(dashboards, charts, tx, Clock.systemUTC());
    }

    @Bean
    ChartService quasarDashboardChartService(ChartRepository charts, DatasetRepository datasets, DashboardService dashboards,
            TransactionTemplate tx) {
        return new ChartService(charts, datasets, dashboards, tx, Clock.systemUTC());
    }

    @Bean
    ChartDataService quasarDashboardChartDataService(DatasetRepository datasets, AnalyticsDataSourceProvider dataSources,
            SqlDialects dialects, QueryExecutor executor, ResultCache cache) {
        return new ChartDataService(datasets, dataSources, dialects, executor, cache, Clock.systemUTC(), QueryCompiler.MAX_ROW_LIMIT, 100);
    }

    // ---- the application's part: which datasets exist and how their rows get there ----

    @Bean
    @DependsOn("biLiquibase")
    BiCatalog biCatalog(DatabaseRepository databases, DatasetRepository datasets, TransactionTemplate tx) {
        return new BiCatalog(databases, datasets, tx);
    }

    /** {@code JPAQueryFactory} comes from the application context (the parent). */
    @Bean
    OrderFactsExport orderFactsExport(JPAQueryFactory queryFactory, HikariDataSource biDataSource, ResultCache cache) {
        return new OrderFactsExport(queryFactory, biDataSource, cache);
    }
}
```

(Imports: `de.jentsch.quasardashboard.autoconfigure.QuasarDashboardProperties`, `…datasource.*`,`…metadata.*`, `…query.{QueryCompiler, QueryExecutor, ResultCache}`, `…service.*`,`…sql.{H2Dialect, PostgresDialect, SqlDialects}`, `…web.*`, `com.zaxxer.hikari.HikariDataSource`, `liquibase.integration.spring.SpringLiquibase`, `org.springframework.jdbc.datasource.DataSourceTransactionManager`,
`org.springframework.transaction.support.TransactionTemplate`,
`org.springframework.web.servlet.config.annotation.*`,`tools.jackson.databind.json.JsonMapper`, `java.time.{Clock, Duration}`.)

```properties
# src/main/resources/dashboard.properties
# path below the servlet mapping /api/bi/* -> the API is served under /api/bi/v1
quasar-dashboard.api-prefix=/v1

# reporting database
bi.datasource.url=jdbc:postgresql://reporting.internal:5432/reporting
bi.datasource.username=bi_app
# the password belongs into your secret store, not into this file
bi.datasource.password=
```

Worauf es ankommt:

- **`quasar-dashboard.api-prefix` setzen.** Die Controller lesen die Property direkt aus dem
  Environment. Sie ist der Pfad **unterhalb** der Servlet-Zuordnung: Servlet auf `/api/bi/*` plus
  Präfix `/v1` ergibt `/api/bi/v1/…`. Fehlt sie, gilt der Standard `/api/v1`, und die API läge unter
  `/api/bi/api/v1/…`.
- **Alle anderen `quasar-dashboard.*`-Properties wirken ohne Spring Boot nicht.** Ihre Werte stehen hier als Konstruktor-Argumente: Cache-Lebensdauer (5 min), Einträge (500), Zeilen je Eintrag (10 000), Zeitlimit je SQL-Anweisung (30 s), Zeilenlimit (50 000) und Abfragen je Request (100).
- **Der Transaktionsmanager der Reporting-Datenbank ist keine Bean.** Er steckt nur im
  `TransactionTemplate`. So gibt es nirgends einen zweiten `PlatformTransactionManager`, der
  `@Transactional` der Anwendung mehrdeutig machen könnte.
- **Eine Uhr für alles:** `Clock.systemUTC()`. Die Bibliothek rechnet durchgehend in UTC.
- **Der `JsonMapper` der Controller** ist die Bean dieses Kontexts. Die Antworten schreibt Spring MVC
  mit seinem eigenen Jackson-3-Konverter, den `@EnableWebMvc` registriert, sobald Jackson 3 im
  Klassenpfad liegt. Der Jackson-2-Provider von CXF bleibt davon unberührt.
- **Nach einem Update der Bibliothek** vergleichst du diese Klasse mit
  `QuasarDashboardAutoConfiguration`. Neue Konstruktor-Parameter zeigen sich als Compile-Fehler.

### 6.2 Servlet registrieren

Programmatisch mit eingebettetem Jetty, aus `HostServer` der Beispielanwendung. `AppLogin` und `OrdersApiServlet` stehen dort für die Anmeldung und die REST-API, die es schon gibt:

```java
// ---- as before: the application context ----
application = new AnnotationConfigApplicationContext(AppConfig.class);

// ---- new: the context of the dashboard API, a child of the application context ----
dashboard = new AnnotationConfigWebApplicationContext();
dashboard.setParent(application);
dashboard.register(DashboardApiConfiguration.class);

server = new Server(port);
ServletContextHandler handler = new ServletContextHandler("/");
// as before: the login and the REST API of the application
handler.addFilter(new FilterHolder(new AppLogin()), "/api/*", EnumSet.of(DispatcherType.REQUEST));
handler.addServlet(new ServletHolder("orders-api", new OrdersApiServlet(application.getBean(OrderService.class))), "/api/*");
// new: the longer mapping wins, so /api/bi/* never reaches the servlet above
ServletHolder dashboardApi = new ServletHolder("dashboard-api", new DispatcherServlet(dashboard));
dashboardApi.setInitOrder(1); // start with the server: Liquibase and the dataset registration fail fast
handler.addServlet(dashboardApi, "/api/bi/*");
server.setHandler(handler);
```

Mit einer `web.xml` und `ContextLoaderListener` sieht dasselbe so aus (Standard von Spring, in dieser Anleitung nicht ausgeführt). Der `DispatcherServlet` nimmt den Kontext des Listeners von selbst als Elternkontext:

```xml
<servlet>
  <servlet-name>dashboard-api</servlet-name>
  <servlet-class>org.springframework.web.servlet.DispatcherServlet</servlet-class>
  <init-param>
    <param-name>contextClass</param-name>
    <param-value>org.springframework.web.context.support.AnnotationConfigWebApplicationContext</param-value>
  </init-param>
  <init-param>
    <param-name>contextConfigLocation</param-name>
    <param-value>com.example.app.bi.DashboardApiConfiguration</param-value>
  </init-param>
  <load-on-startup>2</load-on-startup>
</servlet>
<servlet-mapping>
  <servlet-name>dashboard-api</servlet-name>
  <url-pattern>/api/bi/*</url-pattern>
</servlet-mapping>
```

**Den Pfad wählen:**

- Die längere Zuordnung gewinnt. `/api/bi/*` liegt neben `/api/*` des CXF-Servlets, ohne dass CXF etwas davon merkt. Im Beispiel beantwortet das Servlet auf `/api/*` weiter alle anderen Pfade (Test `theApiOfTheApplicationKeepsWorking`).
- Lege die API **unter den Pfad, auf dem eure Servlet-Filter für REST schon liegen** (Anmeldung,
  CSRF, Logging). Sie gelten dann automatisch auch für das Dashboard.
- Liegt ein `WicketFilter` auf `/*`, muss er `/api/bi/` durchlassen, so wie er es heute für das
  CXF-Servlet tut.

**Ergebnis:** `GET /api/bi/v1/dataset/` antwortet, je nach Anmeldung, mit 401 oder mit
`{"count":0,"ids":[],"result":[]}`.

## 7. Absichern

Die Bibliothek prüft keine Identitäten. Die Rechte der API sind einfach ([Rechtematrix](backend-handbuch/03-integrationsguide.md#schritt-5-absichern)): Lesen und Abfragen für Leser, alles andere für Bearbeiter. Zu beachten ist nur `POST …/chart/data`: Das ist ein lesender Zugriff, die Abfrage steht im Body.

Die Brücke zur vorhandenen Anmeldung ist eine Schnittstelle, die die Anwendung als Bean im
Anwendungskontext bereitstellt:

```java
/** Who is calling: the bridge to the login of the application (session, token, Wicket session …). */
@FunctionalInterface
public interface CallerRoles {

    /** The roles of the caller, or {@code null} if nobody is logged in. */
    Set<String> of(HttpServletRequest request);
}
```

Wie ihr sie implementiert, hängt von eurer Anmeldung ab: `request.getUserPrincipal()` und
`isUserInRole(…)`, ein Attribut, das ein vorhandener Filter setzt, oder ein Blick in die Session. Im Beispiel setzt der Filter `AppLogin` auf `/api/*` den angemeldeten Nutzer als Request-Attribut, und die Bean im Anwendungskontext liest ihn:

```java
/** New: tells the dashboard API who is calling, from what {@link AppLogin} found out. */
@Bean
CallerRoles callerRoles() {
    return request -> {
        AppLogin.User user = AppLogin.current(request);
        return user == null ? null : user.roles();
    };
}
```

Der Interceptor wendet die Rechte an:

```java
/**
 * Rights of the dashboard API: readers ({@code BI_VIEWER}) may read and query, editors
 * ({@code BI_EDITOR}) may also change charts and dashboards. {@code POST …/chart/data} is a read:
 * the query travels in the body.
 *
 * <p>Fails closed: whatever is not recognized as a read needs the editor role. The read is
 * recognized by the mapping Spring MVC matched, not by comparing URL strings, so no spelling of a
 * URL can make a write look like the query.
 */
public class DashboardAccessInterceptor implements HandlerInterceptor {

    public static final String VIEWER = "BI_VIEWER";
    public static final String EDITOR = "BI_EDITOR";

    private final CallerRoles callerRoles;
    private final String queryMapping;

    public DashboardAccessInterceptor(CallerRoles callerRoles, String apiPrefix) {
        this.callerRoles = callerRoles;
        this.queryMapping = apiPrefix + "/chart/data";
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
        String method = request.getMethod();
        if ("OPTIONS".equals(method)) return true; // CORS preflight carries no login
        Set<String> roles = callerRoles.of(request);
        if (roles == null) return refuse(response, HttpServletResponse.SC_UNAUTHORIZED, "Not logged in");
        boolean read = "GET".equals(method) || "HEAD".equals(method) || ("POST".equals(method) && isQuery(request));
        boolean allowed = roles.contains(EDITOR) || (read && roles.contains(VIEWER));
        return allowed || refuse(response, HttpServletResponse.SC_FORBIDDEN, "Access denied");
    }

    /** {@code true} if Spring MVC routed the request to {@code POST {api-prefix}/chart/data}. */
    private boolean isQuery(HttpServletRequest request) {
        return queryMapping.equals(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
    }

    private static boolean refuse(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
        return false;
    }
}
```

Der Interceptor fragt nicht die URL ab, sondern die Zuordnung, die Spring MVC für den Request gefunden hat. Eine anders geschriebene URL kann einen Schreibzugriff deshalb nicht als Abfrage ausgeben, und alles Unbekannte verlangt die Bearbeiter-Rolle.

Geprüft ist das zweifach: `DashboardAccessInterceptorTest` deckt die Rechtematrix ohne Server ab (anonym, Leser, Bearbeiter, Anmeldung ohne BI-Rolle, Preflight, abweichendes Präfix). Über HTTP prüft `readersReadAndQueryEditorsChange` Anlegen, Ändern und Löschen eines Dashboards mit beiden Rollen, und `onlyTheQueryIsAReadingPost` schickt abweichende Schreibweisen des Abfragepfads.

Hinweise:

- **Session-Cookies und CSRF:** Meldet sich das Frontend per Cookie an, braucht die Dashboard-API denselben CSRF-Schutz wie eure übrige REST-API. Liegt dieser Schutz als Filter auf `/api/*`, gilt er bereits. Im Beispiel ist das so gelöst: `SessionServlet` meldet an (`POST /api/session`) und setzt ein Cookie mit `HttpOnly` und `SameSite=Strict`. `AppLogin` verlangt für jeden Schreibzugriff einer Sitzung den Header `X-Requested-With`, den eine fremde Seite nicht senden kann, und weist ihn sonst mit 403 ab. Das Frontend sendet den Header mit (Abschnitt 10.3). Skripte melden sich mit HTTP Basic an und brauchen ihn nicht. Geprüft in `AppSessionTest` und in den Browser-Tests (`roles.spec.ts`).
- **Rechte je Dataset** lassen sich nicht am Pfad ablesen, weil die Dataset-ID bei `POST /chart/data`
  im Body steht. [Backend-Handbuch 8.4](backend-handbuch/08-erweitern.md#84-zugriffsregeln-je-dataset) zeigt die Logik als Filter für Spring Security; sie lässt sich in den Interceptor übernehmen.
- **Zeilenrechte je Nutzer oder Mandant:** Der Ergebnis-Cache der Bibliothek kennt keinen Nutzer. Sein Schlüssel besteht aus Dataset, Abfrage und Zeitgrenzen. Liefert dasselbe Dataset je Nutzer andere Zeilen, muss der Cache aus sein (`Duration.ZERO` in `quasarDashboardResultCache`). Einfacher sind getrennte Datasets je Mandant oder Reporting-Tabellen, die nur enthalten, was alle Leser sehen dürfen.
- **Fehlerkörper:** 401 und 403 kommen vom Interceptor. Alle anderen Fehler behalten das Format der Bibliothek, im Test etwa 422 mit `error_type: "INVALID_METRIC_ERROR"` und 404 für einen unbekannten Chart.

## 8. Datasets registrieren

Datasets legen fest, welche Tabellen und Spalten das Frontend abfragen darf. Sie sind nicht über REST änderbar, sondern Teil des Codes. Ohne Spring Boot gibt es keinen `ApplicationRunner`; die
Registrierung läuft als `InitializingBean` nach Liquibase (`@DependsOn("biLiquibase")` in 6.1):

```java
/** Registers the datasets the dashboards may query. Idempotent: fixed ids, only missing entries. */
public class BiCatalog implements InitializingBean {

    public static final long REPORTING = 1;
    public static final long ORDER_FACTS = 1;

    private final DatabaseRepository databases;
    private final DatasetRepository datasets;
    private final TransactionTemplate tx;

    BiCatalog(DatabaseRepository databases, DatasetRepository datasets, TransactionTemplate tx) {
        this.databases = databases;
        this.datasets = datasets;
        this.tx = tx;
    }

    @Override
    public void afterPropertiesSet() {
        // one transaction: a dataset is several inserts into four tables
        tx.executeWithoutResult(status -> {
            if (databases.find(REPORTING).isEmpty()) databases.insert(REPORTING, "reporting", "postgresql");
            if (!datasets.exists(ORDER_FACTS)) {
                datasets.insert(new DatasetDefinition(ORDER_FACTS, REPORTING, "order_facts", "bi", "One row per order line.", "order_date",
                        List.of(
                                ColumnDefinition.of("order_date", "TIMESTAMP", TEMPORAL),
                                ColumnDefinition.of("region", "VARCHAR", STRING),
                                ColumnDefinition.of("customer_segment", "VARCHAR", STRING),
                                new ColumnDefinition("order_line_id", "Order line", "BIGINT", NUMERIC, false, false, true, null),
                                ColumnDefinition.of("net_amount", "NUMERIC(19,2)", NUMERIC)),
                        List.of(
                                new MetricDefinition("order_lines", "Order lines", "COUNT(*)", ",d", null),
                                new MetricDefinition("revenue", "Revenue", "SUM(net_amount)", ",.2f", "Net revenue")),
                        Instant.parse("2026-01-01T00:00:00Z")));
            }
        });
    }
}
```

Die Einzelheiten stehen im Integrationsguide und gelten unverändert: [Spalten richtig beschreiben](backend-handbuch/03-integrationsguide.md#spalten-richtig-beschreiben) (`type_generic`, `main_dttm_col`), feste IDs, Änderungen an bestehenden Datasets per Migration. Alternativ registrierst du Datasets als SQL im Liquibase-Changelog ([Variante A](backend-handbuch/03-integrationsguide.md#variante-a-als-sql-migration)).

## 9. Daten bereitstellen mit QueryDSL

Die Reporting-Tabelle füllt ein Export, der die Zeilen mit einer QueryDSL-Abfrage auf den Entities
holt. Das ist der Platz für QueryDSL in dieser Integration: Die Fachregeln der Anwendung bestimmen, was im Dashboard erscheint.

```java
/**
 * Fills the reporting table from the application's data. The rows come from a QueryDSL query on
 * the entities, so soft deletes, tenant predicates and joins are the application's own rules.
 */
public class OrderFactsExport {

    private final JPAQueryFactory queryFactory;
    private final JdbcTemplate bi;
    private final TransactionTemplate biTx;
    private final ResultCache cache;

    OrderFactsExport(JPAQueryFactory queryFactory, DataSource biDataSource, ResultCache cache) {
        this.queryFactory = queryFactory;
        this.bi = new JdbcTemplate(biDataSource);
        this.biTx = new TransactionTemplate(new DataSourceTransactionManager(biDataSource));
        this.cache = cache;
    }

    /**
     * Full reload: fine for small tables; large ones load increments by a change timestamp.
     *
     * @return the number of rows in the reporting table
     */
    public int run() {
        QOrderLine line = QOrderLine.orderLine;
        QCustomer customer = QCustomer.customer;
        List<Tuple> rows = queryFactory
                .select(line.id, line.orderDate, line.region, customer.segment, line.netAmount)
                .from(line)
                .join(line.customer, customer)
                .fetch();
        List<Object[]> values = rows.stream()
                .map(r -> new Object[] {r.get(line.id), Timestamp.valueOf(r.get(line.orderDate)), r.get(line.region),
                    r.get(customer.segment), r.get(line.netAmount)})
                .toList();
        // delete and insert in one transaction: readers never see an empty table
        biTx.executeWithoutResult(status -> {
            bi.update("DELETE FROM bi.order_facts");
            bi.batchUpdate("INSERT INTO bi.order_facts (order_line_id, order_date, region, customer_segment, net_amount) VALUES (?, ?, ?, ?, ?)",
                    values);
        });
        // cached chart results are stale now
        cache.clear();
        return values.size();
    }
}
```

Die Entity `OrderLine` des Beispiels trägt die Annotation `@SQLRestriction("deleted = false")`. Drei Tests sichern den Weg von der Entity bis zum Chart:

- `cancelledOrderLinesLeaveTheReportingTable`: Eine stornierte Bestellposition ist nach dem nächsten Export aus der Reporting-Tabelle verschwunden.
- `theDashboardShowsWhatTheApplicationComputes`: Die Summe, die das Dashboard für eine Region zeigt, ist die Summe einer QueryDSL-Abfrage auf den Entities.
- `theExportClearsTheResultCache`: Eine neue Bestellposition erscheint erst nach dem Export, dann aber sofort und nicht erst nach Ablauf des Caches.

Was beim Übertragen auf eure Daten zu beachten ist:

- **Aufruf:** `run()` hängt ihr in euren vorhandenen Zeitplaner. Nach jedem Lauf leert
  `cache.clear()` den Ergebnis-Cache, sonst zeigen Charts bis zum Ablauf der Cache-Lebensdauer alte Werte.
- **Große Tabellen:** `fetch()` lädt alle Zeilen in den Speicher. Lade dann in Blöcken und nur
  Änderungen seit dem letzten Lauf (Änderungszeitstempel), mit `INSERT … ON CONFLICT … DO UPDATE` auf PostgreSQL.
- **Was Hibernate automatisch tut, gilt nur im Export:** `@SQLRestriction`, `@Filter`, `@TenantId`,
  Konverter (`@Convert`) und Enum-Abbildungen wirken in der QueryDSL-Abfrage. Die Reporting-Tabelle enthält danach fertige Werte. Enums schreibt ihr als lesbaren Text, nicht als Ordinalzahl.
- **Zeit:** Das Dashboard deutet `TIMESTAMP`-Werte als UTC. Liegt `orderDate` in Ortszeit vor,
  rechnet der Export um.
- **Aggregat-Namen in QueryDSL 7:** Die Summe heißt `sumAggregate()`, nicht mehr `sum()`.
- **Vorverdichten:** Für Dashboards mit vielen Charts lohnt eine zweite, verdichtete Tabelle (etwa
  Tageswerte je Region) als eigenes Dataset.

Andere Wege, die Reporting-Datenbank zu füllen (ETL-Werkzeug, Replikation, Foreign Data Wrapper), funktionieren genauso. Fachregeln, die nur im Java-Code stehen, müsst ihr dann dort nachbauen.

## 10. Frontend: in die vorhandene Quasar-App einbauen

Die Beispiele dieses Abschnitts stammen aus dem Frontend der Beispielanwendung ([`backend/examples/plain-spring-host/frontend`](../backend/examples/plain-spring-host/frontend)), teils gekürzt. Es steht für eine Quasar-App, die es schon gibt: Anmeldung, Layout und die Seite „Bestellungen“ sind der Bestand. Hinzu kommen die Boot-Datei `dashboard.ts`, die Seiten unter `src/pages/bi` und zwei Charts auf der Bestellseite. 25 Unit-Tests und 35 Browser-Tests gegen den echten Server prüfen das Ganze (Abschnitt 11).

Nicht geprüft sind die Abweichungen, die das Beispiel selbst nicht hat: vue-i18n im Legacy-Modus, Vuex, ein anderes Icon-Set, eine axios-Instanz und `@quasar/app-webpack` (Tabelle in 10.1).

### 10.1 Bestandsaufnahme

| Thema       | Bibliothek erwartet                                      | In einer vorhandenen App oft anders | Was tun                                                                                         |
| ----------- | -------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| Vue, Quasar | `vue ^3.5`, `quasar ^2.17`                               | ältere Minor-Versionen              | aktualisieren                                                                                   |
| Quasar      | Plugins `Notify`, `Dialog`, `Loading`, `Dark`            | nur ein Teil aktiv                  | in `framework.plugins` ergänzen                                                                 |
| Zustand     | `pinia >=2.2 <5`, die Instanz der App                    | Vuex oder kein Store                | Pinia zusätzlich einrichten ([1.3](developer-guide/01-schnellstart.md#13-quasar-konfigurieren)) |
| Texte       | `vue-i18n >=10 <12` im Composition-Modus                 | Legacy-Modus oder kein vue-i18n     | `legacy: false`; ohne vue-i18n die Option `locale` setzen                                       |
| Charts      | `echarts ^6`                                             | andere Version im Bundle            | genau eine ECharts-Version im Bundle sicherstellen                                              |
| Icons       | Material Icons                                           | anderes Icon-Set                    | `material-icons` zusätzlich in `extras` eintragen                                               |
| HTTP        | eigener Client auf `fetch`, sendet `credentials: 'omit'` | axios-Instanz mit Interceptoren     | Anmeldung über die Option `fetch` nachbilden (10.3)                                             |
| Build       | Node ≥ 22, dokumentiert für `@quasar/app-vite`           | `@quasar/app-webpack`               | von diesem Repository nicht abgedeckt, vorher ausprobieren                                      |

Die axios-Interceptoren der App greifen **nicht**: Die Bibliothek ruft `fetch` direkt auf.

### 10.2 Installieren

```bash
pnpm add @jentsch/quasar-dashboard echarts pinia vue-i18n
```

Das Paket muss für den Build erreichbar sein, also in einer privaten Registry liegen oder als Tarball
eingebunden werden. Aus diesem Repository entsteht es mit `pnpm build:lib` in `packages/dashboard/dist`.

### 10.3 Boot-Datei mit der vorhandenen Anmeldung

Die Bibliothek hat einen eigenen HTTP-Client und sendet standardmäßig `credentials: 'omit'`. Die Anmeldung der App muss ihr deshalb über die Option `fetch` mitgegeben werden. Im Beispiel meldet sich der Browser mit einem Session-Cookie an, und Schreibzugriffe brauchen einen Header gegen CSRF (Abschnitt 7). Beides steckt in einer Funktion, die für den REST-Client steht, den die App schon hat:

```ts
// src/api/app-fetch.ts
export function appFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('X-Requested-With', 'XMLHttpRequest')
  return fetch(input, { ...init, headers, credentials: 'same-origin' })
}

/**
 * The `fetch` of the dashboard library. The response goes back unchanged (the library turns it
 * into its own errors). A 401 only tells the app that the session is gone.
 */
export function createDashboardFetch(onUnauthorized: () => void): typeof fetch {
  return async (input, init) => {
    const response = await appFetch(input, init)
    if (response.status === 401) onUnauthorized()
    return response
  }
}
```

Die Boot-Datei verbindet beides. `apiPrefix` ist der vollständige Pfad aus Servlet-Zuordnung und `quasar-dashboard.api-prefix`:

```ts
// src/boot/dashboard.ts
export default defineBoot(({ app, store }) => {
  const session = useSessionStore(store)
  app.use(
    createQuasarDashboard({
      baseUrl: '', // same origin as the app
      // servlet mapping /api/bi/* + quasar-dashboard.api-prefix=/v1 of the backend
      apiPrefix: '/api/bi/v1',
      // the login of the app; a 401 ends the session in the app as well
      fetch: createDashboardFetch(() => session.expire()),
    }),
  )
})
```

- **Reihenfolge:** In `quasar.config` steht `boot: ['i18n', 'session', 'dashboard']`. Die Boot-Datei `session` fragt vor der ersten Route per `GET /api/session`, wer angemeldet ist; so bleibt die Anmeldung nach einem Neuladen erhalten.
- **`credentials`:** `appFetch` ersetzt das `'omit'` der Bibliothek. Ohne das käme jede Anfrage des Dashboards ohne Cookie an und endete mit 401.
- **Token statt Cookie:** Dann setzt `appFetch` den Header `Authorization` und lässt `credentials` weg (im Beispiel nicht enthalten).
- **Abgelaufene Sitzung:** Antwortet das Backend mit 401, meldet `session.expire()` die App ab. Das Layout schickt den Nutzer zur Anmeldung und danach zurück auf die Seite, auf der er war.
- **Antwort unverändert zurückgeben.** Der Client der Bibliothek macht daraus seine Fehlertypen ([Entwicklerhandbuch 3.2](developer-guide/03-konfiguration.md#32-authentifizierung)).
- Ältere Quasar-CLI-Versionen kennen `#q-app` nicht; dort heißt der Import `boot` aus `quasar/wrappers`.

### 10.4 Seiten, Routen, Rechte

Die Seiten übernimmst du aus dem [Schnellstart, 1.5](developer-guide/01-schnellstart.md#15-seiten-anlegen) und hängst sie unter das vorhandene Layout, im Beispiel unter `/bi/…`. Jede Route nennt, wer sie öffnen darf:

```ts
// src/router/routes.ts (Auszug)
// readers: a list of the published dashboards and the dashboard itself
{ path: 'bi/reports', name: 'reports', meta: { access: 'viewer' }, component: () => import('@/pages/bi/ReportsPage.vue') },
{ path: 'bi/dashboards/:idOrSlug', name: 'dashboard', meta: { access: 'viewer' }, component: () => import('@/pages/bi/DashboardPage.vue') },
// editors: everything that creates or changes
{ path: 'bi/dashboards', name: 'dashboards', meta: { access: 'editor' }, component: () => import('@/pages/bi/DashboardsPage.vue') },
{ path: 'bi/explore', name: 'explore', meta: { access: 'editor' }, component: () => import('@/pages/bi/ExplorePage.vue') },
```

Ein Router-Guard wertet `meta.access` gegen die Rollen der Anmeldung aus (`src/router/guard.ts`): Wer nicht angemeldet ist, landet auf der Anmeldeseite, wem die Rolle fehlt, auf einer Hinweisseite. Die Dashboard-Seite gibt den Bearbeitungsmodus nur Bearbeitern:

```vue
<!-- src/pages/bi/DashboardPage.vue -->
<qd-dashboard
  :key="idOrSlug"
  :dashboard-id="dashboardId"
  :slug="slug"
  :editable="session.isEditor"
  :edit="session.isEditor && route.query.edit === '1'"
  @open-chart="(id: number) => router.push({ name: 'explore', query: { chart: id } })"
  @edit-change="onEditChange"
/>
```

- **Leser** bekommen die Dashboard-Seite und eine eigene, schlichte Liste der veröffentlichten Dashboards (`ReportsPage.vue`, gebaut auf `useDashboardApi()`). Die Liste zeigt nur, was veröffentlicht ist; Entwürfe sehen Leser nicht. Wer Lesern stattdessen die Listen der Bibliothek geben will, setzt dort `readonly`: `QdDashboardList` und `QdChartList` blenden dann alles aus, was anlegt, ändert oder löscht ([Entwicklerhandbuch, Dashboards](developer-guide/04-komponenten/dashboards.md)). Das Beispiel nutzt diese Variante nicht.
- **Bearbeiter** bekommen zusätzlich Datasets, Charts, Chart-Builder und die Dashboard-Liste.
- **Nutzer ohne BI-Rolle** sehen die App wie zuvor. Im Test stellt die App für sie keine einzige Anfrage an die Dashboard-API.
- **Das Frontend steuert nur die Sichtbarkeit.** Schreibzugriffe weist der Interceptor aus Abschnitt 7 ab; die Browser-Tests prüfen das mit handgemachten Anfragen aus einer Leser-Sitzung (403).

### 10.5 Einzelne Charts in bestehende Seiten einbetten

Die Bestellseite des Beispiels zeigt neben ihren eigenen Daten zwei Charts der Bibliothek, ohne dass es dafür gespeicherte Charts gibt. Die Parameter sind die Standardwerte des Chart-Typs plus das, was der Chart zeigen soll:

```ts
// src/pages/OrdersPage.vue
/** The dataset `order_facts` of the backend (`BiCatalog.ORDER_FACTS`). */
const ORDER_FACTS = '1__table'

/** Parameters of a chart without a saved chart: the defaults of its type plus what it shows. */
function chart(type: string, params: Record<string, unknown>): ChartParams | null {
  const plugin = getVizPlugin(type)
  return plugin
    ? { ...plugin.defaults(), viz_type: type, datasource: ORDER_FACTS, ...params }
    : null
}

const revenueTotal = chart('big_number', {
  metric: 'revenue',
  show_trend: false,
  number_format: ',.2f',
})
const revenueByRegion = chart('bar', { x_axis: 'region', metrics: ['revenue'] })
```

```vue
<q-card-section class="app-orders__chart">
  <qd-chart-renderer :params="revenueByRegion" :title="t('app.orders.revenueByRegion')" show-title />
</q-card-section>
```

Einen gespeicherten Chart bettest du mit `:chart-id` ein, bei Bedarf mit einem Filter aus dem Kontext der Seite (diese Variante ist im Beispiel nicht enthalten):

```vue
<div style="height: 320px">
  <qd-chart-renderer
    :chart-id="12"
    :extra="{ filters: [{ col: 'region', op: '==', val: customer.region }] }"
    show-title
  />
</div>
```

- Der Container braucht eine Höhe.
- Zeige eingebettete Charts nur Nutzern mit BI-Rolle (`v-if="session.isViewer"`), sonst erscheint dort die Fehlermeldung zum 403.
- **Ein Filter auf eine Spalte, die das Dataset des Charts nicht hat, wird stillschweigend ignoriert.**
  Der Chart zeigt dann ungefilterte Daten; die Antwort führt den Filter unter `rejected_filters`.
  Prüfe die Spaltennamen deshalb gegen das Dataset.
- `extra` ist ein Komfortfilter und kein Zugriffsschutz.

### 10.6 Entwicklung

Der Dev-Server der App leitet `/api` vermutlich schon an das Backend weiter; `/api/bi` läuft dann mit. Im Beispiel:

```ts
// quasar.config.ts
devServer: {
  port: 9100,
  // the browser talks to the dev server only: same origin, so the session cookie of the
  // backend works and no CORS configuration is needed
  proxy: {
    '/api': { target: backend }, // http://localhost:8080
  },
},
```

Anmeldung, Cookie und CSRF-Regel funktionieren über diesen Proxy; die Browser-Tests für Anmeldung, Bestellseite und Dashboards liefen auch gegen den Dev-Server. Ohne Backend lässt sich das Dashboard gegen das Mock-Backend entwickeln ([Schnellstart, 1.6](developer-guide/01-schnellstart.md#16-ohne-backend-starten-mock-modus)). Erscheinungsbild, Farben und Texte beschreibt [Kapitel 10 des Entwicklerhandbuchs](developer-guide/10-theming-a11y-i18n.md).

## 11. Testen

Ein Integrationstest prüft die Stellen, an denen Anwendung und Bibliothek zusammentreffen. Die Beispielanwendung startet dafür den echten Server (`HostServer`, also beide Kontexte und einen eingebetteten Jetty) auf einem freien Port und spricht die API über HTTP an (JUnit 4, gekürzt):

```java
public abstract class AbstractDashboardApiTest {

    /** Starts the server; {@code dashboardProperties} override {@code dashboard.properties}. */
    protected static void startHost(Map<String, Object> dashboardProperties) throws Exception {
        host = new HostServer(0, dashboardProperties);
        base = "http://localhost:" + host.port();
    }

    /** Three live order lines (EMEA 10.50 and 20.25, AMER 5.00) and a cancelled one, exported. */
    @Before
    public void orders() {
        // … clean both databases, then entities through the application's OrderService
        assertEquals(3, export.run());
    }

    @Test
    public void theDashboardShowsWhatTheApplicationComputes() throws Exception {
        // the number of a QueryDSL query on the entities = the number of the dataset
        BigDecimal expected = orders.revenue("EMEA");
        assertAmount("30.75", expected);
        assertEquals(0, expected.compareTo(revenueEmea()));
    }

    @Test
    public void theExportClearsTheResultCache() throws Exception {
        assertFalse(query(REVENUE_EMEA).get("is_cached").booleanValue());
        assertTrue(query(REVENUE_EMEA).get("is_cached").booleanValue());

        // a new order line reaches the dashboard with the next export, not before
        orders.addOrderLine(customer, LocalDateTime.parse("2026-03-05T10:00:00"), "EMEA", new BigDecimal("4.25"));
        assertAmount("30.75", revenueEmea());

        assertEquals(4, export.run());
        JsonNode fresh = query(REVENUE_EMEA);
        assertFalse(fresh.get("is_cached").booleanValue());
        assertAmount("35", fresh.get("data").get(0).get("revenue").decimalValue());
    }
}
```

`orders.revenue("EMEA")` ist eine QueryDSL-Abfrage im `OrderService` der Anwendung, `revenueEmea()` fragt dieselbe Zahl über `POST /api/bi/v1/chart/data` ab.

Die Fälle der Beispielanwendung und was sie absichern:

| Test                                                                   | Was er absichert                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `servesTheDashboardApiBelowItsOwnMapping`                              | Servlet-Zuordnung, `api-prefix`, Registrierung des Datasets                          |
| `theApiOfTheApplicationKeepsWorking`                                   | Die vorhandene API auf `/api/*` antwortet unverändert                                |
| `liquibaseManagesTheReportingDatabase`, `registrationIsIdempotent`     | Changelog mit `qd_*` und Reporting-Tabelle; ein zweiter Start legt nichts doppelt an |
| `whoIsNotLoggedInGetsNothing`, `aLoginWithoutDashboardRoleIsNotEnough` | 401 und 403 über die vorhandene Anmeldung und `CallerRoles`                          |
| `readersReadAndQueryEditorsChange`, `onlyTheQueryIsAReadingPost`       | Rechte für Leser und Bearbeiter über HTTP                                            |
| `DashboardAccessInterceptorTest` (9 Tests)                             | Die Rechtematrix ohne Server                                                         |
| **`theDashboardShowsWhatTheApplicationComputes`**                      | Der Export bildet die Fachregeln richtig ab: Zahl im Dashboard = Zahl der Anwendung  |
| `cancelledOrderLinesLeaveTheReportingTable`                            | Soft-Delete der Entity wirkt bis ins Dashboard                                       |
| `theExportClearsTheResultCache`                                        | Neue Daten erscheinen mit dem Export, nicht erst nach Ablauf des Caches              |
| `chartDataComesFromTheReportingTable`, `filterValuesAndTimeRanges`     | Abfragen, Wertelisten der Filter, Zeitbereich und Zeitraster                         |
| `csvExport`                                                            | CSV-Antwort mit Dateiname                                                            |
| `errorsKeepTheFormatOfTheLibrary`                                      | `ApiExceptionHandler` ist aktiv (422, 404, 400)                                      |
| `nothingOfTheDashboardLeaksIntoTheApplicationContext`                  | Weiterhin eine `DataSource`, ein Transaktionsmanager, keine Beans der Bibliothek     |
| `runsWithoutSpringBoot`                                                | Der Ausschluss aus Abschnitt 4 wirkt                                                 |

Die Tests über HTTP laufen zweimal, je einmal pro Reporting-Datenbank:

- **`DashboardApiOnH2Test`:** H2 mit `DATABASE_TO_LOWER=TRUE` in der JDBC-URL, damit klein geschriebene Namen wie auf PostgreSQL funktionieren. Schnell, aber kein PostgreSQL.
- **`DashboardApiOnPostgresTest`:** ein echtes PostgreSQL über `io.zonky.test:embedded-postgres`, ohne Docker. Die Verbindung übergibt der Test als Überschreibung von `dashboard.properties`.

Zwei weitere Testklassen des Backends sichern, was erst mit dem Frontend und im Betrieb zählt:

- **`RestartOnPostgresTest`, `RestartOnH2Test`:** Ein Neustart auf derselben Reporting-Datenbank. Liquibase findet sein Changelog angewendet, die Registrierung legt nichts doppelt an, und ein vorher angelegtes Dashboard ist noch da.
- **`AppSessionTest`:** Anmeldung mit Session-Cookie (`HttpOnly`, `SameSite=Strict`), neue Session-ID bei erneuter Anmeldung, Abmeldung, der CSRF-Header für Schreibzugriffe und die Auslieferung des gebauten Frontends neben den APIs (kein Verzeichnislisting, kein Weg aus dem Verzeichnis heraus).

> **H2 mit `DATABASE_TO_LOWER` braucht eine Ergänzung für Liquibase.** Liquibase nimmt für H2 an, dass Namen ohne Anführungszeichen groß gespeichert werden. Mit `DATABASE_TO_LOWER=TRUE`, das die Bibliothek auf H2 verlangt, stehen sie klein in der Datenbank. Beim zweiten Start sucht Liquibase deshalb `DATABASECHANGELOG`, findet seine Tabelle `databasechangelog` nicht, will sie neu anlegen und scheitert (`Table "databasechangelog" already exists`). Die Klasse `LowerCaseH2Database` des Beispiels fragt stattdessen den JDBC-Treiber, wie die Datenbank Namen speichert (`storesLowerCaseIdentifiers()`). Liquibase findet sie über `META-INF/services/liquibase.database.Database`. Nötig ist sie nur, wenn eine H2-Datenbank einen Neustart überleben soll, etwa als Datei oder in Tests, die sich eine Datenbank teilen. PostgreSQL ist nicht betroffen.

### Frontend

Das Frontend des Beispiels hat zwei Arten von Tests:

- **Unit-Tests** (`frontend/test/unit`, Vitest, 25 Tests): der Router-Guard für alle Kombinationen aus Route und Rolle, der Anmeldezustand (`session.ts`) und die Request-Helfer aus 10.3 (Cookie, CSRF-Header, Verhalten bei 401, 403 und Netzwerkfehlern).
- **Browser-Tests** (`frontend/e2e`, Playwright, 35 Tests): Frontend und Backend zusammen. Das Skript `e2e/start-host.mjs` baut das Frontend, baut das Backend und startet den Server, der beides ausliefert. Gemockt wird nichts; die Tests legen die Charts und Dashboards, die sie brauchen, über die REST-API an.

```bash
pnpm --filter plain-spring-host-frontend test    # Unit-Tests
pnpm test:e2e:host                               # Browser-Tests (Wurzelverzeichnis)
```

| Spec              | Was sie absichert                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `login.spec.ts`   | Anmeldeformular, falsches Passwort, Rückkehr zur gewünschten Seite, Cookie-Eigenschaften, Neuladen, Abmelden                  |
| `roles.spec.ts`   | Was die App je Rolle anbietet, und was das Backend unabhängig davon abweist (Rechte, CSRF-Header)                             |
| `orders.spec.ts`  | Die vorhandene Seite mit eigener API und zwei eingebetteten Charts; deren Anfragen tragen die Anmeldung der App               |
| `viewer.spec.ts`  | Berichtsliste, Zahlen der Reporting-Tabelle in den Charts, kein Bearbeitungsmodus, Regionsfilter mit URL-Zustand, CSV, Fehler |
| `editor.spec.ts`  | Dataset-Vorschau, Chart-Builder bis ins neue Dashboard, Chart-Liste, Dashboard bearbeiten, veralteter Stand (409)             |
| `session.spec.ts` | Eine Sitzung, die auf dem Server endet: zurück zur Anmeldung und danach zurück auf die Seite                                  |

Die Browser-Tests liefen in drei Varianten grün: gegen den Produktions-Build aus den Quellen der Bibliothek, gegen den Build mit dem gebauten Paket (`QD_USE_DIST=true`, so wie eine App außerhalb dieses Repositories es einbindet) und, für Anmeldung, Bestellseite und Dashboards, gegen den Dev-Server mit Proxy.

## 12. Betrieb

- **Zwei Datenbanken sichern.** Dashboards und Charts sind Arbeit der Nutzer und liegen in `qd_*` der Reporting-Datenbank.
- **Datenbankbenutzer:** `bi_app` braucht Lese- und Schreibrechte auf `qd_*` und, für den Export,
  auf das Schema `bi`. Ein `statement_timeout` an der Rolle begrenzt jede Abfrage, auch die
  Wertelisten der Filter. Das Zeitlimit des `QueryExecutor` (30 s in 6.1) gilt für beides ebenfalls; das Limit an der Rolle ist die zweite Sicherung, die auch ohne die Bibliothek greift.
- **Zeitzone:** JVM oder Verbindung in UTC betreiben ([Integrationsguide, Schritt 3](backend-handbuch/03-integrationsguide.md#schritt-3-analysedaten-anbinden)).
- **Logging:** `de.jentsch.quasardashboard.query.QueryExecutor` auf `DEBUG` schreibt jedes SQL ins Log, samt Filterwerten. Datenbankfehler erscheinen in der Antwort nur als Referenz, die Meldung steht im Log ([Backend-Handbuch 4.8](backend-handbuch/04-konfiguration.md#48-logging)).
- **Mehrere Instanzen** der Anwendung sind möglich. Der Zustand liegt in der Datenbank; die Caches gelten je Instanz. Der Export sollte dann nur auf einer Instanz laufen, und sein `cache.clear()` leert nur deren Cache. Die übrigen Instanzen zeigen bis zum Ablauf der Cache-Lebensdauer alte Werte.
- **Updates der Bibliothek:** CHANGELOG lesen, Schema-Änderungen als neues Changeset übernehmen, `DashboardApiConfiguration` abgleichen (6.1), Tests laufen lassen.

## 13. Alternativen

### 13.1 Eigener Spring-Boot-Dienst

Statt die API einzuhängen, läuft sie als eigener kleiner Dienst auf Spring Boot 4.1, mit der
Beispielanwendung [`backend/examples/reporting-service`](../backend/examples/reporting-service/README.md) als Vorlage. Die Auto-Konfiguration greift dort, die Handverdrahtung aus Abschnitt 6 entfällt.

Dafür braucht es eine zweite Auslieferung, einen Reverse Proxy, der `/api/bi` an den Dienst leitet,
und eine Anmeldung, die über Prozessgrenzen trägt (Token statt Session). Der Export aus Abschnitt 9 bleibt in der Anwendung oder wird durch ein ETL-Werkzeug ersetzt. Die Datenbankfrage aus Abschnitt 2 stellt sich genauso.

### 13.2 Direkt auf der operativen Datenbank

Ohne Reporting-Datenbank müssten Metadaten und Abfragen auf Oracle, Informix oder SQL Server laufen. Das ist in dieser Anleitung **nicht geprüft**. Aus dem Code der Bibliothek ergibt sich für Oracle folgender Aufwand:

- **Metadaten:** ein eigenes DDL für `qd_*`, weil `schema.sql` Typen und Syntax von PostgreSQL und H2 nutzt (`BIGINT … IDENTITY`, `TEXT`, `BOOLEAN`, `IF NOT EXISTS`), und ein Dialekt, der `limitOffset`, `toText` und `restartIdentity` überschreibt.
- **Abfragen:** Ein eigener `SqlDialect` deckt Zeitraster, Casts und Paginierung ab. Nicht über den
  Dialekt lösbar sind `ILIKE` (der Dialekt liefert nur den Operator), `IS NOT DISTINCT FROM` beim
  Serien-Limit und `IS TRUE` / `IS FALSE`. Ob eure Oracle-Version diese Konstrukte kennt, wäre zu prüfen; sonst sind Änderungen am Compiler nötig.
- **Namen:** Die Engine quotet Bezeichner. Datasets müssten Tabellen und Spalten in Großbuchstaben registrieren.
- **Absicherung:** die Orakel-Tests der Bibliothek gegen die neue Datenbank
  ([Backend-Handbuch 8.1](backend-handbuch/08-erweitern.md#81-eigener-sql-dialekt)).

Für SQL Server nennt das Handbuch Änderungen am Compiler als Voraussetzung. Für Informix liegt keine Untersuchung vor.

### 13.3 Wenn die Anwendung auf Spring Boot 4 läuft

Dann gilt der [Integrationsguide](backend-handbuch/03-integrationsguide.md). Für Anwendungen mit JPA
wurde ergänzend geprüft (Spring Boot 4.1.1, Hibernate 7.4.5, Spring Security 7.1.1):

- **Transaktionen:** Die Bibliothek nutzt den `JpaTransactionManager` der Anwendung. Schreibzugriffe auf Entities und auf `qd_*` in derselben Transaktion werden gemeinsam zurückgerollt.
- **Flush:** Chart-Abfragen sind JDBC. Entities, die in derselben Transaktion gespeichert, aber noch
  nicht geflusht sind, sehen sie nicht. In Tests hilft `saveAndFlush` oder `entityManager.flush()`.
- **Entity-Regeln gelten nicht:** Ein Dataset direkt auf einer Entity-Tabelle zeigt auch Zeilen, die
  `@SQLRestriction` ausblendet. Eine View mit derselben Bedingung als Dataset löst das.
- **Beans gleichen Typs:** Hat die Anwendung eine eigene `Clock` oder einen eigenen `JsonMapper` und injiziert per Typ unter einem anderen Parameternamen, scheitert der Start mit
  `NoUniqueBeanDefinitionException` (`clock, quasarDashboardClock`). `@Primary` an der Bean der Anwendung behebt das. Mit `quasar-dashboard.fixed-now` bekäme eine Anwendung ohne eigene `Clock` die stehende Uhr der Bibliothek injiziert.
- **CORS:** `quasar-dashboard.cors.allowed-origins` wirkt nur als kommagetrennte Zeichenkette. Als YAML-Liste geschrieben, entsteht kein CORS-Mapping.
- **Session-Cookies:** `csrf(csrf -> csrf.spa())` schreibt das Cookie `XSRF-TOKEN`; ein `POST` mit
  dessen Wert im Header `X-XSRF-TOKEN` wird angenommen, ohne ihn mit 403 abgewiesen.

## 14. Fehlerbilder

| Symptom                                                        | Ursache                                                                      | Lösung                                                                                   |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Spring Boot oder Tomcat im Klassenpfad                         | Ausschluss fehlt                                                             | `exclude(group = "org.springframework.boot")` (Abschnitt 4)                              |
| Alle Pfade unter `/api/bi/v1/` liefern 404                     | `api-prefix` fehlt (Standard `/api/v1`) oder enthält die Servlet-Zuordnung   | `api-prefix` ist der Pfad unterhalb der Servlet-Zuordnung, hier `/v1` (6.1)              |
| 404 nur für `/api/bi/…`, CXF antwortet                         | Servlet nicht registriert oder ein Filter auf `/*` fängt den Pfad ab         | Zuordnung und Filterkette prüfen (6.2)                                                   |
| 401 trotz Anmeldung                                            | `CallerRoles` findet die Anmeldung nicht, oder das Cookie fehlt im Request   | `credentials` im `fetch` der Boot-Datei (10.3); Implementierung von `CallerRoles` prüfen |
| 403 für Leser bei jedem Chart                                  | `POST …/chart/data` nicht als Lesezugriff behandelt                          | Zuordnung im Interceptor: `api-prefix + "/chart/data"`                                   |
| 500 `Database error (reference …)`, im Log `Table … not found` | Reporting-Tabelle fehlt oder Name anders geschrieben als registriert         | Changelog ausgeführt? Namen klein, bei H2 `DATABASE_TO_LOWER=TRUE`                       |
| Start scheitert: `Table "databasechangelog" already exists`    | H2 mit `DATABASE_TO_LOWER`: Liquibase sucht seine Tabellen in Großschreibung | `LowerCaseH2Database` samt Eintrag unter `META-INF/services` übernehmen (Abschnitt 11)   |
| 403 `Missing X-Requested-With header` bei jedem Speichern      | Schreibzugriff einer Cookie-Sitzung ohne CSRF-Header                         | Header im `fetch` der Boot-Datei setzen (10.3)                                           |
| Dashboard zeigt alte Zahlen nach dem Export                    | Ergebnis-Cache                                                               | `cache.clear()` am Ende des Exports; Cache-Lebensdauer passend wählen                    |
| Dashboard zeigt mehr Zeilen als die Anwendung                  | Export umgeht eine Regel der Entities (natives SQL, anderes Werkzeug)        | Export über QueryDSL, Abgleichstest (Abschnitt 11)                                       |
| Compile-Fehler `sum()` nicht gefunden                          | QueryDSL 7                                                                   | `sumAggregate()`                                                                         |
| Texte erscheinen als Schlüssel (`qd.explore.run`)              | vue-i18n im Legacy-Modus oder doppelt im Bundle                              | `legacy: false`; `pnpm why vue-i18n`                                                     |
| Requests des Dashboards ohne Token, andere Seiten mit          | axios-Interceptor greift nicht                                               | Anmeldung in der Option `fetch` nachbilden (10.3)                                        |

Weitere Fälle: [Backend-Handbuch 11](backend-handbuch/11-fehlerbehebung-faq.md) und [Entwicklerhandbuch 15](developer-guide/15-fehlerbehebung-faq.md).

## 15. Checkliste

**Backend**

- [ ] Entscheidung zur Datenbank getroffen: Reporting-Datenbank auf PostgreSQL (Abschnitt 2)
- [ ] Bibliothek veröffentlicht, mit Ausschluss von `org.springframework.boot` eingebunden
- [ ] `spring-webmvc`, Jackson 3 und PostgreSQL-Treiber im Katalog
- [ ] Liquibase-Changelog für die Reporting-Datenbank: Kopie von `schema.sql` und eigene Tabellen
- [ ] `DashboardApiConfiguration` als Konfiguration eines eigenen `DispatcherServlet`
- [ ] Servlet unter dem Pfad registriert, auf dem die REST-Filter der Anwendung liegen
- [ ] `quasar-dashboard.api-prefix` gesetzt
- [ ] `CallerRoles` an die vorhandene Anmeldung angebunden, Rollen für Leser und Bearbeiter vergeben
- [ ] Datasets mit festen IDs registriert, `main_dttm_col` gesetzt
- [ ] Export über QueryDSL im Zeitplaner, mit `cache.clear()`
- [ ] Integrationstest: Rechte, eine Abfrage, Abgleich mit QueryDSL, Neustart auf der Reporting-Datenbank
- [ ] Bei Anmeldung per Cookie: CSRF-Schutz gilt auch für `/api/bi/*`

**Frontend**

- [ ] Bestandsaufnahme aus 10.1 erledigt (Versionen, Quasar-Plugins, Pinia, vue-i18n, Icons)
- [ ] Boot-Datei mit `apiPrefix: '/api/bi/v1'` und der Anmeldung im eigenen `fetch` (Cookie und CSRF-Header oder Token)
- [ ] Bei 401 der Dashboard-API meldet sich die App ab und führt zur Anmeldung
- [ ] Browser-Test: Anmelden, ein Dashboard als Leser, ein Chart als Bearbeiter
- [ ] `@jentsch/quasar-dashboard/style.css` importiert
- [ ] Routen unter dem vorhandenen Layout, Leser nur mit `:editable="false"`
- [ ] `QdChartBuilder` hat eine feste Höhe

# 3. Integrationsguide: die Bibliothek ins eigene Backend einbauen

Dieser Guide führt Schritt für Schritt von einer bestehenden Spring-Boot-Anwendung zu einer
produktionsreifen Dashboard-API. Am Ende hat deine Anwendung:

- die REST-API des Frontends unter `/api/v1`, abgesichert mit Bearer-Token und zwei Rollen,
- Metadaten-Tabellen, die Flyway verwaltet,
- eine eigene, lesende Verbindung zur Analyse-Datenbank,
- versionierte Dataset-Definitionen,
- Integrationstests für Rechte, CORS und Abfragen.

> **Die Code-Beispiele dieses Kapitels sind geprüft.** Sie stammen aus der Beispielanwendung
> [`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md)
> (`com.example.reporting`), teils gekürzt. Dort findest du jede Datei vollständig, und
> `./gradlew -p examples/reporting-service build` (im Verzeichnis `backend/`) führt ihre Tests aus.
> Das Projekt eignet sich auch als Vorlage für eine neue Anwendung.

```mermaid
flowchart LR
  fe[Frontend<br/>bi.example.com] -->|Bearer-Token| app
  idp[Identity Provider] -.->|JWKS| app
  subgraph app[Deine Spring-Boot-Anwendung]
    sec[SecurityFilterChain<br/>/api/v1/**] --> lib[quasar-dashboard-backend]
    own[Eigene Controller und Services]
    cat[DashboardCatalog<br/>Datasets registrieren]
  end
  lib --> mdb[(Anwendungs-DB<br/>qd_* via Flyway)]
  own --> mdb
  lib -->|lesender Benutzer| wh[(Warehouse<br/>Fakten-Tabellen)]
```

**Inhalt**

- [Schritt 0: Entscheidungen treffen](#schritt-0-entscheidungen-treffen)
- [Schritt 1: Abhängigkeit einbinden](#schritt-1-abhängigkeit-einbinden)
- [Schritt 2: Metadaten-Schema verwalten](#schritt-2-metadaten-schema-verwalten)
- [Schritt 3: Analysedaten anbinden](#schritt-3-analysedaten-anbinden)
- [Schritt 4: Datasets registrieren](#schritt-4-datasets-registrieren)
- [Schritt 5: Absichern](#schritt-5-absichern)
- [Schritt 6: Konfiguration zusammenführen](#schritt-6-konfiguration-zusammenführen)
- [Schritt 7: Frontend anbinden](#schritt-7-frontend-anbinden)
- [Schritt 8: Integration testen](#schritt-8-integration-testen)
- [Schritt 9: In Betrieb nehmen](#schritt-9-in-betrieb-nehmen)
- [Checkliste](#checkliste)

## Schritt 0: Entscheidungen treffen

| Frage                                  | Empfehlung                                                  | Alternative                                             |
| -------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Wo liegen die Metadaten (`qd_*`)?      | In der Datenbank der Anwendung (`spring.datasource`)        | –                                                       |
| Wo liegen die Fakten-Tabellen?         | Eigene Verbindung mit lesendem Benutzer                     | Dieselbe Datenbank (Prototyp, kleine Datenmengen)       |
| Wer legt `qd_*` an?                    | Flyway oder Liquibase (`initialize-schema: never`)          | Die Bibliothek beim Start (`always`, Standard)          |
| Wie entstehen Datasets?                | SQL-Migration oder Java-Registrierung mit festen IDs        | –                                                       |
| Wie authentifiziert sich das Frontend? | Bearer-Token (OAuth2/OIDC), Spring Security Resource Server | Session-Cookie bei gleichem Origin (dann CSRF beachten) |
| Gleicher Origin oder CORS?             | Gleicher Origin über Reverse Proxy                          | CORS mit `quasar-dashboard.cors.*`                      |

Voraussetzung ist eine Anwendung mit **Spring Boot 4.1.x** und **Java 21**. Die Bibliothek nutzt
Jackson 3 (`tools.jackson.*`) und die modularen Starter von Spring Boot 4; mit Spring Boot 3 ist sie
nicht kompatibel.

## Schritt 1: Abhängigkeit einbinden

Die Bibliothek bringt `spring-boot-starter-webmvc` und `spring-boot-starter-jdbc` als
API-Abhängigkeiten mit. Einen JDBC-Treiber und eine `DataSource`-Konfiguration liefert die
Anwendung.

### Variante A: aus einem Maven-Repository (empfohlen)

**Veröffentlichen.** Lokal für die eigene Maschine:

```bash
cd backend
./gradlew publishToMavenLocal
```

Für das Team in ein Firmen-Repository: Ergänze in `backend/build.gradle.kts` im Block
`plugins.withId("java-library") { … }` ein Ziel-Repository …

```kotlin
extensions.configure<PublishingExtension> {
    repositories {
        maven {
            name = "company"
            url = uri("https://nexus.example.com/repository/maven-snapshots/")
            credentials(PasswordCredentials::class) // companyUsername / companyPassword aus gradle.properties
        }
    }
}
```

… und veröffentliche mit `./gradlew publishAllPublicationsToCompanyRepository`. Für Releases setzt du
`version` in `backend/build.gradle.kts` auf eine feste Version.

**Einbinden mit Gradle (Kotlin DSL):**

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
    repositories {
        mavenCentral()
        mavenLocal() // bzw. das Firmen-Repository
    }
}
```

```kotlin
// build.gradle.kts
plugins {
    java
    id("org.springframework.boot") version "4.1.1"
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(21)
}

dependencies {
    implementation(platform("org.springframework.boot:spring-boot-dependencies:4.1.1"))
    implementation("de.jentsch.quasardashboard:quasar-dashboard-backend:0.1.0-SNAPSHOT")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    runtimeOnly("org.postgresql:postgresql")
    runtimeOnly("org.flywaydb:flyway-database-postgresql")
    runtimeOnly("com.h2database:h2") // local profile and tests (application.yml in step 6)

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.security:spring-security-test")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}
```

**Einbinden mit Maven:**

```xml
<parent>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-parent</artifactId>
  <version>4.1.1</version>
</parent>

<dependencies>
  <dependency>
    <groupId>de.jentsch.quasardashboard</groupId>
    <artifactId>quasar-dashboard-backend</artifactId>
    <version>0.1.0-SNAPSHOT</version>
  </dependency>
  <dependency>
    <groupId>org.postgresql</groupId>
    <artifactId>postgresql</artifactId>
    <scope>runtime</scope>
  </dependency>
</dependencies>
```

Die veröffentlichte POM importiert die Spring-Boot-BOM 4.1.1, die Versionen der Starter sind damit
festgelegt.

### Variante B: Composite Build aus dem Quellcode

Liegt das Repository neben deinem Projekt, bindet Gradle die Bibliothek direkt aus den Quellen ein,
ohne sie zu veröffentlichen. Änderungen an der Bibliothek wirken beim nächsten Build:

```kotlin
// settings.gradle.kts
includeBuild("../quasar-dashboard/backend")
```

Die Abhängigkeit in `build.gradle.kts` bleibt unverändert
(`de.jentsch.quasardashboard:quasar-dashboard-backend:0.1.0-SNAPSHOT`); Gradle ersetzt sie durch das
eingebundene Projekt. Das eignet sich für die gemeinsame Entwicklung von Bibliothek und Anwendung.

**Ergebnis von Schritt 1:** Die Anwendung startet, legt die Tabellen `qd_*` an und antwortet auf
`GET /api/v1/database/` mit `{"count":0,"ids":[],"result":[]}`. Liegt Spring Security bereits im
Klassenpfad, sperrt dessen Standardkonfiguration zunächst alle Endpunkte (401), bis Schritt 5 erledigt ist.

## Schritt 2: Metadaten-Schema verwalten

Standardmäßig führt die Bibliothek beim Start `schema.sql` aus (`CREATE TABLE IF NOT EXISTS`, also
idempotent). Das genügt für Prototypen. Sobald die Anwendung Migrationen nutzt, sollte das Schema
dort mitlaufen: Tabellen, Indizes und spätere Änderungen sind dann versioniert und reviewbar.

**Mit Flyway:**

1. Kopiere das Schema aus dem JAR in eine Migration:
   `de/jentsch/quasardashboard/metadata/schema.sql` →
   `src/main/resources/db/migration/V1__quasar_dashboard_metadata.sql`
   (im Repository unter `backend/quasar-dashboard-backend/src/main/resources/…`).
2. Schalte die Initialisierung der Bibliothek ab:

```yaml
quasar-dashboard:
  metadata:
    # the qd_* tables are created by Flyway (db/migration/V1__quasar_dashboard_metadata.sql)
    initialize-schema: never
```

Kopiere die Datei, statt sie aus dem JAR zu referenzieren: Ändert eine neue Version der Bibliothek
`schema.sql`, würde Flyway sonst über eine geänderte Prüfsumme stolpern. Schema-Änderungen späterer
Versionen stehen im CHANGELOG und kommen als neue Migration hinzu. Die Spalte `version` für das
optimistische Sperren etwa ergänzt eine bestehende Datenbank so:

```sql
-- src/main/resources/db/migration/V3__quasar_dashboard_version_columns.sql
ALTER TABLE qd_chart ADD COLUMN IF NOT EXISTS version BIGINT DEFAULT 1 NOT NULL;
ALTER TABLE qd_dashboard ADD COLUMN IF NOT EXISTS version BIGINT DEFAULT 1 NOT NULL;
```

Mit `initialize-schema: always` erledigt das `schema.sql` beim Start selbst.

**Mit Liquibase** gilt dasselbe: Datei kopieren und als `<sqlFile path="…"/>` in einem Changeset
einbinden, dazu `initialize-schema: never`.

Das Schema nutzt nur Standard-SQL (`GENERATED BY DEFAULT AS IDENTITY`, `TEXT`, `BOOLEAN`,
`CREATE INDEX IF NOT EXISTS`) und läuft auf PostgreSQL und H2. Die Tabellen haben das Präfix `qd_`
und kollidieren nicht mit eigenen Tabellen.

## Schritt 3: Analysedaten anbinden

### Variante A: alles in einer Datenbank

Ohne weitere Konfiguration fragt die Bibliothek alle Datasets über die primäre `DataSource` ab. Die
Fakten-Tabellen liegen dann neben `qd_*`, gern in eigenen Schemas (`schema_name` des Datasets). Das
ist einfach, aber der Anwendungsbenutzer darf dann auch die Fakten lesen, und schwere Abfragen
teilen sich den Connection-Pool mit der Anwendung.

### Variante B: eigene Verbindung für Analysedaten (empfohlen)

Lege einen zweiten Pool an und ordne ihm die logischen Datenbanken zu:

```java
package com.example.reporting;

import com.zaxxer.hikari.HikariDataSource;
import de.jentsch.quasardashboard.datasource.AnalyticsDataSourceProvider;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.jdbc.DataSourceBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Analytic queries run on the warehouse, the metadata stays in the application database. */
@Configuration
class WarehouseConfiguration {

    /** Second connection pool; not a default candidate, so spring.datasource stays the primary one. */
    @Bean(defaultCandidate = false)
    @Qualifier("warehouse")
    @ConfigurationProperties("app.warehouse")
    HikariDataSource warehouseDataSource() {
        return DataSourceBuilder.create().type(HikariDataSource.class).build();
    }

    /** Logical database "warehouse" (qd_database.database_name) → warehouse pool, everything else → primary. */
    @Bean
    AnalyticsDataSourceProvider analyticsDataSources(DataSource dataSource, @Qualifier("warehouse") DataSource warehouse) {
        return database -> switch (database.databaseName()) {
            case "warehouse" -> warehouse;
            default -> dataSource;
        };
    }
}
```

```yaml
app:
  warehouse:
    jdbc-url: jdbc:postgresql://dwh.internal:5432/dwh
    username: qd_reader
    password: ${WAREHOUSE_PASSWORD}
    maximum-pool-size: 10
    # every session in UTC (see below)
    connection-init-sql: SET TIME ZONE 'UTC'
```

Worauf es ankommt:

- **`@Bean(defaultCandidate = false)`** sorgt dafür, dass der zweite Pool nirgends per Typ injiziert
  wird. Die Auto-Konfiguration von `spring.datasource` bleibt aktiv, Flyway und die Bibliothek
  verwenden weiter die primäre Datenbank. Ohne diese Angabe wäre der Warehouse-Pool ein gewöhnlicher
  `DataSource`-Kandidat: Die Auto-Konfiguration der primären Datenbank zöge sich zurück, und Flyway
  sowie die Metadaten landeten in der falschen Datenbank oder scheiterten an mehrdeutigen Kandidaten.
- **`jdbc-url` statt `url`:** Die Properties werden direkt an `HikariDataSource` gebunden, dessen
  Eigenschaft `jdbcUrl` heißt. Alle Hikari-Einstellungen (`maximum-pool-size`,
  `connection-init-sql` …) stehen auf derselben Ebene.
- Der Provider bekommt eine `DatabaseRef` (ID und `database_name`). Das Ergebnis wird je
  `DataSource` gecacht, um den Dialekt zu bestimmen. Gib also für dieselbe Datenbank immer dieselbe
  Instanz zurück und erzeuge keine neuen Pools pro Aufruf.

**Lesender Datenbankbenutzer (PostgreSQL):**

```sql
CREATE ROLE qd_reader LOGIN PASSWORD '…';
GRANT CONNECT ON DATABASE dwh TO qd_reader;
GRANT USAGE ON SCHEMA shop TO qd_reader;
GRANT SELECT ON shop.orders, shop.customers TO qd_reader;   -- nur freigegebene Tabellen
ALTER ROLE qd_reader SET default_transaction_read_only = on;
ALTER ROLE qd_reader SET statement_timeout = '30s';         -- schützt vor teuren Abfragen
```

Damit ist die Datenbank selbst die letzte Verteidigungslinie: Selbst ein fehlerhaft registrierter
Metrik-Ausdruck kann nichts ändern und nur freigegebene Tabellen lesen.

**Zeitzone:** Die Bibliothek rechnet durchgehend in UTC. Für Spalten vom Typ `timestamp` (UTC-
Wandzeit) spielt die Session-Zeitzone keine Rolle. Bei `timestamptz` interpretiert PostgreSQL
Filtergrenzen und Zeitraster in der Session-Zeitzone, und PgJDBC setzt diese auf die Zeitzone der
JVM. Setze daher die Session auf UTC, entweder per `connection-init-sql: SET TIME ZONE 'UTC'` oder
für die ganze JVM mit `-Duser.timezone=UTC`. Eine Rolleneinstellung (`ALTER ROLE … SET timezone`)
reicht nicht, weil der Treiber sie beim Verbindungsaufbau überschreibt.

**Groß- und Kleinschreibung von Spalten:** Die Engine setzt Tabellen- und Spaltennamen in
Anführungszeichen (`"order_date"`). `column_name` im Dataset muss deshalb exakt dem Namen in der
Datenbank entsprechen; bei PostgreSQL sind ungequotet angelegte Spalten klein geschrieben.
Gespeicherte Metriken (`SUM(amount)`) stehen ungequotet im SQL. Bei H2 brauchst du deshalb
`DATABASE_TO_LOWER=TRUE` in der JDBC-URL, damit beide Schreibweisen zusammenpassen.

## Schritt 4: Datasets registrieren

Datasets bestimmen, **welche Tabellen und Spalten** das Frontend abfragen darf. Sie sind deshalb
nicht über REST änderbar, sondern Teil des Codes oder der Migrationen. Beide folgenden Wege sind
idempotent und laufen auf jeder Umgebung gleich.

### Variante A: als SQL-Migration

Dataset-Definitionen werden wie Schema-Änderungen behandelt: reviewt, versioniert, identisch in
Test und Produktion.

```sql
-- src/main/resources/db/migration/V2__register_customers_dataset.sql
-- Dataset definitions as migrations: reviewed, versioned and identical on every environment.
-- Explicit ids; databases and datasets are never created through the REST API.
INSERT INTO qd_database (id, database_name, backend) VALUES (1, 'warehouse', 'postgresql');

INSERT INTO qd_dataset (id, database_id, table_name, schema_name, description, main_dttm_col, changed_on)
VALUES (2, 1, 'customers', 'shop', 'Customer master data.', 'signup_date', TIMESTAMP '2026-01-01 00:00:00');

INSERT INTO qd_dataset_column
    (dataset_id, sort_order, column_name, verbose_name, column_type, type_generic, is_dttm, groupby, filterable, description)
VALUES (2, 0, 'customer_id', 'Customer', 'BIGINT', 0, FALSE, FALSE, TRUE, NULL),
       (2, 1, 'signup_date', NULL, 'DATE', 2, TRUE, TRUE, TRUE, NULL),
       (2, 2, 'segment', NULL, 'VARCHAR', 1, FALSE, TRUE, TRUE, 'B2B or B2C');

INSERT INTO qd_dataset_metric (dataset_id, sort_order, metric_name, verbose_name, expression, d3format, description)
VALUES (2, 0, 'customers', 'Customers', 'COUNT(DISTINCT customer_id)', ',d', NULL);
```

- Vergib **feste IDs** für Datenbanken und Datasets. Charts verweisen per `datasource_id` auf
  Datasets, Dashboards per Chart-ID auf Charts. Feste IDs halten diese Verweise über Umgebungen
  hinweg stabil.
- Spalten und Metriken brauchen keine ID; `sort_order` bestimmt die Reihenfolge in der API.
- **Ändern** heißt: eine neue Migration mit `UPDATE`/`INSERT`/`DELETE` auf `qd_dataset_column` bzw.
  `qd_dataset_metric`. Die Bibliothek cacht Datasets im Speicher; nach einem Neustart sind
  Änderungen aktiv. Wer zur Laufzeit ändert, ruft danach `DatasetRepository.evictCache()` auf.

### Variante B: in Java beim Start

```java
package com.example.reporting;

import static de.jentsch.quasardashboard.model.Models.NUMERIC;
import static de.jentsch.quasardashboard.model.Models.STRING;
import static de.jentsch.quasardashboard.model.Models.TEMPORAL;

import de.jentsch.quasardashboard.metadata.DatabaseRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository;
import de.jentsch.quasardashboard.metadata.DatasetRepository.ColumnDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.DatasetDefinition;
import de.jentsch.quasardashboard.metadata.DatasetRepository.MetricDefinition;
import java.time.Instant;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registers the databases and datasets the dashboards may query. Idempotent: fixed ids, only
 * missing entries are inserted, so it runs on every start.
 */
@Component
class DashboardCatalog implements ApplicationRunner {

    static final long WAREHOUSE = 1;
    static final long ORDERS = 1;

    private final DatabaseRepository databases;
    private final DatasetRepository datasets;

    DashboardCatalog(DatabaseRepository databases, DatasetRepository datasets) {
        this.databases = databases;
        this.datasets = datasets;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (databases.find(WAREHOUSE).isEmpty()) databases.insert(WAREHOUSE, "warehouse", "postgresql");
        if (!datasets.exists(ORDERS)) {
            datasets.insert(new DatasetDefinition(
                    ORDERS,
                    WAREHOUSE,
                    "orders",
                    "shop",
                    "One row per order line.",
                    "order_date",
                    List.of(
                            ColumnDefinition.of("order_date", "TIMESTAMP", TEMPORAL),
                            ColumnDefinition.of("region", "VARCHAR", STRING),
                            new ColumnDefinition("customer_id", "Customer", "BIGINT", NUMERIC, false, false, true, null),
                            ColumnDefinition.of("amount", "NUMERIC(12,2)", NUMERIC)),
                    List.of(
                            new MetricDefinition("orders", "Orders", "COUNT(*)", ",d", null),
                            new MetricDefinition("revenue", "Revenue", "SUM(amount)", "€,.2f", "Net revenue")),
                    Instant.parse("2026-01-01T00:00:00Z")));
        }
    }
}
```

- `@Transactional` macht die Registrierung atomar. Ein Dataset ist mehrere Inserts in vier Tabellen,
  ohne Transaktion bliebe bei einem Fehler ein halbes Dataset zurück.
- `ColumnDefinition.of(name, type, typeGeneric)` setzt `groupby` und `filterable` auf `true` und
  `is_dttm` bei zeitlichen Spalten. Für Kennungen wie `customer_id` lohnt der volle Konstruktor:
  filterbar, aber nicht gruppierbar.
- Diese Variante legt nur **fehlende** Einträge an. Um ein bestehendes Dataset zu ändern, nutze eine
  Migration (Variante A) oder lösche die Zeilen gezielt und rufe danach `evictCache()` auf.

### Spalten richtig beschreiben

| Datenbanktyp                                | `type_generic`   | `is_dttm` | Wirkung im Frontend und in der Engine                             |
| ------------------------------------------- | ---------------- | --------- | ----------------------------------------------------------------- |
| `SMALLINT`, `INTEGER`, `BIGINT`             | `0` (`NUMERIC`)  | `false`   | `SUM`/`AVG`/`MIN`/`MAX` erlaubt, Vergleichsfilter numerisch       |
| `NUMERIC(p,s)`, `DECIMAL`, `DOUBLE`, `REAL` | `0` (`NUMERIC`)  | `false`   | wie oben; Ergebnisse auf 15 signifikante Stellen gerundet         |
| `VARCHAR`, `TEXT`, `CHAR`                   | `1` (`STRING`)   | `false`   | Sortierung und `<`/`>` nach Codepoints, `LIKE`/`ILIKE`, Suchfeld  |
| `TIMESTAMP`, `TIMESTAMPTZ`, `DATE`          | `2` (`TEMPORAL`) | `true`    | Zeitachse, Zeitbereich, Zeitraster; Werte als Epoch-Millisekunden |
| `BOOLEAN`                                   | `3` (`BOOLEAN`)  | `false`   | `IS TRUE`/`IS FALSE`, Werte als `true`/`false`                    |

- `column_type` ist reine Information für die Oberfläche. Die Engine entscheidet anhand von
  `type_generic`.
- `main_dttm_col` ist die Zeitspalte, auf die ein `time_range` ohne `granularity` wirkt. Setze sie für
  jedes Dataset mit Zeitbezug.
- `verbose_name` und `description` erscheinen in der Oberfläche. `d3format` (z. B. `,.2f`, `€,.2f`,
  `.1%`) formatiert die Metrik in Charts.

## Schritt 5: Absichern

Die Bibliothek prüft keine Identitäten. Lege eine `SecurityFilterChain` vor die API. Das Beispiel
nutzt Bearer-Token (JWT) eines Identity Providers mit zwei Rollen: **Viewer** lesen und fragen ab,
**Editoren** ändern zusätzlich Charts und Dashboards.

```java
package com.example.reporting;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/** The dashboard API: bearer tokens, viewers read and query, editors change charts and dashboards. */
@Configuration
class SecurityConfiguration {

    @Bean
    SecurityFilterChain dashboardApi(HttpSecurity http) throws Exception {
        return http
                .securityMatcher("/api/v1/**")
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/v1/**").hasAnyRole("VIEWER", "EDITOR")
                        // POST, but read-only: chart data and CSV export
                        .requestMatchers(HttpMethod.POST, "/api/v1/chart/data").hasAnyRole("VIEWER", "EDITOR")
                        .anyRequest().hasRole("EDITOR"))
                .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // no cookies, no CSRF: the frontend sends a bearer token
                .csrf(csrf -> csrf.disable())
                // preflight requests are answered by the CORS mapping of quasar-dashboard.cors.*
                .cors(Customizer.withDefaults())
                .build();
    }
}
```

Weicht `quasar-dashboard.api-prefix` vom Standard ab, nimm das Präfix aus
`QuasarDashboardProperties.getApiPrefix()` statt `/api/v1` fest zu schreiben. Die Beispielanwendung
zeigt das; der Test `CustomApiPrefixTest` prüft es.

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          # keys of the identity provider (fetched on the first request)
          jwk-set-uri: https://idp.example.com/realms/bi/protocol/openid-connect/certs
          # "roles": ["EDITOR"] in the token → ROLE_EDITOR
          authorities-claim-name: roles
          authority-prefix: ROLE_
```

**Rechtematrix der API:**

| Endpunkt                                                    | Methode  | Art                  | Rolle im Beispiel |
| ----------------------------------------------------------- | -------- | -------------------- | ----------------- |
| `/database/**`, `/dataset/**`, `/chart/**`, `/dashboard/**` | `GET`    | lesen                | Viewer, Editor    |
| `/chart/data`                                               | `POST`   | lesen (Abfrage, CSV) | Viewer, Editor    |
| `/chart/`, `/dashboard/`                                    | `POST`   | anlegen              | Editor            |
| `/chart/{id}`, `/dashboard/{id}`, `/dashboard/{id}/filters` | `PUT`    | ändern               | Editor            |
| `/chart/{id}`, `/dashboard/{id}`                            | `DELETE` | löschen              | Editor            |

Hinweise:

- **`POST /chart/data` ist lesend.** Die Abfrage steht im Body, deshalb ist es ein `POST`. Wer pauschal
  „POST nur für Editoren“ konfiguriert, sperrt Viewer aus jedem Chart aus.
- **CSRF** ist bei Bearer-Token unnötig, weil der Browser kein Token automatisch mitschickt. Nutzt du
  stattdessen Session-Cookies, lass CSRF an. Dann muss das Frontend den Token-Header über eine eigene
  `fetch`-Funktion setzen.
- **CORS und Security:** `.cors(Customizer.withDefaults())` lässt Spring Security die CORS-Konfiguration
  von Spring MVC verwenden, also die Zuordnung aus `quasar-dashboard.cors.*`. Preflight-Requests
  (`OPTIONS`) kommen so ohne Token durch. Fehlt `.cors(…)`, beantwortet die Filterkette den Preflight
  mit 401, und der Browser blockiert jede Abfrage.
- **Fehlerkörper:** 401 und 403 erzeugt Spring Security, nicht die Bibliothek, also ohne
  Superset-Fehlerkörper. Das Frontend wertet den Statuscode aus und kommt damit zurecht.
- **Feinere Rechte**, etwa auf Dataset-Ebene, lassen sich nicht über URL-Muster ausdrücken, weil die
  Dataset-ID bei `POST /chart/data` im Body steht. Trenne sensible Daten über eigene logische
  Datenbanken mit eigenen Datenbankbenutzern (Schritt 3) oder über Sichten (Views), die nur erlaubte
  Zeilen enthalten. Wer mehr braucht, findet in [Kapitel 8](08-erweitern.md#84-zugriffsregeln-je-dataset) ein Muster.

## Schritt 6: Konfiguration zusammenführen

Die `application.yml` der
[Beispielanwendung](../../backend/examples/reporting-service/src/main/resources/application.yml)
(lokal mit H2, in Produktion per Profil oder Umgebungsvariablen auf PostgreSQL umgestellt):

```yaml
spring:
  datasource:
    # metadata (qd_* tables) and the application's own tables
    url: jdbc:h2:mem:app;DB_CLOSE_DELAY=-1
    username: sa
    password: ''
  security:
    oauth2:
      resourceserver:
        jwt:
          jwk-set-uri: https://idp.example.com/realms/bi/protocol/openid-connect/certs
          authorities-claim-name: roles
          authority-prefix: ROLE_

app:
  warehouse:
    # analytic data, read-only user in production
    jdbc-url: jdbc:h2:mem:warehouse;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1
    username: sa
    password: ''

quasar-dashboard:
  api-prefix: /api/v1
  metadata:
    initialize-schema: never
  cache:
    time-to-live: 2m
  cors:
    allowed-origins: https://bi.example.com
    allowed-headers: Content-Type, Authorization
```

Alle Properties erklärt [Kapitel 4](04-konfiguration.md#41-properties).

## Schritt 7: Frontend anbinden

Im Frontend zeigen `baseUrl` und `apiPrefix` auf die Anwendung. Das Token setzt eine eigene
`fetch`-Funktion (siehe
[Entwicklerhandbuch, Kapitel 3.2](../developer-guide/03-konfiguration.md#32-authentifizierung)):

```ts
createQuasarDashboard({
  baseUrl: 'https://api.example.com',
  apiPrefix: '/api/v1',
  fetch: async (input, init) => {
    const headers = new Headers(init?.headers)
    headers.set('Authorization', `Bearer ${await auth.validAccessToken()}`)
    return fetch(input, { ...init, headers })
  },
})
```

**Gleicher Origin statt CORS:** Liefert ein Reverse Proxy Frontend und API unter derselben Domain aus
(z. B. `/` → statische Dateien, `/api/` → Spring Boot), setzt du im Frontend `baseUrl: ''` und lässt
`quasar-dashboard.cors.allowed-origins` leer. Es gibt dann keine Preflight-Requests und eine
Fehlerquelle weniger.

## Schritt 8: Integration testen

Ein Integrationstest prüft genau die Stellen, an denen Bibliothek und Anwendung zusammentreffen:
Schema, Registrierung, Routing der Datenquelle, Rechte und CORS. Die Rollen kommen über
`SecurityMockMvcRequestPostProcessors.jwt()`, ein echter Identity Provider ist nicht nötig.

```java
@SpringBootTest
@AutoConfigureMockMvc
class DashboardApiIntegrationTest {

    private static final String REVENUE_BY_REGION = """
            {"datasource": {"id": 1, "type": "table"},
             "queries": [{"columns": ["region"], "metrics": ["revenue"], "orderby": [["revenue", false]]}],
             "result_format": "json", "result_type": "full"}""";

    @Autowired
    MockMvc mvc;

    @Autowired
    @Qualifier("warehouse")
    DataSource warehouse;

    @BeforeEach
    void warehouseRows() {
        JdbcTemplate jdbc = new JdbcTemplate(warehouse);
        jdbc.execute("CREATE SCHEMA IF NOT EXISTS shop");
        jdbc.execute("CREATE TABLE IF NOT EXISTS shop.orders (order_date TIMESTAMP, region VARCHAR(20), customer_id BIGINT, amount NUMERIC(12,2))");
        jdbc.execute("DELETE FROM shop.orders");
        jdbc.update("INSERT INTO shop.orders VALUES (TIMESTAMP '2026-03-01 10:00:00', 'EMEA', 1, 100.50), "
                + "(TIMESTAMP '2026-03-02 11:00:00', 'EMEA', 2, 20.25), (TIMESTAMP '2026-03-03 12:00:00', 'AMER', 3, 300.00)");
    }

    private static JwtRequestPostProcessor viewer() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_VIEWER"));
    }

    private static JwtRequestPostProcessor editor() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_EDITOR"));
    }

    @Test
    void viewersReadAndQueryTheWarehouse() throws Exception {
        mvc.perform(get("/api/v1/dataset/1").with(viewer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.database.database_name").value("warehouse"));
        mvc.perform(post("/api/v1/chart/data").with(viewer()).contentType(MediaType.APPLICATION_JSON).content(REVENUE_BY_REGION))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].data[0].region").value("AMER"))
                .andExpect(jsonPath("$.result[0].data[0].revenue").value(300))
                .andExpect(jsonPath("$.result[0].data[1].revenue").value(120.75));
    }

    @Test
    void onlyEditorsChangeCharts() throws Exception {
        String chart = """
                {"slice_name": "Revenue by region", "viz_type": "bar", "datasource_id": 1, "datasource_type": "table",
                 "params": {"metrics": ["revenue"], "groupby": ["region"]}}""";
        mvc.perform(post("/api/v1/chart/").with(viewer()).contentType(MediaType.APPLICATION_JSON).content(chart))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/chart/").with(editor()).contentType(MediaType.APPLICATION_JSON).content(chart))
                .andExpect(status().isCreated());
    }

    @Test
    void anonymousRequestsAreRejected() throws Exception {
        mvc.perform(get("/api/v1/dashboard/")).andExpect(status().isUnauthorized());
    }

    @Test
    void preflightRequestsNeedNoToken() throws Exception {
        mvc.perform(options("/api/v1/chart/data")
                        .header("Origin", "https://bi.example.com")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Authorization, Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://bi.example.com"));
    }

    @Test
    void registrationIsIdempotent(@Autowired DashboardCatalog catalog) {
        catalog.run(null); // second run: nothing new
        // … COUNT(*) on qd_database and qd_dataset_column unchanged
    }
}
```

Imports: `SecurityMockMvcRequestPostProcessors.jwt`, `MockMvcRequestBuilders.get/post/options`,
`MockMvcResultMatchers.status/jsonPath/header` sowie
`org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc` (Paket von Spring Boot 4).
Weitere Muster: [Kapitel 9.4](09-testen.md#94-tests-in-der-host-anwendung). Der vollständige Test
mit Dataset-Rechten, Flyway-Prüfung und Metrik-Check steht in
[`DashboardApiIntegrationTest`](../../backend/examples/reporting-service/src/test/java/com/example/reporting/DashboardApiIntegrationTest.java).

## Schritt 9: In Betrieb nehmen

- **Logging:** `logging.level.de.jentsch.quasardashboard.query.QueryExecutor=DEBUG` schreibt jedes
  ausgeführte SQL ins Log. Datenbankfehler loggt die Bibliothek als `WARN`, unerwartete Fehler als
  `ERROR`, jeweils mit Stacktrace.
- **Zustandsprüfung:** Mit Spring Boot Actuator überwacht der `db`-Health-Indicator die
  Datenbankverbindung. Für den Warehouse-Pool kannst du bei Bedarf einen eigenen `HealthIndicator`
  registrieren.
- **Mehrere Instanzen** sind ohne Weiteres möglich. Der Zustand liegt in der Datenbank; Ergebnis-Cache
  und Dataset-Cache sind pro Instanz und laufen über TTL bzw. Neustart aus.
- **Lastgrenzen:** `row_limit` ist auf 50 000 Zeilen begrenzt (auch ohne Angabe;
  `query.max-row-limit` senkt das), ein Request trägt höchstens 100 Abfragen. Jede SQL-Anweisung
  bricht nach `query.timeout` (Standard 30 s) mit 504 ab; ein `statement_timeout` des lesenden
  Benutzers schützt zusätzlich gegen Zugriffe außerhalb der Bibliothek. Die Poolgröße der
  Analyse-Verbindung begrenzt die Parallelität.
- **Fehlermeldungen:** Datenbankfehler erscheinen in der Antwort nur als Referenz, die Details stehen
  im Log. Lass `expose-database-errors` in Produktion aus.
- **Gleichzeitiges Bearbeiten:** Charts und Dashboards tragen eine `version`; wer auf einem veralteten
  Stand speichert, bekommt 409 statt die Änderung eines anderen zu überschreiben
  ([Kapitel 5.2](05-rest-api.md#gleichzeitiges-bearbeiten-version)).
- **Zeit:** Lass `quasar-dashboard.fixed-now` in Produktion leer. Die Property fixiert auch
  `changed_on` beim Speichern und ist nur für Demos und Tests gedacht.

## Checkliste

- [ ] Spring Boot 4.1.x, Java 21, Abhängigkeit `quasar-dashboard-backend` eingebunden
- [ ] `qd_*` per Flyway/Liquibase (`initialize-schema: never`) oder bewusst automatisch
- [ ] Analyse-Datenbank: eigener Pool, lesender Benutzer, `statement_timeout`, Session in UTC
- [ ] Datasets mit festen IDs als Migration oder idempotente Registrierung
- [ ] Spaltennamen exakt wie in der Datenbank, `type_generic` und `main_dttm_col` gesetzt
- [ ] Gespeicherte Metriken reviewt (SQL der Zieldatenbank, nur Aggregatausdrücke)
- [ ] `SecurityFilterChain` für `/api/v1/**`: `POST /chart/data` für Leser freigegeben
- [ ] CORS über `quasar-dashboard.cors.*` + `.cors()` oder gleicher Origin
- [ ] Frontend: `baseUrl`, `apiPrefix`, Token im eigenen `fetch`
- [ ] Integrationstest für Rechte, CORS und eine Beispielabfrage
- [ ] `fixed-now` in Produktion leer, SQL-Logging nur bei Bedarf

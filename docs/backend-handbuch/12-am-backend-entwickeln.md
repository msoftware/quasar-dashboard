# 12. Am Backend entwickeln

Dieses Kapitel ist das Arbeitshandbuch für alle, die am Code in `backend/` arbeiten. Es beschreibt
die Entwicklungsumgebung, den Gradle-Build, die Demo-App, das Zusammenspiel mit dem Frontend über den
Dev-Proxy, Debugging, PostgreSQL, die Beispieldaten und den Ablauf einer Änderung bis zum Commit.

Wie der Code aufgebaut ist, steht in [Kapitel 7](07-architektur-und-code.md), wie getestet wird in
[Kapitel 9](09-testen.md). Dieses Kapitel verweist dorthin, statt es zu wiederholen.

**Inhalt**

- [12.1 Die Entwicklungslandschaft](#121-die-entwicklungslandschaft)
- [12.2 Einrichtung](#122-einrichtung)
- [12.3 Der Gradle-Build](#123-der-gradle-build)
- [12.4 Die Demo-App](#124-die-demo-app)
- [12.5 Frontend und Backend zusammen: Dev-Proxy](#125-frontend-und-backend-zusammen-dev-proxy)
- [12.6 Der tägliche Ablauf](#126-der-tägliche-ablauf)
- [12.7 Debuggen und untersuchen](#127-debuggen-und-untersuchen)
- [12.8 Mit PostgreSQL entwickeln](#128-mit-postgresql-entwickeln)
- [12.9 Beispieldaten und Orakel-Fixtures](#129-beispieldaten-und-orakel-fixtures)
- [12.10 Die Beispielanwendung](#1210-die-beispielanwendung)
- [12.11 Checklisten für typische Änderungen](#1211-checklisten-für-typische-änderungen)
- [12.12 Probleme in der Entwicklungsumgebung](#1212-probleme-in-der-entwicklungsumgebung)

## 12.1 Die Entwicklungslandschaft

Beim Entwickeln laufen bis zu drei Prozesse: der Vite-Dev-Server des Frontends, das Demo-Backend
und eine Datenbank. Ohne Backend beantwortet das Mock-Backend die API direkt im Browser.

```mermaid
flowchart LR
  browser[Browser<br/>localhost:9000]
  subgraph vite[Quasar-Dev-Server apps/demo]
    app[Demo-App<br/>HMR]
    proxy[Dev-Proxy /api<br/>QD_API_PROXY]
  end
  subgraph boot[Demo-Backend :8080]
    lib[quasar-dashboard-backend]
    sample[Beispieldaten]
  end
  msw[MSW-Mock-Backend<br/>im Browser]
  h2[(H2 im Speicher<br/>oder PostgreSQL)]
  browser --> app
  browser -->|/api/v1/…| proxy
  proxy -->|ohne Origin-Header| lib
  browser -. VITE_MOCK_API=true .-> msw
  lib --> h2
  sample -->|beim Start| h2
```

| Baustein                              | Ort                                            | Rolle                                                                         |
| ------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| Bibliothek `quasar-dashboard-backend` | `backend/quasar-dashboard-backend`             | Der Code, an dem du arbeitest: REST-API, Metadaten, Query-Engine              |
| Beispieldaten                         | `backend/quasar-dashboard-backend-sample-data` | 4 Fakten-Tabellen, 4 Datasets, 10 Charts, 3 Dashboards (aus dem Mock-Backend) |
| Demo-Backend                          | `backend/quasar-dashboard-backend-demo`        | Lauffähige Spring-Boot-App: Bibliothek plus Beispieldaten auf H2/PostgreSQL   |
| Beispielanwendung                     | `backend/examples/reporting-service`           | Eigener Gradle-Build: so bindet eine Host-Anwendung die Bibliothek ein        |
| Mock-Backend                          | `packages/mock-backend`                        | Spezifikation und Referenz-Engine, Quelle der Beispieldaten und Orakel-Fälle  |
| Demo-App (Frontend)                   | `apps/demo`                                    | Quasar-App, die das Backend über den Dev-Proxy oder direkt aufruft            |

Standard-Ports:

| Port | Prozess                                                                  |
| ---- | ------------------------------------------------------------------------ |
| 8080 | Demo-Backend (`server.port`)                                             |
| 9000 | Quasar-Dev-Server; ist der Port belegt, nimmt Quasar den nächsten freien |
| 5005 | Debug-Port bei `bootRun --debug-jvm`                                     |
| 5432 | PostgreSQL, wenn du das Profil `postgres` nutzt                          |

## 12.2 Einrichtung

### Werkzeuge

| Werkzeug      | Version         | Wofür                                                                        |
| ------------- | --------------- | ---------------------------------------------------------------------------- |
| JDK           | 21              | Kompilieren, Tests, Demo-Backend                                             |
| Gradle        | – (Wrapper)     | `backend/gradlew` lädt Gradle 9.8 beim ersten Aufruf, keine Installation     |
| Node.js, pnpm | Node ≥ 22, pnpm | Frontend, Mock-Backend, Export der Beispieldaten, Format- und Lint-Prüfung   |
| Git           | –               | Versionsverwaltung                                                           |
| PostgreSQL    | ≥ 14 (optional) | Nur zum manuellen Testen mit dem Profil `postgres`; die Tests brauchen keins |
| Docker        | – (optional)    | Bequemer Weg zu einem lokalen PostgreSQL                                     |

**Das JDK 21 muss installiert sein.** Der Build legt die Java-Version über eine Gradle-Toolchain fest,
lädt aber kein JDK herunter (kein Toolchain-Resolver konfiguriert). Gradle findet installierte JDKs
über `JAVA_HOME`, den `PATH` und die üblichen Installationsverzeichnisse. Prüfen:

```bash
cd backend
./gradlew -version          # zeigt Gradle- und JVM-Version
./gradlew javaToolchains    # listet die gefundenen JDKs
```

Nach dem Klonen einmal die Node-Abhängigkeiten installieren:

```bash
pnpm install                # im Repository-Wurzelverzeichnis
```

### Windows und PowerShell

Alle Befehle dieses Handbuchs sind in Bash-Syntax geschrieben. In PowerShell gilt:

| Bash                                | PowerShell                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| `./gradlew build`                   | `.\gradlew build` (ruft `gradlew.bat` auf)                                                       |
| `VAR=wert befehl`                   | `$env:VAR = "wert"; befehl`                                                                      |
| Variable gilt nur für diesen Befehl | Variable gilt für die **ganze Sitzung**, bis `Remove-Item Env:VAR`                               |
| `--args='--server.port=8082'`       | `--args="--server.port=8082"`                                                                    |
| `curl -X POST … -d '{"a":1}'`       | `Invoke-RestMethod -Method Post -ContentType application/json -Body '{"a":1}' …` oder `curl.exe` |

In Git Bash funktionieren die Bash-Befehle unverändert.

### IDE

**IntelliJ IDEA:** Öffne den Ordner `backend/` (nicht das Repository-Wurzelverzeichnis) und
importiere ihn als Gradle-Projekt. Unter _Settings → Build Tools → Gradle_ sollte _Gradle JVM_ auf
ein JDK 21 zeigen. Starte `DemoApplication` über das Run-Symbol neben `main`. Programmargumente
wie `--server.port=8082` trägst du in der Run-Konfiguration ein. Die Beispielanwendung ist ein
eigener Build: Füge sie bei Bedarf über _Link Gradle Project_ hinzu
(`backend/examples/reporting-service/build.gradle.kts`).

**VS Code:** Installiere das _Extension Pack for Java_ und das _Spring Boot Extension Pack_, öffne
`backend/` als Ordner und lass die Gradle-Erweiterung das Projekt importieren. `DemoApplication`
startet über _Run | Debug_ über der `main`-Methode.

Beide IDEs übernehmen die Compiler-Einstellungen aus Gradle nur teilweise. Maßgeblich ist, dass
`./gradlew build` auf der Kommandozeile grün ist.

## 12.3 Der Gradle-Build

### Aufbau

```text
backend/
├── settings.gradle.kts        drei Module, nur mavenCentral (FAIL_ON_PROJECT_REPOS)
├── build.gradle.kts           gemeinsame Regeln für alle Module (siehe unten)
├── gradle/libs.versions.toml  Versionskatalog: Spring Boot, embedded-postgres
├── gradlew, gradlew.bat       Wrapper (Gradle 9.8)
├── quasar-dashboard-backend/              java-library, Abdeckungsprüfung
├── quasar-dashboard-backend-sample-data/  java-library
├── quasar-dashboard-backend-demo/         Spring-Boot-Plugin (bootRun, bootJar)
└── examples/reporting-service/            eigener Build, nicht in settings.gradle.kts
```

Die gemeinsamen Regeln in `backend/build.gradle.kts` gelten für jedes Modul:

| Regel                                     | Wirkung                                                                                      |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| Toolchain Java 21, `withSourcesJar()`     | Kompiliert immer mit 21, unabhängig vom JDK, mit dem Gradle läuft                            |
| BOM `spring-boot-dependencies`            | Versionen aller Spring- und Test-Abhängigkeiten kommen von Spring Boot 4.1.1                 |
| `-parameters`                             | Parameternamen zur Laufzeit (Spring-Bindung von Records und Pfadvariablen)                   |
| `-Xlint:all,-processing,-serial -Werror`  | **Jede Compiler-Warnung bricht den Build ab**: unbenutzte Casts, Raw Types, veraltete APIs … |
| Tests: `user.timezone=UTC`, Locale en-US  | Ergebnisse hängen nie von Zeitzone oder Sprache des Rechners ab                              |
| JaCoCo-Bericht nach jedem Testlauf        | `build/reports/jacoco/test/html/index.html` je Modul                                         |
| `maven-publish` für `java-library`-Module | Bibliothek und Beispieldaten lassen sich veröffentlichen, die Demo nicht                     |

Die Bibliothek prüft zusätzlich die Abdeckung (`jacocoTestCoverageVerification`: Zeilen ≥ 90 %,
Zweige ≥ 80 %). `check` und damit `build` hängen davon ab.

Gruppe und Version stehen für alle Module in `backend/build.gradle.kts`
(`de.jentsch.quasardashboard`, `0.1.0-SNAPSHOT`). Neue Abhängigkeiten trägst du im Versionskatalog
ein. Liefert die Spring-Boot-BOM die Version, bleibt sie im Katalog weg.

### Wichtige Aufgaben

Alle Befehle laufen im Verzeichnis `backend/`.

| Befehl                                                                              | Wirkung                                                                    |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `./gradlew build`                                                                   | Kompilieren, alle Tests (H2 und PostgreSQL), Abdeckungsprüfung, JARs       |
| `./gradlew :quasar-dashboard-backend:test`                                          | Nur die Tests der Bibliothek                                               |
| `./gradlew :quasar-dashboard-backend:test --tests '*TimeRangeTest'`                 | Einzelne Testklasse (Muster wie `'*ChartDataApiTest.rejects*'` gehen auch) |
| `./gradlew :quasar-dashboard-backend-demo:bootRun`                                  | Demo-Backend starten                                                       |
| `./gradlew :quasar-dashboard-backend-demo:bootJar`                                  | Ausführbares JAR unter `quasar-dashboard-backend-demo/build/libs/`         |
| `./gradlew publishToMavenLocal`                                                     | Bibliothek und Beispieldaten nach `~/.m2` (für Host-Projekte)              |
| `./gradlew -p examples/reporting-service build`                                     | Beispielanwendung bauen und testen ([12.10](#1210-die-beispielanwendung))  |
| `./gradlew -t :quasar-dashboard-backend:test --tests '*QueryUnitTest'`              | Dauerlauf: wiederholt die Tests bei jeder gespeicherten Änderung           |
| `./gradlew :quasar-dashboard-backend:test --rerun`                                  | Tests erneut ausführen, obwohl sich nichts geändert hat                    |
| `./gradlew :quasar-dashboard-backend:dependencies --configuration runtimeClasspath` | Abhängigkeitsbaum                                                          |
| `./gradlew --stop`                                                                  | Gradle-Daemons beenden (hilft bei gesperrten Dateien unter Windows)        |

Berichte nach einem Testlauf:

- Tests: `quasar-dashboard-backend/build/reports/tests/test/index.html`
- Abdeckung: `quasar-dashboard-backend/build/reports/jacoco/test/html/index.html`

Der erste Build lädt die Binärdateien für das eingebettete PostgreSQL 18 der Tests herunter
(`io.zonky.test`). Danach liegen sie im Gradle-Cache, Docker ist nicht nötig.

## 12.4 Die Demo-App

`quasar-dashboard-backend-demo` ist die kleinste mögliche Host-Anwendung: eine Klasse und eine
`application.yml`. Sie dient zum Ausprobieren, zum manuellen Testen von Änderungen und als Backend
für die Demo-App des Frontends.

### Was beim Start passiert

`DemoApplication` ist eine normale `@SpringBootApplication` mit zwei Beans:

```java
@Bean
SampleData sampleData(DataSource dataSource, MetadataStore store, DatabaseRepository databases, DatasetRepository datasets,
        ChartRepository charts, DashboardRepository dashboards) {
    return new SampleData(dataSource, store, databases, datasets, charts, dashboards);
}

/** Loads the sample data on startup (fact tables if missing, metadata if empty). */
@Bean
ApplicationRunner installSampleData(SampleData sampleData) {
    return args -> sampleData.install();
}
```

1. Spring Boot erzeugt die `DataSource` aus `spring.datasource.*`.
2. Die Auto-Konfiguration der Bibliothek legt die Tabellen `qd_*` an (`initialize-schema: always`)
   und registriert die Controller unter `/api/v1`.
3. `SampleData.install()` legt die Schemas und Fakten-Tabellen an (`public.sales`,
   `public.web_traffic`, `hr.employees`, `main.inventory`) und füllt sie aus den CSV-Dateien, **wenn
   sie leer sind**. Danach registriert es Datenbanken, Datasets, Charts und Dashboards aus
   `metadata.json`, **wenn `qd_database` leer ist**.

Mit H2 im Speicher startet die Demo deshalb immer im Ausgangszustand. Mit einer Datei-Datenbank oder
PostgreSQL bleiben Änderungen über Neustarts erhalten.

Beide logischen Datenbanken der Beispieldaten (`analytics`, `warehouse`) laufen in der Demo über
dieselbe `DataSource`, ein `AnalyticsDataSourceProvider` ist nicht registriert.

### Konfiguration

`quasar-dashboard-backend-demo/src/main/resources/application.yml`:

| Property                                | Wert in der Demo                                                             | Warum                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `server.port`                           | `8080`                                                                       | Spring-Boot-Standard                                                                                              |
| `spring.datasource.url`                 | `jdbc:h2:mem:quasar-dashboard-demo;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1` | Im Speicher; `DATABASE_TO_LOWER`, damit Metrik-Ausdrücke wie `SUM(revenue)` die kleingeschriebenen Spalten finden |
| `quasar-dashboard.api-prefix`           | `/api/v1`                                                                    | Wie im Frontend                                                                                                   |
| `quasar-dashboard.fixed-now`            | `2026-06-30T00:00:00Z`                                                       | Ende der Beispieldaten; „Last week“ zeigt dieselben Zahlen wie das Mock-Backend                                   |
| `quasar-dashboard.cors.allowed-origins` | `http://localhost:9000,http://127.0.0.1:9000`                                | Nur für den direkten Aufruf ohne Proxy ([12.5](#125-frontend-und-backend-zusammen-dev-proxy))                     |

Das Profil `postgres` ersetzt die Datenquelle durch
`${QD_DB_URL:jdbc:postgresql://localhost:5432/quasar_dashboard}` mit `QD_DB_USER` (Standard
`postgres`) und `QD_DB_PASSWORD` ([12.8](#128-mit-postgresql-entwickeln)).

### Starten und Einstellungen überschreiben

```bash
cd backend
./gradlew :quasar-dashboard-backend-demo:bootRun
```

Jede Property lässt sich beim Start überschreiben, als Programmargument oder als Umgebungsvariable.
Für Umgebungsvariablen schreibst du den Namen groß, ersetzt Punkte durch `_` und lässt Bindestriche
weg:

| Ziel                       | Programmargument                                                                | Umgebungsvariable                                                       |
| -------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Anderer Port               | `--args='--server.port=8082'`                                                   | `SERVER_PORT=8082`                                                      |
| Weitere CORS-Origins       | `--args='--quasar-dashboard.cors.allowed-origins=http://localhost:9001'`        | `QUASAR_DASHBOARD_CORS_ALLOWEDORIGINS=http://localhost:9001`            |
| SQL ins Log                | `--args='--logging.level.de.jentsch.quasardashboard.query.QueryExecutor=DEBUG'` | `LOGGING_LEVEL_DE_JENTSCH_QUASARDASHBOARD_QUERY=DEBUG` (nur paketweise) |
| Echte Uhrzeit statt fester | `--args='--quasar-dashboard.fixed-now='` (leerer Wert)                          | – (eine leere Variable wirkt nicht)                                     |
| Profil PostgreSQL          | `--args='--spring.profiles.active=postgres'`                                    | `SPRING_PROFILES_ACTIVE=postgres`                                       |

Umgebungsvariablen werden kleingeschrieben übernommen. Log-Level lassen sich so nur für Pakete
setzen, nicht für einzelne Klassen. Mehrere Argumente stehen in einem `--args`, durch Leerzeichen
getrennt:
`--args='--server.port=8082 --spring.profiles.active=postgres'`.

**Lokale Einstellungen, die nicht ins Repository gehören,** legst du in
`quasar-dashboard-backend-demo/application-local.yml` ab und startest mit
`--args='--spring.profiles.active=local'`. Spring Boot liest die Datei aus dem Arbeitsverzeichnis von
`bootRun` (dem Modulverzeichnis), und `backend/.gitignore` schließt `application-local.*` aus.

Ein laufendes Backend beendest du mit Strg+C. Nach Codeänderungen startest du `bootRun` neu.
Spring Boot DevTools sind nicht eingebunden, einen automatischen Neustart gibt es nicht.

**Nach jedem Build das laufende Backend neu starten.** Die Demo-App lädt die Bibliothek aus
`quasar-dashboard-backend/build/libs/quasar-dashboard-backend-0.1.0-SNAPSHOT.jar`. Ein
`./gradlew build` (oder `jar`, `test`, `publishToMavenLocal`) in einem zweiten Terminal überschreibt
diese Datei, während das Backend läuft. Java lädt Klassen erst bei Bedarf, und was das Backend danach
nachlädt, stammt aus der neuen Datei und passt nicht zu den bereits geladenen Klassen. Das Backend
läuft scheinbar weiter, einzelne Endpunkte antworten aber mit 500 (siehe
[12.12](#1212-probleme-in-der-entwicklungsumgebung)).

## 12.5 Frontend und Backend zusammen: Dev-Proxy

### Drei Betriebsarten

| Betriebsart           | Start der Demo-App (in `apps/demo`)                                           | API-Aufrufe gehen an        | CORS nötig? |
| --------------------- | ----------------------------------------------------------------------------- | --------------------------- | ----------- |
| **Mock** (Standard)   | `pnpm quasar dev`                                                             | MSW-Mock-Backend im Browser | nein        |
| **Proxy** (empfohlen) | `VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev`      | Dev-Server → Demo-Backend   | nein        |
| **Direkt**            | `VITE_MOCK_API=false VITE_API_BASE_URL=http://localhost:8080 pnpm quasar dev` | Browser → Demo-Backend      | ja          |

`pnpm dev` im Repository-Wurzelverzeichnis startet denselben Dev-Server (`pnpm --filter demo dev`)
und reicht die Umgebungsvariablen durch.

In PowerShell:

```powershell
cd apps/demo
$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm quasar dev
```

Zurück zum Mock-Modus im selben Fenster:

```powershell
Remove-Item Env:VITE_MOCK_API, Env:QD_API_PROXY, Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue
```

### Wie der Proxy arbeitet

Die Demo-App ruft die API relativ auf: `VITE_API_BASE_URL` ist in `.env.development` leer, die
Anfragen gehen also an `http://localhost:9000/api/v1/…`, denselben Origin wie die Seite. Ist
`QD_API_PROXY` gesetzt, leitet der Vite-Dev-Server alles unter `/api` an diese Adresse weiter:

```ts
// apps/demo/quasar.config.ts
const apiProxy = process.env.QD_API_PROXY

devServer: {
  open: false,
  ...(apiProxy && {
    proxy: {
      '/api': {
        target: apiProxy,
        changeOrigin: true,
        // browsers send Origin on same-origin POST/PUT too; with the rewritten Host header the
        // backend would treat them as cross-origin requests and reject them (403)
        configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin')),
      },
    },
  }),
},
```

```mermaid
sequenceDiagram
  participant B as Browser (localhost:9000)
  participant V as Vite-Dev-Server :9000
  participant S as Demo-Backend :8080
  B->>V: POST /api/v1/chart/data<br/>Origin: http://localhost:9000
  Note over V: changeOrigin: Host → localhost:8080<br/>Origin-Header entfernt
  V->>S: POST /api/v1/chart/data<br/>Host: localhost:8080
  S-->>V: 200 { result: … }
  V-->>B: 200 { result: … }
```

- **`changeOrigin: true`** setzt den `Host`-Header auf das Ziel. Das Backend sieht eine Anfrage an
  sich selbst.
- **Der `Origin`-Header wird entfernt.** Browser schicken ihn bei `POST`, `PUT` und `DELETE` auch an
  denselben Origin. Spring vergleicht ihn mit dem `Host`. Bei `Origin: localhost:9000` und
  `Host: localhost:8080` gilt die Anfrage als Cross-Origin und scheitert mit 403, falls der Origin
  nicht in `allowed-origins` steht. `GET`-Anfragen kämen ohne diese Zeile durch, Abfragen und
  Speichern nicht.
- **Der Proxy ist nur aktiv, wenn `QD_API_PROXY` gesetzt ist.** Mock-Modus, Produktions-Build und
  E2E-Tests sind nicht betroffen. Die E2E-Tests beantworten die API mit `page.route` im Browser und
  erreichen den Dev-Server mit ihren API-Aufrufen gar nicht.
- `QD_API_PROXY` hat bewusst kein `VITE_`-Präfix: Die Variable liest nur die Node-Konfiguration,
  in den Browser-Code gelangt sie nicht.

Der Proxy bildet nach, was in Produktion ein Reverse Proxy tut
([Integrationsguide, Schritt 0](03-integrationsguide.md#schritt-0-entscheidungen-treffen)). Deshalb
ist er die empfohlene Betriebsart.

### Ports anpassen

| Situation                           | Was du tust                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| Backend auf anderem Port            | `bootRun --args='--server.port=8082'` und `QD_API_PROXY=http://localhost:8082`                    |
| Frontend auf anderem Port           | Proxy-Modus: nichts. Direkt-Modus: Origin in `quasar-dashboard.cors.allowed-origins` ergänzen     |
| Frontend fest auf einem Port        | `pnpm quasar dev --port 9010`                                                                     |
| Mock- und Backend-Frontend parallel | Zwei Dev-Server; der zweite landet automatisch auf 9001, mit Proxy funktioniert das ohne Weiteres |

Änderst du `quasar.config.ts`, starten alle laufenden Quasar-Dev-Server neu, und offene Tabs laden
neu. Im Mock-Modus liegen die Daten im Browser und gehen dabei verloren.

### Prüfen, ob alles verbunden ist

1. Browser-DevTools, Reiter _Netzwerk_: Die Anfragen gehen an `localhost:9000/api/v1/…` (Proxy) bzw.
   `localhost:8080/api/v1/…` (direkt), nicht an einen Service Worker.
2. Im Mock-Modus beantwortet der Service Worker die Anfragen. Die DevTools zeigen sie in der Spalte
   _Größe_ als „(ServiceWorker)“, im Backend-Log erscheint nichts.
3. Mit `QueryExecutor` auf `DEBUG` erscheint im Backend-Log zu jedem Chart eine Zeile
   `Chart data query: SELECT …`.

## 12.6 Der tägliche Ablauf

Eine typische Änderung an der Bibliothek, etwa ein neuer Filter-Operator oder eine Korrektur in der
Engine, läuft so ab:

1. **Verhalten festlegen.** Steht das Verhalten nicht schon im Mock-Backend, zuerst dort ändern und
   testen. Das Mock-Backend ist die Spezifikation ([8.6](08-erweitern.md#86-an-der-bibliothek-mitarbeiten)).
2. **Test schreiben.** Für Compiler-Logik ein Unit-Test in `QueryUnitTest` oder `TimeRangeTest`, für
   Endpunkte ein API-Test ([9.3](09-testen.md#93-einen-api-test-schreiben)), für Engine-Ergebnisse ein
   neuer Orakel-Fall ([12.9](#129-beispieldaten-und-orakel-fixtures)).
3. **Im Dauerlauf entwickeln:**

   ```bash
   ./gradlew -t :quasar-dashboard-backend:test --tests '*QueryUnitTest'
   ```

4. **Von Hand prüfen.** Demo-Backend starten, Frontend im Proxy-Modus öffnen, den Chart bauen oder
   die Anfrage mit `curl` schicken:

   ```bash
   curl -s -X POST http://localhost:8080/api/v1/chart/data -H 'Content-Type: application/json' -d '{
     "datasource": {"id": 1, "type": "table"},
     "queries": [{"columns": ["region"], "metrics": ["revenue"], "orderby": [["revenue", false]]}],
     "result_format": "json", "result_type": "query"}'
   ```

   `"result_type": "query"` liefert nur das erzeugte SQL. Mit `"full"` kommen die Daten.

5. **Vollständig bauen:** `./gradlew build`, bei Änderungen an öffentlichen Klassen zusätzlich
   `./gradlew -p examples/reporting-service build`.
6. **Doku und CHANGELOG** nachziehen ([12.11](#1211-checklisten-für-typische-änderungen)).

Die Demo-App und das Frontend sind beim Arbeiten an der Engine hilfreich, weil sie echte Anfragen
erzeugen. Kopiere eine Anfrage aus den Browser-DevTools (_Copy as cURL_) und schicke sie direkt an
Port 8080, um sie unabhängig vom Frontend zu wiederholen.

## 12.7 Debuggen und untersuchen

### Mit dem Debugger

**Aus der IDE:** `DemoApplication` im Debug-Modus starten. Haltepunkte in der Bibliothek greifen
direkt, weil die IDE das Modul aus den Quellen einbindet. Einen guten Einstieg bieten
`ChartDataService.run`, `QueryCompiler.compile` und `QueryExecutor.execute`.

**Über Gradle:**

```bash
./gradlew :quasar-dashboard-backend-demo:bootRun --debug-jvm
```

Die JVM wartet dann auf Port 5005 auf einen Debugger. In IntelliJ verbindest du dich mit einer
_Remote JVM Debug_-Konfiguration (`localhost:5005`), in VS Code mit einer `attach`-Konfiguration.
Erst danach startet die Anwendung.

**Einen Test debuggen:** in der IDE über das Debug-Symbol neben dem Test. Auf der Kommandozeile mit
`./gradlew :quasar-dashboard-backend:test --tests '*TimeRangeTest' --debug-jvm`; Gradle wartet dann
ebenfalls auf Port 5005.

Methodenrümpfe kannst du in einer laufenden Debug-Sitzung neu laden (HotSwap, in IntelliJ
_Run → Debugging Actions → Reload Changed Classes_). Neue Methoden, Felder oder Bean-Änderungen
brauchen einen Neustart.

### Das erzeugte SQL sehen

| Weg                                                                 | Wann                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `"result_type": "query"` in der Anfrage                             | SQL einer Anfrage ansehen, ohne sie auszuführen                          |
| Feld `query` in jeder `full`-Antwort                                | SQL zum Ergebnis, das du gerade siehst                                   |
| `QueryExecutor` auf `DEBUG` ([4.8](04-konfiguration.md#48-logging)) | Alle Abfragen eines Durchlaufs im Log, z. B. beim Laden eines Dashboards |
| Haltepunkt in `QueryExecutor.execute`, Variable `query`             | SQL und Parameter getrennt                                               |

### In die Datenbank schauen

Die In-Memory-Datenbank der Demo ist von außen nicht erreichbar. Starte die Demo für Untersuchungen
mit einer H2-Datei-Datenbank und `AUTO_SERVER=TRUE`. Dann kann ein zweites Programm gleichzeitig
zugreifen:

```bash
./gradlew :quasar-dashboard-backend-demo:bootRun \
  --args='--spring.datasource.url=jdbc:h2:file:./build/demo-db;DATABASE_TO_LOWER=TRUE;AUTO_SERVER=TRUE'
```

Die Datei entsteht unter `quasar-dashboard-backend-demo/build/` (`demo-db.mv.db`). Verbinde einen
Datenbank-Client (IntelliJ _Database_, DBeaver) mit derselben URL, Benutzer `sa`, leeres Passwort,
oder nutze die Shell aus dem H2-JAR:

```bash
java -cp ~/.gradle/caches/modules-2/files-2.1/com.h2database/h2/<version>/<hash>/h2-<version>.jar \
  org.h2.tools.Shell -url 'jdbc:h2:file:./build/demo-db;DATABASE_TO_LOWER=TRUE;AUTO_SERVER=TRUE' -user sa
```

Die Daten bleiben über Neustarts erhalten. `./gradlew clean` oder das Löschen der Datei stellt den
Ausgangszustand wieder her.

### Start-Probleme untersuchen

- `--args='--debug'` schreibt den Condition Report: Welche Auto-Konfigurationen griffen und warum.
  Suche nach `QuasarDashboardAutoConfiguration`.
- Die Beans der Bibliothek heißen alle `quasarDashboard…` ([4.3](04-konfiguration.md#43-beans)).
- Fehlerantworten nennen in `errors[0].error_type` die Kategorie
  ([11.2](11-fehlerbehebung-faq.md#112-fehlersuche-schritt-für-schritt)).

## 12.8 Mit PostgreSQL entwickeln

Die automatischen Tests laufen bereits gegen ein eingebettetes PostgreSQL. Ein lokaler Server lohnt
sich für manuelle Tests datenbankspezifischer Funktionen (`date_bin`, Kollation, `timestamptz`) und
für Daten, die einen Neustart überleben.

Mit Docker:

```bash
docker run -d --name qd-postgres -p 5432:5432 \
  -e POSTGRES_PASSWORD=geheim -e POSTGRES_DB=quasar_dashboard postgres:18
```

Demo mit dem Profil `postgres` starten:

```bash
QD_DB_PASSWORD=geheim ./gradlew :quasar-dashboard-backend-demo:bootRun --args='--spring.profiles.active=postgres'
```

```powershell
$env:QD_DB_PASSWORD = "geheim"; .\gradlew :quasar-dashboard-backend-demo:bootRun --args="--spring.profiles.active=postgres"
```

Beim ersten Start entstehen die Schemas `public`, `hr`, `main` mit den Fakten-Tabellen und die
Tabellen `qd_*`. Spätere Starts verändern vorhandene Daten nicht
([12.4](#was-beim-start-passiert)).

Zurück zum Ausgangszustand:

```bash
docker exec -it qd-postgres psql -U postgres -d quasar_dashboard \
  -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA hr CASCADE; DROP SCHEMA main CASCADE;'
```

Danach legt der nächste Start alles neu an. Mit `docker rm -f qd-postgres` verschwindet die
Datenbank vollständig.

**Zeitzone:** Die Beispieldaten nutzen `TIMESTAMP` ohne Zeitzone, die Session-Zeitzone spielt für
sie keine Rolle. Testest du `timestamptz`-Spalten, setze die Session auf UTC
([Best Practices](10-best-practices.md)).

## 12.9 Beispieldaten und Orakel-Fixtures

Beispieldaten und Orakel-Fälle werden aus dem Mock-Backend **erzeugt**, nicht von Hand gepflegt:

```mermaid
flowchart LR
  seed[packages/mock-backend<br/>Seed und Referenz-Engine] --> exp[export-backend-fixtures.export.ts]
  exp --> sd[sample-data<br/>metadata.json, facts/*.csv.gz]
  exp --> or[quasar-dashboard-backend/src/test/resources/oracle<br/>cases.json]
  sd --> demo[Demo-Backend]
  sd --> tests[Tests der Bibliothek]
  or --> tests
```

```bash
pnpm --filter @jentsch/mock-backend export:backend-fixtures   # im Repository-Wurzelverzeichnis
cd backend && ./gradlew :quasar-dashboard-backend:test --tests '*OracleTest'
```

| Wann exportieren                                         | Was sich ändert                                 |
| -------------------------------------------------------- | ----------------------------------------------- |
| Neuer Orakel-Fall in `export-backend-fixtures.export.ts` | `oracle/cases.json`                             |
| Änderung am Seed des Mock-Backends (Daten, Charts)       | `metadata.json`, `facts/*.csv.gz`, `cases.json` |
| Änderung an der Referenz-Engine                          | erwartete Ergebnisse in `cases.json`            |

- Der Export ist deterministisch (Seed 42, festes „jetzt“). Ohne Änderung entstehen byte-gleiche
  Dateien. Zeigt `git status` nach einem Export Änderungen, hat sich etwas am Mock-Backend geändert.
- Die erzeugten Dateien sind von Prettier ausgenommen (`.prettierignore`), damit der Export sie
  nicht umformatiert.
- Bearbeite `metadata.json` oder die CSV-Dateien nicht von Hand. Der nächste Export würde die
  Änderung überschreiben, und Mock- und Java-Backend lieferten nicht mehr dieselben Daten.

Wie die Orakel-Tests vergleichen und warum manche Fälle `unordered` sind, steht in
[9.2](09-testen.md#92-orakel-tests).

## 12.10 Die Beispielanwendung

[`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md) zeigt die
Integration aus Sicht einer Host-Anwendung: Flyway, zweite Datenquelle, JWT-Rollen, CORS,
Dataset-Rechte, DuckDB-Dialekt. Sie ist ein **eigener Gradle-Build**, der den Bibliotheks-Build über
`includeBuild("../..")` einbindet. Gradle ersetzt die Abhängigkeit
`de.jentsch.quasardashboard:quasar-dashboard-backend` durch das Projekt aus den Quellen.

```bash
cd backend
./gradlew -p examples/reporting-service build
```

`./gradlew build` baut sie **nicht** mit. Baue sie zusätzlich, wenn du Folgendes änderst:

- öffentliche Klassen und Methoden, die eine Host-Anwendung nutzt (`DatasetRepository`,
  `ChartDataService`, `SqlDialect`, `AnalyticsDataSourceProvider`, Modelle in `model`),
- `schema.sql` (die Beispielanwendung hat eine Kopie als Flyway-Migration `V1__…`, spätere
  Änderungen als `V3__…` usw.),
- das Verhalten von CORS, Fehlerantworten oder Auto-Konfiguration.

Die Code-Beispiele im [Integrationsguide](03-integrationsguide.md) und in [Kapitel 8](08-erweitern.md)
stammen aus der Beispielanwendung. Ändert sich dort etwas, gleiche die Doku an.

## 12.11 Checklisten für typische Änderungen

**Neue Property**

- [ ] Feld in `QuasarDashboardProperties` mit Javadoc (wird zur IDE-Hilfe in `application.yml`)
- [ ] Verwendung in der Auto-Konfiguration, Test in `AutoConfigurationTest`
- [ ] Tabelle in [4.1](04-konfiguration.md#41-properties) und in `backend/README.md`

**Neuer oder geänderter Endpunkt**

- [ ] REST-Vertrag im Entwicklerhandbuch (Kapitel 11 und Referenz) und im Mock-Backend
- [ ] Controller in `web`, Logik in `service`, API-Test (läuft über `PostgresApiTest` auch auf PostgreSQL)
- [ ] [Kapitel 5](05-rest-api.md) und die Endpunkt-Tabelle in `backend/README.md`

**Änderung an der Query-Engine**

- [ ] Verhalten zuerst im Mock-Backend, neuer Orakel-Fall, Export ([12.9](#129-beispieldaten-und-orakel-fixtures))
- [ ] Unit-Test für das erzeugte SQL je Dialekt
- [ ] Prüfen, ob ein Dialekt-Baustein neu nötig ist; wenn ja, Standard in `SqlDialect` und Doku in [8.1](08-erweitern.md#81-eigener-sql-dialekt)
- [ ] [Kapitel 6](06-query-engine.md) aktualisieren

**Änderung am Metadaten-Schema (`schema.sql`)**

- [ ] Weiterhin `CREATE … IF NOT EXISTS` und portabel zwischen PostgreSQL und H2
- [ ] Neue Spalten zusätzlich als `ALTER TABLE … ADD COLUMN IF NOT EXISTS` am Ende von `schema.sql`,
      damit bestehende Datenbanken mit `initialize-schema: always` sie bekommen (`SchemaUpgradeTest`)
- [ ] Migrations-SQL für Anwendungen mit `initialize-schema: never` im CHANGELOG
- [ ] Neue Flyway-Migration in der Beispielanwendung (nächste freie Nummer, derzeit `V4__…`),
      `V1__…` nicht ändern
- [ ] ER-Diagramm in [Kapitel 1](01-ueberblick.md)

**Vor jedem Commit**

```bash
cd backend && ./gradlew build                                # -Werror, alle Tests, Abdeckung
./gradlew -p examples/reporting-service build                # bei Änderungen an öffentlicher API
cd .. && pnpm format:check && pnpm lint                      # Markdown, YAML, Frontend
```

- [ ] `CHANGELOG.md` unter `[Unreleased]`
- [ ] Dieselben Prüfungen laufen in der CI (`.github/workflows/ci.yml`) bei jedem Push und Pull
      Request, inklusive Beispielanwendung und Fixture-Abgleich mit dem Mock-Backend
- [ ] Entwurfsentscheidung? Dann ein ADR in `docs/DECISIONS.md`
- [ ] Commit-Nachricht im Format der Conventional Commits, z. B. `fix(backend): …`,
      `feat(backend): …`, `docs(backend): …`

## 12.12 Probleme in der Entwicklungsumgebung

| Symptom                                                                                                                                             | Ursache                                                                                                                       | Lösung                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `Task 'buildRun' not found`                                                                                                                         | Tippfehler                                                                                                                    | Der Task heißt `bootRun`                                                                                     |
| `Task 'bootRun' not found in root project`                                                                                                          | Gradle im falschen Verzeichnis oder ohne Modulpräfix                                                                          | In `backend/`: `./gradlew :quasar-dashboard-backend-demo:bootRun`                                            |
| `Cannot find a Java installation on your machine matching …` (languageVersion=21)                                                                   | Kein JDK 21 installiert oder nicht gefunden                                                                                   | JDK 21 installieren, `JAVA_HOME` setzen, `./gradlew javaToolchains` prüfen                                   |
| Build bricht mit `warning: …` und `error: warnings found and -Werror specified` ab                                                                  | Compiler-Warnung im eigenen Code                                                                                              | Warnung beheben; nur begründet und gezielt mit `@SuppressWarnings` unterdrücken                              |
| `Web server failed to start. Port 8080 was already in use.`                                                                                         | Ein anderes Backend läuft noch                                                                                                | Altes beenden oder `--args='--server.port=8082'`; Belegung prüfen (siehe unten)                              |
| Browser zeigt „Whitelabel Error Page“, 404                                                                                                          | Startseite `http://localhost:8080/` aufgerufen; das Backend hat keine                                                         | API-Pfade nutzen, z. B. `/api/v1/dashboard/`; die Oberfläche ist das Frontend auf Port 9000                  |
| Frontend: jede API-Anfrage 403, im Direkt-Modus                                                                                                     | Frontend-Origin (z. B. `localhost:9001`) nicht in `allowed-origins`                                                           | Proxy-Modus nutzen oder Origin ergänzen ([12.5](#ports-anpassen))                                            |
| Listen laden, aber Abfragen und Speichern scheitern mit 403                                                                                         | Eigener Proxy leitet den `Origin`-Header weiter                                                                               | Header im Proxy entfernen wie in `quasar.config.ts`                                                          |
| Frontend zeigt weiter Mock-Daten                                                                                                                    | `VITE_MOCK_API` nicht `false`                                                                                                 | Variable setzen, Dev-Server neu starten, Seite neu laden                                                     |
| Proxy-Modus gesetzt, Anfragen gehen trotzdem direkt an `:8080`                                                                                      | `VITE_API_BASE_URL` aus einem früheren Versuch noch in der Sitzung                                                            | `Remove-Item Env:VITE_API_BASE_URL` (PowerShell) bzw. `unset VITE_API_BASE_URL`                              |
| Frontend: `ECONNREFUSED` im Dev-Server-Log, 500 im Browser                                                                                          | Backend läuft nicht oder auf anderem Port als `QD_API_PROXY`                                                                  | Backend starten, Port angleichen                                                                             |
| Einzelne Endpunkte 500 mit Spring-Standardantwort (`timestamp`, `status`, `error`, `path`), andere 200; im Backend-Log `NoClassDefFoundError` o. Ä. | Bibliotheks-JAR unter `build/libs/` wurde von einem Build überschrieben, während das Backend lief ([12.4](#124-die-demo-app)) | Backend mit Strg+C beenden und `bootRun` neu starten; im Frontend nur die Seite neu laden                    |
| Relative Zeitbereiche („Last week“) leer                                                                                                            | `fixed-now` geleert, die Beispieldaten enden am 2026-06-30                                                                    | `fixed-now` stehen lassen oder absolute Zeitbereiche nutzen                                                  |
| Gespeicherte Charts nach Neustart weg                                                                                                               | H2 im Speicher                                                                                                                | Datei-Datenbank ([12.7](#in-die-datenbank-schauen)) oder PostgreSQL ([12.8](#128-mit-postgresql-entwickeln)) |
| `OracleTest` schlägt nach Änderungen am Mock-Backend fehl                                                                                           | Fixtures veraltet                                                                                                             | Export ausführen ([12.9](#129-beispieldaten-und-orakel-fixtures))                                            |
| Gesperrte Dateien unter `build/`, `clean` scheitert (Windows)                                                                                       | Laufender Gradle-Daemon oder `bootRun` hält Dateien offen                                                                     | `bootRun` beenden, `./gradlew --stop`                                                                        |
| Beispielanwendung kompiliert nicht, `./gradlew build` ist grün                                                                                      | Öffentliche API der Bibliothek geändert                                                                                       | Beispielanwendung und Doku anpassen ([12.10](#1210-die-beispielanwendung))                                   |

Welcher Prozess einen Port belegt:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 8080 | Select-Object LocalPort, OwningProcess
Get-Process -Id <OwningProcess>
```

```bash
lsof -i :8080        # macOS, Linux
```

Weitere Fehlerbilder aus dem Betrieb stehen in [Kapitel 11](11-fehlerbehebung-faq.md).

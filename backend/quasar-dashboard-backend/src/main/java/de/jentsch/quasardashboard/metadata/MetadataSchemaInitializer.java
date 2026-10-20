package de.jentsch.quasardashboard.metadata;

import javax.sql.DataSource;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.DatabasePopulatorUtils;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

/** Creates the metadata tables on startup (idempotent {@code CREATE TABLE IF NOT EXISTS}). */
public class MetadataSchemaInitializer implements InitializingBean {

    /** Classpath location of the DDL, also usable for own migrations. */
    public static final String SCHEMA = "de/jentsch/quasardashboard/metadata/schema.sql";

    private final DataSource dataSource;

    public MetadataSchemaInitializer(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public void afterPropertiesSet() {
        ResourceDatabasePopulator populator = new ResourceDatabasePopulator(new ClassPathResource(SCHEMA));
        populator.setSqlScriptEncoding("UTF-8");
        DatabasePopulatorUtils.execute(populator, dataSource);
    }
}

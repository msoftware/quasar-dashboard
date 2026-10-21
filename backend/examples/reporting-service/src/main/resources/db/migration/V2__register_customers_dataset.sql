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

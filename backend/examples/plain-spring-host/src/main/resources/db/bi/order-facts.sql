-- Reporting table of the dataset "order_facts": one row per order line, joined and filtered already.
CREATE SCHEMA IF NOT EXISTS bi;

CREATE TABLE bi.order_facts (
    order_line_id    BIGINT        PRIMARY KEY,
    order_date       TIMESTAMP     NOT NULL,
    region           VARCHAR(50),
    customer_segment VARCHAR(50),
    net_amount       NUMERIC(19, 2) NOT NULL
);

CREATE INDEX order_facts_order_date ON bi.order_facts (order_date);

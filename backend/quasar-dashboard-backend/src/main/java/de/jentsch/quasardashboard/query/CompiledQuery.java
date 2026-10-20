package de.jentsch.quasardashboard.query;

import de.jentsch.quasardashboard.sql.Sql;
import java.util.List;

/**
 * The result of {@link QueryCompiler}: executable SQL plus everything needed to build the
 * {@link QueryResult}.
 *
 * @param outputs one entry per selected SQL column (in order), including hidden sort metrics
 * @param count {@code COUNT(*)} statement for {@code samples}, otherwise {@code null}
 * @param constantRow the query has neither columns nor metrics: one empty row, no SQL
 */
public record CompiledQuery(
        List<String> colnames,
        List<Integer> coltypes,
        List<Output> outputs,
        Sql main,
        Sql count,
        boolean constantRow,
        Integer rowLimit,
        int rowOffset,
        List<String> appliedFilters,
        List<Rejected> rejectedFilters,
        Long fromDttm,
        Long toDttm) {

    /**
     * @param name result column name ({@code null} for hidden outputs)
     * @param typeGeneric generic type of the value ({@code 0} for metrics)
     */
    public record Output(String name, int typeGeneric, boolean hidden) {}

    public record Rejected(String column, String reason) {}
}

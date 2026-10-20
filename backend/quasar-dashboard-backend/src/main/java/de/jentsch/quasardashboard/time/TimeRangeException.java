package de.jentsch.quasardashboard.time;

/** An expression outside the time range grammar. */
public class TimeRangeException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public TimeRangeException(String expression) {
        super("Invalid time range: \"" + expression + "\"");
    }
}

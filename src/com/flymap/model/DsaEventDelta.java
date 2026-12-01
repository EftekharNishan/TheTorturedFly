package com.flymap.model;

/**
 * Latest discrete DSA state transition surfaced in each snapshot for live HUD coupling.
 */
public final class DsaEventDelta {
    public final String dsaSource;
    public final String operation;
    public final String detail;
    public final String complexityNote;

    public DsaEventDelta(String dsaSource, String operation, String detail, String complexityNote) {
        this.dsaSource = dsaSource == null ? "SIM" : dsaSource;
        this.operation = operation == null ? "IDLE" : operation;
        this.detail = detail == null ? "" : detail;
        this.complexityNote = complexityNote == null ? "O(1)" : complexityNote;
    }
}

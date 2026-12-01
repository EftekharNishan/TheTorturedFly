package com.flymap.bridge;

/**
 * Minimal zero-dependency JSON builder with proper string escaping.
 */
public final class JsonWriter {
    private final StringBuilder sb = new StringBuilder(1024);

    public JsonWriter raw(String s) {
        sb.append(s);
        return this;
    }

    public JsonWriter beginObject() {
        sb.append('{');
        return this;
    }

    public JsonWriter endObject() {
        sb.append('}');
        return this;
    }

    public JsonWriter beginArray() {
        sb.append('[');
        return this;
    }

    public JsonWriter endArray() {
        sb.append(']');
        return this;
    }

    public JsonWriter comma() {
        sb.append(',');
        return this;
    }

    public JsonWriter key(String name) {
        stringValue(name);
        sb.append(':');
        return this;
    }

    public JsonWriter stringValue(String val) {
        if (val == null) {
            sb.append("null");
            return this;
        }
        sb.append('"');
        for (int i = 0; i < val.length(); i++) {
            char c = val.charAt(i);
            switch (c) {
                case '"':  sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        sb.append('"');
        return this;
    }

    public JsonWriter numberValue(long v) {
        sb.append(v);
        return this;
    }

    public JsonWriter numberValue(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) {
            sb.append("0");
        } else {
            // Fixed 4-decimal precision keeps payloads deterministic and compact
            long scaled = Math.round(v * 10000.0);
            sb.append(scaled / 10000.0);
        }
        return this;
    }

    public JsonWriter boolValue(boolean v) {
        sb.append(v ? "true" : "false");
        return this;
    }

    public JsonWriter nullValue() {
        sb.append("null");
        return this;
    }

    @Override
    public String toString() {
        return sb.toString();
    }
}

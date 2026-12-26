package com.dellivery.ndr.util;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class CsvParser {

    private CsvParser() {}

    public static List<Map<String, Object>> parse(String csvText) {
        if (csvText == null || csvText.isBlank()) {
            return List.of();
        }
        String normalized = csvText.replace("\r\n", "\n").replace("\r", "\n");
        String[] rawLines = normalized.split("\n");
        List<String> lines = new ArrayList<>();
        for (String line : rawLines) {
            if (!line.trim().isEmpty()) {
                lines.add(line);
            }
        }
        if (lines.size() < 2) {
            return List.of();
        }

        List<String> headers = parseLine(lines.get(0));
        for (int i = 0; i < headers.size(); i++) {
            String h = headers.get(i).replace("\uFEFF", "").trim();
            headers.set(i, h);
        }

        List<Map<String, Object>> rows = new ArrayList<>();
        for (int i = 1; i < lines.size(); i++) {
            List<String> values = parseLine(lines.get(i));
            Map<String, Object> record = new LinkedHashMap<>();
            for (int c = 0; c < headers.size(); c++) {
                String val = c < values.size() ? values.get(c) : "";
                record.put(headers.get(c), val);
            }
            rows.add(record);
        }
        return rows;
    }

    private static List<String> parseLine(String line) {
        List<String> out = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;

        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (ch == '"') {
                if (inQuotes && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch == ',' && !inQuotes) {
                out.add(current.toString().trim());
                current.setLength(0);
            } else {
                current.append(ch);
            }
        }
        out.add(current.toString().trim());
        return out;
    }
}

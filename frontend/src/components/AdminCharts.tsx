/**
 * Mobile admin charts \u2014 react-native-svg primitives.
 *
 * Two visualisations:
 *   <ServiceBarChart data=[{label, value, color}]>  horizontal coloured bars
 *   <StatusDonut data=[{label, value, color}]>      donut with legend
 *
 * Service colour map is exported so both the website and the mobile use the
 * same palette per service slug.
 */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Rect, Circle, G, Path, Text as SvgText } from "react-native-svg";

export const SERVICE_COLORS: Record<string, string> = {
  mobile_mechanic: "#0A2540",   // navy
  light_duty_tow:  "#F59E0B",   // amber
  heavy_duty_tow:  "#D03A2D",   // ember
  tire_change:     "#10B981",   // emerald
  battery_service: "#0EA5E9",   // sky
  car_rental_fleet:"#8B5CF6",   // violet
  fuel_delivery:   "#E11D48",   // rose
  lockout:         "#06B6D4",   // cyan
  default:         "#5C6B7A",   // ink-500
};
export const STATUS_COLORS: Record<string, string> = {
  pending:     "#F59E0B",
  confirmed:   "#3B82F6",
  in_progress: "#8B5CF6",
  completed:   "#10B981",
  cancelled:   "#E11D48",
  new:         "#F59E0B",
  reviewing:   "#0EA5E9",
  sent:        "#10B981",
  approved:    "#10B981",
  declined:    "#E11D48",
};
export function colorForService(slug: string): string {
  return SERVICE_COLORS[slug] || SERVICE_COLORS.default;
}
export function colorForStatus(status: string): string {
  return STATUS_COLORS[status] || "#5C6B7A";
}

export type ChartDatum = { label: string; value: number; color: string };

/** Color-coded horizontal bar chart \u2014 ideal for "by service" breakdowns. */
export function ServiceBarChart({ data, max }: { data: ChartDatum[]; max?: number }) {
  if (data.length === 0) return null;
  const top = max ?? Math.max(...data.map((d) => d.value), 1);
  const rowHeight = 28;
  return (
    <View style={{ gap: 8 }}>
      {data.map((d, i) => {
        const pct = top === 0 ? 0 : Math.max(0.04, d.value / top);
        return (
          <View key={i} style={{ gap: 4 }}>
            <View style={styles.rowMeta}>
              <View style={[styles.rowSwatch, { backgroundColor: d.color }]} />
              <Text style={styles.rowLabel} numberOfLines={1}>{d.label}</Text>
              <Text style={styles.rowValue}>{d.value}</Text>
            </View>
            <View style={styles.barTrack}>
              <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 100, backgroundColor: d.color }} />
            </View>
            <View style={{ height: 0 }} />
          </View>
        );
      })}
    </View>
  );
}

/** Donut chart \u2014 ideal for "by status" breakdowns. */
export function StatusDonut({ data, size = 140, stroke = 18 }: { data: ChartDatum[]; size?: number; stroke?: number }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  const r = (size - stroke) / 2;
  const cx = size / 2, cy = size / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  if (total === 0) {
    return (
      <View style={{ alignItems: "center", padding: 12 }}>
        <Svg width={size} height={size}>
          <Circle cx={cx} cy={cy} r={r} stroke="#E2E6EC" strokeWidth={stroke} fill="transparent" />
        </Svg>
        <Text style={styles.donutEmpty}>No data yet</Text>
      </View>
    );
  }

  return (
    <View style={styles.donutWrap}>
      <Svg width={size} height={size}>
        <G rotation={-90} originX={cx} originY={cy}>
          <Circle cx={cx} cy={cy} r={r} stroke="#E2E6EC" strokeWidth={stroke} fill="transparent" />
          {data.map((d, i) => {
            const dash = (d.value / total) * c;
            const seg = (
              <Circle
                key={i}
                cx={cx} cy={cy} r={r}
                stroke={d.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                fill="transparent"
                strokeLinecap="butt"
              />
            );
            offset += dash;
            return seg;
          })}
        </G>
        <SvgText x={cx} y={cy + 2} textAnchor="middle" fontSize={20} fontWeight="900" fill="#0A2540">{total}</SvgText>
        <SvgText x={cx} y={cy + 18} textAnchor="middle" fontSize={9} fill="#5C6B7A" fontWeight="700">TOTAL</SvgText>
      </Svg>
      <View style={styles.legend}>
        {data.map((d, i) => (
          <View key={i} style={styles.legendRow}>
            <View style={[styles.rowSwatch, { backgroundColor: d.color }]} />
            <Text style={styles.legendLabel} numberOfLines={1}>{d.label}</Text>
            <Text style={styles.legendValue}>{d.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowSwatch: { width: 10, height: 10, borderRadius: 3 },
  rowLabel: { flex: 1, color: "#2B3B4A", fontSize: 12, fontWeight: "800", textTransform: "capitalize" },
  rowValue: { color: "#0A2540", fontSize: 12, fontWeight: "900" },
  barTrack: { height: 8, borderRadius: 100, backgroundColor: "#F1F4F8", overflow: "hidden" },

  donutWrap: { flexDirection: "row", alignItems: "center", gap: 14 },
  legend: { flex: 1, gap: 6 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendLabel: { flex: 1, color: "#2B3B4A", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  legendValue: { color: "#0A2540", fontSize: 11, fontWeight: "900" },
  donutEmpty: { color: "#5C6B7A", fontSize: 11, marginTop: 6 },
});

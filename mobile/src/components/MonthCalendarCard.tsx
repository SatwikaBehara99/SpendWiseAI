import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CalendarDayMarker } from "@/lib/finance";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import { Card } from "@/components/ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function buildCalendarGrid(monthKey: string): {
  monthTitle: string;
  cells: Array<{ day: number; iso: string } | null>;
} {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(Date.UTC(year, monthIdx, 1, 12, 0, 0));
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0, 12, 0, 0)).getUTCDate();
  const leadingBlanks = firstDay.getUTCDay();

  const monthTitle = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(firstDay);

  const cells: Array<{ day: number; iso: string } | null> = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(
      day
    ).padStart(2, "0")}`;
    cells.push({ day, iso });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return { monthTitle, cells };
}

export function MonthCalendarCard({
  monthKey,
  selectedDate,
  todayDate,
  markers,
  currency,
  canAdd,
  onSelectDate,
  onShiftMonth,
  onShiftDay,
  onJumpToday,
  onAddOnSelectedDate,
}: {
  monthKey: string;
  selectedDate: string;
  todayDate: string;
  markers: Record<string, CalendarDayMarker>;
  currency: string;
  canAdd: boolean;
  onSelectDate: (iso: string) => void;
  onShiftMonth: (delta: number) => void;
  onShiftDay: (delta: number) => void;
  onJumpToday: () => void;
  onAddOnSelectedDate: () => void;
}) {
  const { theme } = useAppTheme();
  const { monthTitle, cells } = React.useMemo(
    () => buildCalendarGrid(monthKey),
    [monthKey]
  );

  const activeDayStats = markers[selectedDate] ?? {
    income: 0,
    expenses: 0,
    count: 0,
  };
  const netDay =
    Math.round((activeDayStats.income - activeDayStats.expenses) * 100) / 100;

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => onShiftMonth(-1)}
          hitSlop={8}
          style={[
            styles.navBtn,
            { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
          ]}
          accessibilityLabel="Previous calendar month"
        >
          <Ionicons name="chevron-back" size={16} color={theme.text} />
        </Pressable>

        <Text style={[styles.monthTitle, { color: theme.text }]}>
          {monthTitle}
        </Text>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            onPress={onJumpToday}
            style={[
              styles.todayBtn,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: theme.text }}>
              Today
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onShiftMonth(1)}
            hitSlop={8}
            style={[
              styles.navBtn,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
            ]}
            accessibilityLabel="Next calendar month"
          >
            <Ionicons name="chevron-forward" size={16} color={theme.text} />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekRow}>
        {WEEKDAYS.map((wd) => (
          <Text
            key={wd}
            style={[styles.weekdayText, { color: theme.textMuted }]}
          >
            {wd}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell, idx) => {
          if (!cell) {
            return <View key={`empty-${idx}`} style={styles.dayCell} />;
          }
          const isSelected = cell.iso === selectedDate;
          const isToday = cell.iso === todayDate;
          const marker = markers[cell.iso];
          const hasActivity = Boolean(marker && marker.count > 0);

          return (
            <Pressable
              key={cell.iso}
              onPress={() => onSelectDate(cell.iso)}
              style={[
                styles.dayCell,
                {
                  backgroundColor: isSelected
                    ? theme.primary
                    : hasActivity
                      ? theme.surfaceMuted
                      : "transparent",
                  borderColor: isToday
                    ? theme.primary
                    : isSelected
                      ? theme.primary
                      : "transparent",
                  borderWidth: isToday || isSelected ? 1 : 0,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: isSelected || hasActivity ? "700" : "500",
                  color: isSelected ? theme.primaryText : theme.text,
                }}
              >
                {cell.day}
              </Text>
              <View style={styles.dotsRow}>
                {marker && marker.income > 0 ? (
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: isSelected
                          ? theme.primaryText
                          : theme.income,
                      },
                    ]}
                  />
                ) : null}
                {marker && marker.expenses > 0 ? (
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: isSelected
                          ? theme.primaryText
                          : theme.expense,
                      },
                    ]}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View
        style={[
          styles.summaryBox,
          { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
        ]}
      >
        <View style={styles.summaryTop}>
          <Pressable
            onPress={() => onShiftDay(-1)}
            hitSlop={8}
            accessibilityLabel="Previous day"
          >
            <Ionicons name="chevron-back" size={16} color={theme.text} />
          </Pressable>
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: theme.text }}>
              {formatShortDate(selectedDate)}
            </Text>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>
              {activeDayStats.count}{" "}
              {activeDayStats.count === 1 ? "entry" : "entries"}
            </Text>
          </View>
          <Pressable
            onPress={() => onShiftDay(1)}
            hitSlop={8}
            accessibilityLabel="Next day"
          >
            <Ionicons name="chevron-forward" size={16} color={theme.text} />
          </Pressable>
        </View>

        <View style={styles.totalsRow}>
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 10, color: theme.textMuted }}>Income</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: theme.income }}>
              +{formatCurrency(activeDayStats.income, currency)}
            </Text>
          </View>
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 10, color: theme.textMuted }}>Expenses</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: theme.expense }}>
              -{formatCurrency(activeDayStats.expenses, currency)}
            </Text>
          </View>
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 10, color: theme.textMuted }}>Net</Text>
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: netDay >= 0 ? theme.income : theme.expense,
              }}
            >
              {formatCurrency(netDay, currency)}
            </Text>
          </View>
        </View>

        {canAdd ? (
          <Pressable
            onPress={onAddOnSelectedDate}
            style={[styles.addDayBtn, { borderColor: theme.primary }]}
          >
            <Ionicons name="add-circle-outline" size={15} color={theme.primary} />
            <Text style={{ fontSize: 12, fontWeight: "600", color: theme.primary }}>
              Add transaction on {formatShortDate(selectedDate)}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  todayBtn: {
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  monthTitle: { fontSize: 14, fontWeight: "700" },
  weekRow: { flexDirection: "row" },
  weekdayText: {
    width: "14.285%",
    textAlign: "center",
    fontSize: 10,
    fontWeight: "600",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: "14.285%",
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  dotsRow: {
    flexDirection: "row",
    gap: 3,
    height: 5,
    alignItems: "center",
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  summaryBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  addDayBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
});

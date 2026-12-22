import React from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AiInsightRow } from "@shared/types/database";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import {
  deleteAiInsightApi,
  isWebApiConfigured,
  requestAiInsights,
} from "@/lib/api";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import { fetchAiInsightsList } from "@/lib/finance";
import {
  BadgePill,
  Card,
  EmptyState,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";

export default function InsightsScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, user, currency } = useAuth();
  const insets = useSafeAreaInsets();

  const [periodDays, setPeriodDays] = React.useState<30 | 60 | 90>(30);
  const [insights, setInsights] = React.useState<AiInsightRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [generating, setGenerating] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      setInsights(await fetchAiInsightsList(activeWorkspace.id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load AI insights."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  async function handleGenerate() {
    if (!activeWorkspace) return;
    setGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const created = await requestAiInsights(periodDays, activeWorkspace.id);
      setInsights((prev) => [created, ...prev]);
      setStatusMsg("Gemini spending insights generated securely via backend API.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "AI generation failed."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(insightId: string) {
    if (!activeWorkspace) return;
    try {
      await deleteAiInsightApi(insightId, activeWorkspace.id);
      setInsights((prev) => prev.filter((item) => item.id !== insightId));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not remove insight."
      );
    }
  }

  const canGenerate = activeWorkspace?.role !== "viewer";
  const webApiConfigured = isWebApiConfigured();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: 24 + insets.bottom },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={load}
          tintColor={theme.primary}
        />
      }
    >
      {!webApiConfigured ? (
        <StatusBanner
          kind="info"
          message="AI Insights is currently unavailable because EXPO_PUBLIC_API_URL is not configured yet. Core finance features work offline/directly via Supabase, and AI Insights will activate once the web backend is deployed."
        />
      ) : (
        <StatusBanner
          kind="info"
          message="AI analysis runs server-side via Next.js (/api/ai/insights) using your Supabase session token. No Gemini keys are stored on this device."
        />
      )}

      <View style={styles.periodRow}>
        {([30, 60, 90] as const).map((days) => {
          const active = periodDays === days;
          return (
            <Pressable
              key={days}
              onPress={() => setPeriodDays(days)}
              style={[
                styles.periodPill,
                {
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: active ? theme.primaryText : theme.text,
                }}
              >
                Last {days}d
              </Text>
            </Pressable>
          );
        })}
      </View>

      {canGenerate ? (
        <PrimaryButton
          label={
            webApiConfigured
              ? "Generate AI Insights"
              : "Generate AI Insights (Web API Pending)"
          }
          icon="sparkles-outline"
          loading={generating}
          disabled={!webApiConfigured}
          onPress={handleGenerate}
        />
      ) : null}

      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
      {statusMsg ? <StatusBanner kind="success" message={statusMsg} /> : null}

      {loading ? (
        <SkeletonBlock height={140} />
      ) : insights.length === 0 ? (
        <EmptyState
          icon="sparkles-outline"
          title="No AI insight reports yet"
          description="Tap Generate AI Insights above once your backend server and GEMINI_API_KEY are configured."
        />
      ) : (
        insights.map((insight) => {
          const canDelete =
            activeWorkspace?.role === "owner" ||
            activeWorkspace?.role === "admin" ||
            insight.requested_by === user?.id;
          const recs = Array.isArray(insight.recommendations)
            ? insight.recommendations
            : [];

          return (
            <Card key={insight.id} style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
                    {formatShortDate(insight.period_start)} –{" "}
                    {formatShortDate(insight.period_end)}
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.textMuted }}>
                    {insight.model} · {formatShortDate(insight.created_at)}
                  </Text>
                </View>
                {canDelete ? (
                  <Pressable onPress={() => handleDelete(insight.id)}>
                    <Text style={{ fontSize: 12, color: theme.expense }}>
                      Delete
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={{ fontSize: 13, lineHeight: 19, color: theme.text }}>
                {insight.summary}
              </Text>

              {recs.map((rec, idx) => (
                <View
                  key={`${insight.id}-${idx}`}
                  style={[
                    styles.recBox,
                    {
                      borderColor: theme.border,
                      backgroundColor: theme.surfaceMuted,
                    },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: "700",
                        color: theme.text,
                        paddingRight: 8,
                      }}
                    >
                      {rec.title}
                    </Text>
                    <BadgePill
                      label={rec.priority}
                      tone={
                        rec.priority === "high"
                          ? "expense"
                          : rec.priority === "medium"
                            ? "warning"
                            : "income"
                      }
                    />
                  </View>
                  <Text style={{ fontSize: 12, color: theme.textMuted, lineHeight: 17 }}>
                    {rec.detail}
                  </Text>
                  {typeof rec.potential_monthly_savings === "number" &&
                  rec.potential_monthly_savings > 0 ? (
                    <Text style={{ fontSize: 12, fontWeight: "600", color: theme.income }}>
                      Est. savings:{" "}
                      {formatCurrency(rec.potential_monthly_savings, currency)}/mo
                    </Text>
                  ) : null}
                </View>
              ))}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 28 },
  periodRow: { flexDirection: "row", gap: 8 },
  periodPill: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  recBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 5,
  },
});

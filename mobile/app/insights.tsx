import React from "react";
import {
  Alert,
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
  fetchApiHealth,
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
  const [aiServerConfigured, setAiServerConfigured] = React.useState<
    boolean | null
  >(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  const webApiConfigured = isWebApiConfigured();

  const load = React.useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list, health] = await Promise.all([
        fetchAiInsightsList(activeWorkspace.id),
        webApiConfigured
          ? fetchApiHealth()
          : Promise.resolve({ reachable: false, aiConfigured: false }),
      ]);
      setInsights(list);
      setAiServerConfigured(health.aiConfigured);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load AI insights."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, webApiConfigured]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  async function handleGenerate() {
    if (!activeWorkspace || generating) return;
    setGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const created = await requestAiInsights(periodDays, activeWorkspace.id);
      setInsights((prev) => [created, ...prev]);
      setStatusMsg(
        `Gemini spending insights for the last ${periodDays} days generated and saved.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "AI generation failed."
      );
    } finally {
      setGenerating(false);
    }
  }

  function handleDelete(insightId: string) {
    if (!activeWorkspace) return;
    Alert.alert("Remove report", "Delete this saved AI insight report?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteAiInsightApi(insightId, activeWorkspace.id);
            setInsights((prev) => prev.filter((item) => item.id !== insightId));
            setStatusMsg("Saved insight report removed.");
          } catch (err) {
            setErrorMsg(
              err instanceof Error ? err.message : "Could not remove insight."
            );
          }
        },
      },
    ]);
  }

  const canGenerate = activeWorkspace?.role !== "viewer";
  const aiUnavailable = !webApiConfigured || aiServerConfigured === false;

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
          message="AI Insights is unavailable because EXPO_PUBLIC_API_URL is not configured in this build. Core finance features work via Supabase."
        />
      ) : aiServerConfigured === false ? (
        <StatusBanner
          kind="error"
          message="Backend server is reachable, but GEMINI_API_KEY is not configured in the Vercel server environment. Add GEMINI_API_KEY on Vercel and redeploy to enable AI insights."
        />
      ) : (
        <StatusBanner
          kind="info"
          message="AI analysis runs server-side via Next.js (/api/ai/insights) using your verified Supabase session. No Gemini API keys are stored on your phone."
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
            !webApiConfigured
              ? "Generate AI Insights (Web API Pending)"
              : aiServerConfigured === false
                ? "Generate AI Insights (Server Key Missing)"
                : generating
                  ? "Analyzing Spending..."
                  : "Generate AI Insights"
          }
          icon="sparkles-outline"
          loading={generating}
          disabled={aiUnavailable}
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
          description={
            aiUnavailable
              ? "Configure the Next.js backend URL and server-side GEMINI_API_KEY to enable AI spending reports."
              : "Select a 30-, 60-, or 90-day period above and tap Generate AI Insights to analyze your workspace transactions."
          }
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

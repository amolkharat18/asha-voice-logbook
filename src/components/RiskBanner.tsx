import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { RiskLevel } from "@/domain/types";

interface RiskBannerProps {
  riskLevel: RiskLevel;
  riskFlags: string[];
  recommendedAction: string;
}

const RISK_STYLES: Record<
  RiskLevel,
  {
    bg: string;
    border: string;
    badgeBg: string;
    title: string;
    textColor: string;
  }
> = {
  high: {
    bg: "#FEF2F2",
    border: "#DC2626",
    badgeBg: "#B91C1C",
    title: "HIGH RISK — URGENT ACTION",
    textColor: "#7F1D1D",
  },
  moderate: {
    bg: "#FFFBEB",
    border: "#D97706",
    badgeBg: "#B45309",
    title: "MODERATE RISK — FOLLOW-UP",
    textColor: "#78350F",
  },
  normal: {
    bg: "#ECFDF5",
    border: "#059669",
    badgeBg: "#047857",
    title: "NORMAL — ROUTINE SCHEDULE",
    textColor: "#064E3B",
  },
};

export function RiskBanner({
  riskLevel,
  riskFlags,
  recommendedAction,
}: RiskBannerProps) {
  const theme = RISK_STYLES[riskLevel];

  return (
    <View
      testID="risk-banner"
      style={[
        styles.container,
        { backgroundColor: theme.bg, borderColor: theme.border },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
          <Text style={styles.badgeText}>{theme.title}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: theme.textColor }]}>
          Triggered Clinical Flags ({riskFlags.length})
        </Text>
        {riskFlags.length === 0 ? (
          <Text style={[styles.bodyText, { color: theme.textColor }]}>
            • No clinical threshold flags triggered.
          </Text>
        ) : (
          riskFlags.map((flag) => (
            <Text key={flag} style={[styles.flagText, { color: theme.textColor }]}>
              • {flag}
            </Text>
          ))
        )}
      </View>

      <View style={[styles.actionBox, { borderColor: theme.border }]}>
        <Text style={[styles.sectionLabel, { color: theme.textColor }]}>
          Recommended PHC Action
        </Text>
        <Text style={[styles.actionText, { color: theme.textColor }]}>
          {recommendedAction}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 2,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  section: {
    gap: 4,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  flagText: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  actionBox: {
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 4,
  },
  actionText: {
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
});

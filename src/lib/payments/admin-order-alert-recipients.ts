import { ADMIN_ALLOWLIST, normalizeAdminEmail } from "@/config/admin-access";

export type AdminOrderAlertRecipient = {
  label: "Melissa" | "Karina" | "Trino";
  email: string;
  source: "admin_profiles" | "admin_allowlist";
};

export type AdminOrderAlertProfileRow = {
  email?: string | null;
  is_active?: boolean | null;
};

const ADMIN_ORDER_ALERT_LABEL_BY_EMAIL = {
  "melissa.ig.mo@gmail.com": "Melissa",
  "karina.iglesiaz@gmail.com": "Karina",
  "trinopc1@gmail.com": "Trino",
} as const satisfies Record<keyof typeof ADMIN_ALLOWLIST, AdminOrderAlertRecipient["label"]>;

export const ADMIN_ORDER_ALERT_EMAILS = Object.keys(ADMIN_ORDER_ALERT_LABEL_BY_EMAIL);

export function resolveAdminOrderAlertRecipients(profileRows: AdminOrderAlertProfileRow[] = []): AdminOrderAlertRecipient[] {
  const profileByEmail = new Map(profileRows.map((profile) => [normalizeAdminEmail(profile.email), profile]));

  return ADMIN_ORDER_ALERT_EMAILS.flatMap((email) => {
    const normalizedEmail = normalizeAdminEmail(email);
    const profile = profileByEmail.get(normalizedEmail);
    if (profile && !profile.is_active) return [];

    return [{
      label: ADMIN_ORDER_ALERT_LABEL_BY_EMAIL[normalizedEmail as keyof typeof ADMIN_ORDER_ALERT_LABEL_BY_EMAIL],
      email: normalizedEmail,
      source: profile ? "admin_profiles" : "admin_allowlist",
    }];
  });
}

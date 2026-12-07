import "server-only";

export const AI_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-v4-flash";
export const AI_MONTHLY_BUDGET_CENTS = Number(process.env.AI_MONTHLY_BUDGET_CENTS || 5000);

function enabled(name: string) {
  return process.env[name]?.toLowerCase() === "true";
}

export function adminAiEnabled() {
  return Boolean(process.env.DEEPSEEK_API_KEY) && enabled("AI_ADMIN_ENABLED");
}

export function customerAiEnabled() {
  return Boolean(process.env.DEEPSEEK_API_KEY) &&
    enabled("AI_CUSTOMER_REQUESTED_ENABLED") &&
    enabled("AI_ICP_APPROVED") &&
    enabled("AI_HTTPS_READY") &&
    enabled("AI_LOCAL_REGISTRATION_APPROVED") &&
    enabled("AI_PRIVACY_PUBLISHED");
}

export function customerAiStatus() {
  return {
    enabled: customerAiEnabled(),
    model: AI_MODEL,
    filingNumber: process.env.AI_MODEL_FILING_NUMBER || "",
  };
}

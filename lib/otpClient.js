const getApiBaseUrl = () =>
  (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/?$/, "/");

/**
 * Send or resend an OTP via the WhatsApp-first endpoint (POST api/otp/send).
 * Defaults to "whatsapp", with "sms" or "both" available as fallback channels.
 */
export async function sendOtpRequest({
  mobile,
  channel = "whatsapp",
  flag = null,
  name = null,
  email = null,
}) {
  const payload = { mobile, channel };
  if (flag) payload.flag = flag;
  if (name) payload.name = name;
  if (email) payload.email = email;

  const response = await fetch(`${getApiBaseUrl()}api/otp/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  const sent =
    response.ok &&
    typeof data?.message === "string" &&
    data.message.toLowerCase().startsWith("otp");

  return {
    ok: response.ok,
    sent,
    channel: data?.channel || channel,
    message: data?.message || data?.mobile || null,
    data,
  };
}

/**
 * Send registration OTP via the WhatsApp-first endpoint (POST api/otp/signup).
 */
export async function signupOtpRequest(formData, channel = "whatsapp") {
  if (formData instanceof FormData) {
    formData.set("channel", channel);
  }

  const response = await fetch(`${getApiBaseUrl()}api/otp/signup`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  const sent =
    response.ok &&
    typeof data?.message === "string" &&
    data.message.toLowerCase().startsWith("otp");

  return {
    ok: response.ok,
    sent,
    channel: data?.channel || channel,
    message: data?.message || null,
    data,
  };
}

/**
 * Verify an OTP code via the new endpoint (POST api/otp/verify).
 * Accepts either a plain object (sent as JSON) or a FormData instance.
 */
export async function verifyOtpRequest(payloadOrFormData) {
  const isFormData = payloadOrFormData instanceof FormData;
  const response = await fetch(`${getApiBaseUrl()}api/otp/verify`, {
    method: "POST",
    headers: isFormData ? undefined : { "Content-Type": "application/json" },
    body: isFormData ? payloadOrFormData : JSON.stringify(payloadOrFormData),
  });

  const data = await response.json().catch(() => ({}));
  const msgLower =
    typeof data?.message === "string" ? data.message.toLowerCase() : "";
  const isInvalid = msgLower.startsWith("invalid");
  const verified =
    response.ok &&
    !isInvalid &&
    (msgLower.includes("verified") ||
      msgLower.includes("customer registered") ||
      Boolean(data?.access_token));

  return {
    ok: response.ok,
    verified,
    message: data?.message || data?.otp || data?.mobile || null,
    data,
  };
}

/**
 * Localized channel delivery status text shown beneath the OTP verification input.
 */
export function getOtpSentChannelLabel(channel = "whatsapp", locale = "en") {
  const isRtl = locale === "ar";
  if (channel === "sms") {
    return isRtl
      ? "تم إرسال الرمز عبر رسالة نصية (SMS)."
      : "OTP sent via SMS.";
  }
  if (channel === "both") {
    return isRtl
      ? "تم إرسال الرمز عبر واتساب ورسالة نصية (SMS)."
      : "OTP sent on WhatsApp and SMS.";
  }
  return isRtl
    ? "تم إرسال الرمز عبر واتساب."
    : "OTP sent on WhatsApp.";
}

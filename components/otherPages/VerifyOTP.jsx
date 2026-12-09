"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setAccessToken as storeAccessToken, setAuthTokens } from "@/lib/apiClient";
import {
  sendOtpRequest,
  verifyOtpRequest,
  getOtpSentChannelLabel,
} from "@/lib/otpClient";

export default function VerifyOTP() {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [otpChannel, setOtpChannel] = useState("whatsapp");
  const [accessToken, setAccessToken] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [showOtpSuccessIcon, setShowOtpSuccessIcon] = useState(false);
  const [stepKey, setStepKey] = useState(1);

  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  const otpRef = useRef(null);
  const mobileRef = useRef(null);

  const isValidUAEMobile = /^05\d{8}$/.test(mobile);
  const bumpStepKey = () => setStepKey((k) => k + 1);

  useEffect(() => {
    const t = setTimeout(() => {
      if (step === 1 && mobileRef.current) mobileRef.current.focus();
      if (step === 2 && otpRef.current) otpRef.current.focus();
    }, 50);
    return () => clearTimeout(t);
  }, [step]);

  const startResendTimer = () => {
    setResendTimer(60);
    const timerInterval = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearInterval(timerInterval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qMobile = params.get("mobile");
      const qSent = params.get("sent");
      const qChannel = params.get("channel");
      if (qMobile && /^05\d{8}$/.test(qMobile)) {
        setMobile(qMobile);
        if (qSent === "1") {
          setOtpChannel(qChannel || "whatsapp");
          setStep(2);
        }
      }
    } catch {
      // ignore URL parse errors
    }
  }, []);

  const handleSendOTP = async (e, channel = "whatsapp", isResend = false) => {
    if (e?.preventDefault) e.preventDefault();
    setError(null);
    setMessage(null);

    if (!isValidUAEMobile) {
      setError("Please enter a valid UAE mobile number starting with 05 (10 digits).");
      return;
    }

    setLoading(true);
    try {
      const result = await sendOtpRequest({
        mobile: mobile.trim(),
        flag: "signup",
        channel,
      });

      if (result.sent) {
        setOtpChannel(result.channel);
        setMessage(result.message);
        setStep(2);
        bumpStepKey();
        if (isResend) {
          startResendTimer();
        } else {
          setResendTimer(0);
        }
      } else {
        setError(result.message || "Failed to send OTP.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const formData = new FormData(e.currentTarget);
      formData.append("mobile", mobile.trim());
      formData.append("flag", "signup");

      const result = await verifyOtpRequest(formData);
      const { data } = result;

      if (result.verified) {
        setAccessToken(data.access_token || null);
        setMessage(data.message || "OTP Verified Successfully");
        setShowOtpSuccessIcon(true);
        setAuthTokens({ access_token: data.access_token, refresh_token: data.refresh_token });
        localStorage.setItem("user", btoa(JSON.stringify(data.data)));

        setTimeout(() => {
          setShowOtpSuccessIcon(false);
          router.push("/account_dashboard");
        }, 1500);
      } else {
        setError(result.message || "Invalid OTP or mobile number.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async (channel = "sms") => {
    await handleSendOTP(null, channel, true);
  };

  return (
    <section className="login-register container">
      <h2 className="text-center fs-3 mb-xl-4">
        {step === 1 && "Enter Your Mobile Number"}
        {step === 2 && "Verify OTP"}
      </h2>

      {/* Success icon */}
      {showOtpSuccessIcon && (
        <div className="d-flex justify-content-center mb-2 fade-in">
          <span className="check-wrap" title="Verified">
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="11" stroke="currentColor" strokeWidth="2" opacity="0.2" />
              <path d="M7 12l3 3 7-7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      )}

      {message && <p className="text-success text-center">{message}</p>}
      {error && <p className="text-danger text-center">{error}</p>}

      <div key={stepKey} className="step-fade">
        {step === 1 && (
          <form onSubmit={(e) => handleSendOTP(e, "whatsapp", false)}>
            <div className="form-floating mb-3">
              <input
                ref={mobileRef}
                name="mobile"
                type="text"
                className="form-control form-control_gray"
                placeholder="Mobile Number *"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                required
              />
              <label>Mobile Number (Eg. 0500000000)*</label>
            </div>
            <button type="submit" className="btn btn-primary w-100" disabled={loading}>
              {loading ? "Sending OTP..." : "Send OTP"}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleVerifyOTP}>
            <div className="form-floating mb-2">
              <input
                ref={otpRef}
                name="otp"
                type="text"
                inputMode="numeric"
                className="form-control form-control_gray"
                placeholder="Enter OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
              />
              <label>Enter OTP *</label>
            </div>

            <div className="mb-3" style={{ fontSize: "0.85rem", color: "#555" }}>
              <div>{getOtpSentChannelLabel(otpChannel, "en")}</div>
              <div className="mt-1">
                {resendTimer > 0 ? (
                  <small className="text-muted">Resend available in {resendTimer}s</small>
                ) : (
                  <span className="d-inline-flex flex-wrap align-items-center gap-2">
                    <span className="text-muted">Didn&apos;t receive it?</span>
                    {otpChannel !== "whatsapp" && (
                      <button
                        type="button"
                        className="btn btn-link p-0"
                        style={{ fontSize: "0.85rem" }}
                        onClick={() => handleResendOTP("whatsapp")}
                        disabled={loading}
                      >
                        Send on WhatsApp
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-link p-0"
                      style={{ fontSize: "0.85rem" }}
                      onClick={() => handleResendOTP("sms")}
                      disabled={loading}
                    >
                      Send via SMS
                    </button>
                    <button
                      type="button"
                      className="btn btn-link p-0"
                      style={{ fontSize: "0.85rem" }}
                      onClick={() => handleResendOTP("both")}
                      disabled={loading}
                    >
                      Send on both
                    </button>
                  </span>
                )}
              </div>
            </div>

            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-secondary w-50"
                onClick={() => {
                  setStep(1);
                  setResendTimer(0);
                  bumpStepKey();
                }}
                disabled={loading}
              >
                Change Mobile
              </button>
              <button type="submit" className="btn btn-primary w-50" disabled={loading}>
                {loading ? "Verifying..." : "Verify OTP"}
              </button>
            </div>
          </form>
        )}

        <div className="customer-option mt-4 text-center">
          <span className="text-secondary">Back to</span>{" "}
          <Link href="/login_register" className="btn-text">
            Login
          </Link>
        </div>
      </div>

      {/* minimal styles for fade and success check icon */}
      <style jsx>{`
        .step-fade {
          animation: fadeIn 280ms ease both;
        }
        .fade-in {
          animation: fadeIn 220ms ease both;
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(4px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .check-wrap {
          display: inline-flex;
          color: #28a745;
        }
      `}</style>
    </section>
  );
}

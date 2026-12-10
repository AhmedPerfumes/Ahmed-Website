"use client";

import { closeModalUserlogin } from "@/utlis/aside";
import { useEffect, useState } from "react";
import { setAuthTokens } from "@/lib/apiClient";
import {
  signupOtpRequest,
  sendOtpRequest,
  verifyOtpRequest,
  getOtpSentChannelLabel,
} from "@/lib/otpClient";
import { useUser } from "@/context/UserContext";
import { useLocale } from "next-intl";

export default function CustomerLogin() {
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { setUser, setIsLoggedIn } = useUser();

  const [activeView, setActiveView] = useState("login"); // "login" | "register" | "forgot"
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Login state
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  // Register + inline OTP state
  const [registerStep, setRegisterStep] = useState(1); // 1: details | 2: otp
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regMobile, setRegMobile] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpChannel, setOtpChannel] = useState("whatsapp");
  const [resendTimer, setResendTimer] = useState(0);

  // In-drawer Forgot Password OTP state (keeps user on Checkout instead of navigating to /reset_password)
  const [forgotStep, setForgotStep] = useState(1); // 1: mobile | 2: otp | 3: new password
  const [forgotMobile, setForgotMobile] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotChannel, setForgotChannel] = useState("whatsapp");
  const [forgotCustomerId, setForgotCustomerId] = useState(null);
  const [forgotAccessToken, setForgotAccessToken] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    const pageOverlay = document.getElementById("pageOverlay");
    if (pageOverlay) {
      pageOverlay.addEventListener("click", closeModalUserlogin);
    }

    const handleOpenEvent = (e) => {
      const requestedView = e?.detail?.view === "register" ? "register" : "login";
      setActiveView(requestedView);
      setError(null);
      setSuccess(null);
      if (requestedView === "login") {
        setRegisterStep(1);
        setForgotStep(1);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        const userAside = document.getElementById("userAside");
        if (userAside?.classList.contains("aside_visible")) {
          closeModalUserlogin();
        }
      }
    };

    window.addEventListener("open-user-aside", handleOpenEvent);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      if (pageOverlay) {
        pageOverlay.removeEventListener("click", closeModalUserlogin);
      }
      window.removeEventListener("open-user-aside", handleOpenEvent);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const savedMobile = localStorage.getItem("remembered_mobile");
    if (savedMobile) {
      setMobile(savedMobile);
      setRememberMe(true);
    }
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendTimer]);

  const switchView = (nextView) => {
    setError(null);
    setSuccess(null);
    setRegisterStep(1);
    setOtp("");
    setForgotStep(1);
    setForgotOtp("");
    setNewPassword("");
    setConfirmPassword("");
    if (nextView === "forgot" && mobile && !forgotMobile) {
      setForgotMobile(mobile);
    }
    setActiveView(nextView);
  };

  const completeSessionLogin = (data) => {
    setAuthTokens({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });

    if (data?.data) {
      localStorage.setItem("user", btoa(JSON.stringify(data.data)));
      const defaultAddr = data?.data?.addresses?.find((addr) => addr.is_default);
      if (defaultAddr) {
        localStorage.setItem(
          "address",
          btoa(JSON.stringify({ ...defaultAddr, is_default: 1 }))
        );
      }
      setUser(data.data);
    }

    setIsLoggedIn(true);
    setPassword("");

    setTimeout(() => {
      closeModalUserlogin();
      setSuccess(null);
    }, 350);
  };

  const handleDrawerFormKeyDown = (e) => {
    if (
      e.key !== "Enter" ||
      e.defaultPrevented ||
      e.shiftKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    ) {
      return;
    }
    const target = e.target;
    if (!target) return;
    const tag = target.tagName;
    if (tag === "BUTTON" || tag === "A") return;
    if (tag === "INPUT" && target.type === "checkbox") {
      e.preventDefault();
      target.click();
      return;
    }
    const formEl = target.closest("form");
    if (!formEl) return;
    const boxes = Array.from(
      formEl.querySelectorAll(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select, textarea'
      )
    ).filter(
      (el) =>
        !el.disabled &&
        !el.readOnly &&
        (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0)
    );
    const idx = boxes.indexOf(target);
    if (idx !== -1 && idx + 1 < boxes.length) {
      e.preventDefault();
      boxes[idx + 1].focus();
    }
  };

  async function onLogin(event) {
    event.preventDefault();
    setIsLoading(true);
    const trimmedMobile = mobile.trim();

    if (trimmedMobile === "") {
      setError(isRtl ? "رقم الجوال مطلوب" : "Mobile Number is Required");
      setSuccess(null);
      setIsLoading(false);
      return;
    }

    if (!/^\d{10}$/.test(trimmedMobile)) {
      setError(
        isRtl
          ? "يرجى إدخال رقم جوال صحيح مكون من 10 أرقام (مثال: 0500000000)"
          : "Invalid Mobile Number (10 digits, e.g. 0500000000)"
      );
      setSuccess(null);
      setIsLoading(false);
      return;
    }

    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("mobile", trimmedMobile);
      formData.append("password", password);

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}api/signin`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(
          isRtl
            ? "تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى."
            : "Failed to sign in. Please try again."
        );
      }

      const data = await response.json();
      if (!data?.message || !data.message.startsWith("Login")) {
        setError(data?.message || (isRtl ? "بيانات الدخول غير صحيحة" : "Invalid credentials"));
        setSuccess(null);
      } else {
        if (rememberMe) {
          localStorage.setItem("remembered_mobile", trimmedMobile);
        } else {
          localStorage.removeItem("remembered_mobile");
        }

        setSuccess(isRtl ? "تم تسجيل الدخول بنجاح" : data.message);
        setError(null);
        completeSessionLogin(data);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function onRegister(event) {
    event.preventDefault();
    setIsLoading(true);
    const trimmedMobile = regMobile.trim();

    if (trimmedMobile === "") {
      setError(isRtl ? "رقم الجوال مطلوب" : "Mobile Number is Required");
      setSuccess(null);
      setIsLoading(false);
      return;
    }

    if (!/^\d{10}$/.test(trimmedMobile)) {
      setError(
        isRtl
          ? "يرجى إدخال رقم جوال صحيح مكون من 10 أرقام (مثال: 0500000000)"
          : "Invalid Mobile Number (10 digits, e.g. 0500000000)"
      );
      setSuccess(null);
      setIsLoading(false);
      return;
    }

    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("name", regName.trim());
      formData.append("email", regEmail.trim());
      formData.append("mobile", trimmedMobile);
      formData.append("password", regPassword);
      formData.append("channel", "whatsapp");

      const result = await signupOtpRequest(formData, "whatsapp");

      if (!result.ok) {
        throw new Error(
          isRtl
            ? "تعذر إرسال البيانات. يرجى المحاولة مرة أخرى."
            : "Failed to submit registration. Please try again."
        );
      }

      if (!result.sent) {
        setError(result.message);
        setSuccess(null);
      } else {
        setOtpChannel(result.channel || "whatsapp");
        setSuccess(result.message);
        setError(null);
        setResendTimer(30);
        setRegisterStep(2);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResendOtp(channel = "sms") {
    if (resendTimer > 0 || isLoading) return;
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await sendOtpRequest({
        mobile: regMobile.trim(),
        flag: "signup",
        channel,
        name: regName.trim() || null,
        email: regEmail.trim() || null,
      });

      if (result.sent) {
        setOtpChannel(result.channel || channel);
        setSuccess(result.message);
        setResendTimer(60);
      } else {
        setError(result.message || (isRtl ? "فشل إرسال الرمز" : "Failed to send OTP."));
      }
    } catch {
      setError(isRtl ? "فشل إرسال الرمز. حاول مرة أخرى." : "Failed to send OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function onVerifyRegisterOtp(event) {
    event.preventDefault();
    if (!otp.trim()) {
      setError(isRtl ? "يرجى إدخال رمز التحقق" : "Please enter the OTP code");
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        name: regName.trim(),
        email: regEmail.trim(),
        mobile: regMobile.trim(),
        password: regPassword,
        otp: otp.trim(),
        flag: "signup",
      };

      const result = await verifyOtpRequest(payload);
      const { data } = result;

      if (!result.verified || !data?.access_token) {
        setError(result.message || (isRtl ? "رمز التحقق غير صحيح" : "Invalid OTP"));
      } else {
        setSuccess(isRtl ? "تم تفعيل الحساب بنجاح" : "Account verified successfully.");
        setRegPassword("");
        setOtp("");
        setRegisterStep(1);
        completeSessionLogin(data);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleForgotSendOtp(event, channel = "whatsapp", isResend = false) {
    if (event?.preventDefault) event.preventDefault();
    const trimmed = forgotMobile.trim();

    if (!/^05\d{8}$/.test(trimmed)) {
      setError(
        isRtl
          ? "يرجى إدخال رقم جوال صحيح يبدأ بـ 05 (10 أرقام)"
          : "Please enter a valid 10-digit mobile number starting with 05."
      );
      setSuccess(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await sendOtpRequest({
        mobile: trimmed,
        flag: "fpassword",
        channel,
      });

      if (result.sent) {
        setForgotChannel(result.channel || channel);
        setSuccess(result.message || (isRtl ? "تم إرسال رمز التحقق." : "OTP sent successfully."));
        setForgotStep(2);
        setResendTimer(isResend ? 60 : 30);
      } else {
        setError(result.message || (isRtl ? "تعذر إرسال رمز التحقق." : "Failed to send OTP."));
      }
    } catch {
      setError(isRtl ? "حدث خطأ. يرجى المحاولة مرة أخرى." : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleForgotVerifyOtp(event) {
    event.preventDefault();
    if (!forgotOtp.trim()) {
      setError(isRtl ? "يرجى إدخال رمز التحقق" : "Please enter the OTP code.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await verifyOtpRequest({
        mobile: forgotMobile.trim(),
        otp: forgotOtp.trim(),
        flag: "fpassword",
      });
      const { data } = result;

      if (result.verified) {
        setForgotCustomerId(data?.data?.id ?? null);
        setForgotAccessToken(data?.access_token ?? null);
        setSuccess(isRtl ? "تم التحقق من الرمز. أدخل كلمة المرور الجديدة." : "OTP verified. Set your new password.");
        setForgotStep(3);
      } else {
        setError(result.message || (isRtl ? "رمز التحقق غير صحيح" : "Invalid OTP."));
      }
    } catch {
      setError(isRtl ? "حدث خطأ. يرجى المحاولة مرة أخرى." : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleForgotUpdatePassword(event) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 6) {
      setError(
        isRtl
          ? "يجب أن تتكون كلمة المرور من 6 أحرف على الأقل."
          : "Password must be at least 6 characters."
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(isRtl ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const headers = { "Content-Type": "application/json" };
      if (forgotAccessToken) {
        headers["Authorization"] = `Bearer ${forgotAccessToken}`;
      }

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}api/customerUpdate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          customer_id: forgotCustomerId,
          customer_password: newPassword,
          flag: "fpassword",
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setMobile(forgotMobile.trim());
        setActiveView("login");
        setForgotStep(1);
        setForgotOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setError(null);
        setSuccess(
          isRtl
            ? "تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن."
            : "Password updated! Please sign in with your new password."
        );
      } else {
        setError(data?.message || (isRtl ? "تعذر تحديث كلمة المرور." : "Failed to update password."));
      }
    } catch {
      setError(isRtl ? "حدث خطأ. يرجى المحاولة مرة أخرى." : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      id="userAside"
      dir={isRtl ? "rtl" : "ltr"}
      className="aside aside_right overflow-y-auto customer-forms"
    >
      {activeView === "login" && (
        <div className="customer__login">
          <div className="aside-header d-flex align-items-center justify-content-between">
            <h3 className="text-uppercase fs-6 mb-0">
              {isRtl ? "تسجيل الدخول" : "Sign In"}
            </h3>
            <button
              type="button"
              onClick={() => closeModalUserlogin()}
              aria-label={isRtl ? "إغلاق" : "Close"}
              className={`btn-close-lg js-close-aside ${isRtl ? "me-auto" : "ms-auto"}`}
            />
          </div>

          <form onSubmit={onLogin} onKeyDown={handleDrawerFormKeyDown} noValidate className="aside-content">
            {error && (
              <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                {error}
              </div>
            )}
            {!error && success && (
              <div className="alert alert-success py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                {success}
              </div>
            )}

            <div className="form-label-fixed mb-3">
              <label className="form-label">
                {isRtl
                  ? "رقم الجوال (مثال: 0500000000) *"
                  : "Mobile Number (e.g. 0500000000) *"}
              </label>
              <input
                name="mobile"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="tel-national"
                enterKeyHint="next"
                maxLength={10}
                dir="ltr"
                className="form-control form-control_gray"
                placeholder="0500000000"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/[^\d]/g, ""))}
                required
              />
            </div>

            <div className="pb-2" />

            <div className="form-label-fixed mb-3">
              <label className="form-label">
                {isRtl ? "كلمة المرور *" : "Password *"}
              </label>
              <input
                name="password"
                className="form-control form-control_gray"
                type="password"
                autoComplete="current-password"
                enterKeyHint="done"
                placeholder="********"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="d-flex align-items-center justify-content-between mb-3 pb-2 gap-2">
              <div className="form-check mb-0">
                <input
                  id="asideRememberMe"
                  name="remember"
                  className="form-check-input form-check-input_fill"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <label htmlFor="asideRememberMe" className="form-check-label text-secondary">
                  {isRtl ? "تذكرني" : "Remember me"}
                </label>
              </div>
              <button
                type="button"
                onClick={() => switchView("forgot")}
                className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
              >
                {isRtl ? "نسيت كلمة المرور؟" : "Lost password?"}
              </button>
            </div>

            <button
              type="submit"
              className="btn btn-primary w-100 text-uppercase"
              disabled={isLoading}
            >
              {isLoading
                ? isRtl
                  ? "جاري تسجيل الدخول..."
                  : "Signing in..."
                : isRtl
                ? "تسجيل الدخول"
                : "Sign In"}
            </button>

            <div className="customer-option mt-4 text-center">
              <span className="text-secondary">
                {isRtl ? "ليس لديك حساب؟" : "No account yet?"}
              </span>{" "}
              <button
                type="button"
                onClick={() => switchView("register")}
                className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
              >
                {isRtl ? "إنشاء حساب" : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeView === "forgot" && (
        <div className="customer__login">
          <div className="aside-header d-flex align-items-center justify-content-between">
            <h3 className="text-uppercase fs-6 mb-0">
              {forgotStep === 1
                ? isRtl
                  ? "استعادة كلمة المرور"
                  : "Reset Password"
                : forgotStep === 2
                ? isRtl
                  ? "تأكيد الرمز"
                  : "Verify OTP"
                : isRtl
                ? "كلمة مرور جديدة"
                : "Set New Password"}
            </h3>
            <button
              type="button"
              onClick={() => closeModalUserlogin()}
              aria-label={isRtl ? "إغلاق" : "Close"}
              className={`btn-close-lg js-close-aside ${isRtl ? "me-auto" : "ms-auto"}`}
            />
          </div>

          {forgotStep === 1 && (
            <form
              onSubmit={(e) => handleForgotSendOtp(e, "whatsapp", false)}
              onKeyDown={handleDrawerFormKeyDown}
              noValidate
              className="aside-content"
            >
              {error && (
                <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {error}
                </div>
              )}
              {!error && success && (
                <div className="alert alert-success py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {success}
                </div>
              )}

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl
                    ? "رقم الجوال المسجل (0500000000) *"
                    : "Registered Mobile (0500000000) *"}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="tel-national"
                  enterKeyHint="send"
                  maxLength={10}
                  dir="ltr"
                  className="form-control form-control_gray"
                  placeholder="0500000000"
                  value={forgotMobile}
                  onChange={(e) => setForgotMobile(e.target.value.replace(/[^\d]/g, ""))}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary w-100 text-uppercase" disabled={isLoading}>
                {isLoading
                  ? isRtl
                    ? "جاري الإرسال..."
                    : "Sending OTP..."
                  : isRtl
                  ? "إرسال رمز التحقق"
                  : "Send Verification Code"}
              </button>

              <div className="customer-option mt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
                >
                  {isRtl ? "العودة لتسجيل الدخول" : "Back to Sign In"}
                </button>
              </div>
            </form>
          )}

          {forgotStep === 2 && (
            <form
              onSubmit={handleForgotVerifyOtp}
              onKeyDown={handleDrawerFormKeyDown}
              noValidate
              className="aside-content"
            >
              <p className="text-secondary mb-2" style={{ fontSize: "0.85rem" }}>
                {getOtpSentChannelLabel(forgotChannel, locale)} (<span dir="ltr">{forgotMobile}</span>)
              </p>

              {error && (
                <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {error}
                </div>
              )}
              {!error && success && (
                <div className="alert alert-success py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {success}
                </div>
              )}

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "رمز التحقق (OTP) *" : "Verification Code (OTP) *"}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  enterKeyHint="done"
                  maxLength={6}
                  dir="ltr"
                  className="form-control form-control_gray text-center fw-semibold"
                  placeholder="------"
                  value={forgotOtp}
                  onChange={(e) => setForgotOtp(e.target.value.replace(/[^\d]/g, ""))}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary w-100 text-uppercase mb-3" disabled={isLoading}>
                {isLoading
                  ? isRtl
                    ? "جاري التحقق..."
                    : "Verifying..."
                  : isRtl
                  ? "تحقق من الرمز"
                  : "Verify Code"}
              </button>

              <div className="d-flex flex-column gap-2 text-center" style={{ fontSize: "0.825rem" }}>
                {resendTimer > 0 ? (
                  <span className="text-secondary">
                    {isRtl
                      ? `إعادة الإرسال خلال ${resendTimer} ثانية`
                      : `Resend code in ${resendTimer}s`}
                  </span>
                ) : (
                  <div className="d-flex justify-content-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleForgotSendOtp(null, "sms", true)}
                      disabled={isLoading}
                      className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
                    >
                      {isRtl ? "إرسال عبر SMS" : "Send via SMS"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleForgotSendOtp(null, "whatsapp", true)}
                      disabled={isLoading}
                      className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
                    >
                      {isRtl ? "إعادة إرسال واتساب" : "Resend WhatsApp"}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="btn-text bg-transparent border-0 p-0 text-secondary mt-1"
                >
                  {isRtl ? "العودة لتسجيل الدخول" : "Back to Sign In"}
                </button>
              </div>
            </form>
          )}

          {forgotStep === 3 && (
            <form
              onSubmit={handleForgotUpdatePassword}
              onKeyDown={handleDrawerFormKeyDown}
              noValidate
              className="aside-content"
            >
              {error && (
                <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {error}
                </div>
              )}

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "كلمة المرور الجديدة *" : "New Password *"}
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  enterKeyHint="next"
                  className="form-control form-control_gray"
                  placeholder="********"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "تأكيد كلمة المرور الجديدة *" : "Confirm New Password *"}
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  enterKeyHint="done"
                  className="form-control form-control_gray"
                  placeholder="********"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary w-100 text-uppercase" disabled={isLoading}>
                {isLoading
                  ? isRtl
                    ? "جاري التحديث..."
                    : "Updating..."
                  : isRtl
                  ? "تحديث كلمة المرور"
                  : "Update Password"}
              </button>
            </form>
          )}
        </div>
      )}

      {activeView === "register" && (
        <div className="customer__register">
          <div className="aside-header d-flex align-items-center justify-content-between">
            <h3 className="text-uppercase fs-6 mb-0">
              {registerStep === 2
                ? isRtl
                  ? "تأكيد رقم الجوال"
                  : "Verify Mobile"
                : isRtl
                ? "إنشاء حساب"
                : "Create an Account"}
            </h3>
            <button
              type="button"
              onClick={() => closeModalUserlogin()}
              aria-label={isRtl ? "إغلاق" : "Close"}
              className={`btn-close-lg js-close-aside ${isRtl ? "me-auto" : "ms-auto"}`}
            />
          </div>

          {registerStep === 1 ? (
            <form
              onSubmit={onRegister}
              onKeyDown={handleDrawerFormKeyDown}
              noValidate
              className="aside-content"
            >
              {error && (
                <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {error}
                </div>
              )}
              {!error && success && (
                <div className="alert alert-success py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {success}
                </div>
              )}

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "الاسم الكامل *" : "Full Name *"}
                </label>
                <input
                  name="name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  className="form-control form-control_gray"
                  placeholder={isRtl ? "الاسم الكامل" : "Full Name"}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  required
                />
              </div>

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "البريد الإلكتروني *" : "Email Address *"}
                </label>
                <input
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  enterKeyHint="next"
                  dir="ltr"
                  className="form-control form-control_gray"
                  placeholder="name@example.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl
                    ? "رقم الجوال (مثال: 0500000000) *"
                    : "Mobile Number (e.g. 0500000000) *"}
                </label>
                <input
                  name="mobile"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="tel-national"
                  enterKeyHint="next"
                  maxLength={10}
                  dir="ltr"
                  className="form-control form-control_gray"
                  placeholder="0500000000"
                  value={regMobile}
                  onChange={(e) => setRegMobile(e.target.value.replace(/[^\d]/g, ""))}
                  required
                />
              </div>

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "كلمة المرور *" : "Password *"}
                </label>
                <input
                  name="password"
                  className="form-control form-control_gray"
                  type="password"
                  autoComplete="new-password"
                  enterKeyHint="done"
                  placeholder="********"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  required
                />
              </div>

              <p className="text-secondary mb-3" style={{ fontSize: "0.8rem" }}>
                {isRtl
                  ? "تُستخدم بياناتك الشخصية لإدارة حسابك وتحسين تجربتك وفقاً لسياسة الخصوصية."
                  : "Your personal data will be used to manage access to your account as described in our privacy policy."}
              </p>

              <button
                type="submit"
                className="btn btn-primary w-100 text-uppercase"
                disabled={isLoading}
              >
                {isLoading
                  ? isRtl
                    ? "جاري الإرسال..."
                    : "Sending OTP..."
                  : isRtl
                  ? "إنشاء حساب"
                  : "Create Account"}
              </button>

              <div className="customer-option mt-4 text-center">
                <span className="text-secondary">
                  {isRtl ? "لديك حساب بالفعل؟" : "Already have an account?"}
                </span>{" "}
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
                >
                  {isRtl ? "تسجيل الدخول" : "Sign In"}
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={onVerifyRegisterOtp}
              onKeyDown={handleDrawerFormKeyDown}
              noValidate
              className="aside-content"
            >
              <p className="text-secondary mb-2" style={{ fontSize: "0.85rem" }}>
                {getOtpSentChannelLabel(otpChannel, locale)} (<span dir="ltr">{regMobile}</span>)
              </p>

              {error && (
                <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {error}
                </div>
              )}
              {!error && success && (
                <div className="alert alert-success py-2 px-3 mb-3" style={{ fontSize: "0.825rem" }}>
                  {success}
                </div>
              )}

              <div className="form-label-fixed mb-3">
                <label className="form-label">
                  {isRtl ? "رمز التحقق (OTP) *" : "Verification Code (OTP) *"}
                </label>
                <input
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  enterKeyHint="done"
                  maxLength={6}
                  dir="ltr"
                  className="form-control form-control_gray text-center fw-semibold"
                  placeholder="------"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, ""))}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-100 text-uppercase mb-3"
                disabled={isLoading}
              >
                {isLoading
                  ? isRtl
                    ? "جاري التحقق..."
                    : "Verifying..."
                  : isRtl
                  ? "تأكيد وإنشاء الحساب"
                  : "Verify & Sign In"}
              </button>

              <div className="d-flex flex-column gap-2 text-center" style={{ fontSize: "0.825rem" }}>
                {resendTimer > 0 ? (
                  <span className="text-secondary">
                    {isRtl
                      ? `إعادة إرسال الرمز خلال ${resendTimer} ثانية`
                      : `Resend code in ${resendTimer}s`}
                  </span>
                ) : (
                  <div className="d-flex justify-content-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleResendOtp("sms")}
                      disabled={isLoading}
                      className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
                    >
                      {isRtl ? "إرسال عبر SMS" : "Send via SMS"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResendOtp("whatsapp")}
                      disabled={isLoading}
                      className="btn-text bg-transparent border-0 p-0 text-decoration-underline"
                    >
                      {isRtl ? "إعادة إرسال واتساب" : "Resend WhatsApp"}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRegisterStep(1);
                    setError(null);
                    setSuccess(null);
                  }}
                  className="btn-text bg-transparent border-0 p-0 text-secondary mt-1"
                >
                  {isRtl ? "تعديل رقم الجوال" : "Edit mobile number"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

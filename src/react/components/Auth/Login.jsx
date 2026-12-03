import { useState } from "react";
import {
  isSupabaseConfigured,
  supabase,
} from "../../../supabase.js";
import "./AuthModal.css";

function Login({ onSwitchToSignUp, onClose }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleGoogleLogin = async () => {
    setErrorMessage("");
    setSuccessMessage("");

    if (!isSupabaseConfigured) {
      setErrorMessage(
        "Google sign-in is unavailable because Supabase is not configured."
      );
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.href },
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error("STAR Google login failed:", error);
      setErrorMessage(
        error?.message ||
          "Google sign-in could not be completed. Confirm that the Google provider is enabled in Supabase."
      );
    } finally {
      setLoading(false);
    }
  };

  /* =======================================================
     REAL SUPABASE LOGIN
  ======================================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    const cleanEmail = email.trim();

    if (!cleanEmail || !password) {
      setErrorMessage(
        "Please enter your email and password."
      );
      return;
    }

    try {
      setLoading(true);

      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

      if (error) {
        throw error;
      }

      if (!data?.user) {
        throw new Error(
          "Login was not completed. Please try again."
        );
      }

      /*
       * Tell Header that the user is now logged in.
       */
      window.dispatchEvent(
        new CustomEvent("star:auth-success", {
          detail: {
            user: data.user,
          },
        })
      );

      setSuccessMessage(
        "Login successful."
      );

      /*
       * Close the login modal after a short delay
       * so the user can see the success message.
       */
      window.setTimeout(() => {
        onClose();
      }, 500);

    } catch (error) {
      console.error(
        "STAR login error:",
        error
      );

      setErrorMessage(
        error?.message ||
          "Unable to log in. Please check your details and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="star-auth-content">

      <div className="star-auth-header">

        <div className="star-auth-logo">
          ★
        </div>

        <h2>
          Welcome back
        </h2>

        <p>
          Log in to your STAR account
        </p>

      </div>

      {/* GOOGLE */}

      <button
        type="button"
        className="star-auth-google"
        onClick={handleGoogleLogin}
        disabled={loading}
      >
        <span className="star-auth-google-icon">
          G
        </span>

        <span>
          Continue with Google
        </span>
      </button>

      <div className="star-auth-divider">
        <span>
          or
        </span>
      </div>

      {/* FORM */}

      <form
        className="star-auth-form"
        onSubmit={handleSubmit}
      >

        <label>
          Email
        </label>

        <input
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setErrorMessage("");
          }}
          placeholder="Enter your email"
          autoComplete="email"
          required
          disabled={loading}
        />

        <label>
          Password
        </label>

        <input
          type="password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrorMessage("");
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
          required
          disabled={loading}
        />

        {errorMessage && (
          <div
            style={{
              marginTop: "4px",
              padding: "10px 12px",
              borderRadius: "8px",
              fontSize: "13px",
              lineHeight: "1.4",
              background: "rgba(220, 38, 38, 0.08)",
              color: "#dc2626",
            }}
            role="alert"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            style={{
              marginTop: "4px",
              padding: "10px 12px",
              borderRadius: "8px",
              fontSize: "13px",
              lineHeight: "1.4",
              background: "rgba(34, 197, 94, 0.08)",
              color: "#16a34a",
            }}
            role="status"
          >
            {successMessage}
          </div>
        )}

        <button
          type="submit"
          className="star-auth-primary"
          disabled={loading}
        >
          {loading
            ? "Logging in..."
            : "Log In"}
        </button>

      </form>

      <div className="star-auth-switch">

        <span>
          Don't have an account?
        </span>

        <button
          type="button"
          onClick={onSwitchToSignUp}
          disabled={loading}
        >
          Sign Up
        </button>

      </div>

      <button
        type="button"
        className="star-auth-close"
        onClick={onClose}
        aria-label="Close"
        disabled={loading}
      >
        ×
      </button>

    </div>
  );
}

export default Login;

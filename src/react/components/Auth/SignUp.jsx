import { useState } from "react";
import {
  isSupabaseConfigured,
  supabase,
} from "../../../supabase.js";
import "./AuthModal.css";

function SignUp({ onSwitchToLogin, onClose }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleGoogleSignUp = async () => {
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
      console.error("STAR Google sign-up failed:", error);
      setErrorMessage(
        error?.message ||
          "Google sign-in could not be completed. Confirm that the Google provider is enabled in Supabase."
      );
    } finally {
      setLoading(false);
    }
  };

  /* =======================================================
     REAL SUPABASE SIGN UP
  ======================================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setErrorMessage("Please enter your name.");
      return;
    }

    if (!cleanEmail) {
      setErrorMessage("Please enter your email.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage(
        "Password must be at least 6 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage(
        "Passwords do not match."
      );
      return;
    }

    try {
      setLoading(true);

      const { data, error } =
        await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
            },
          },
        });

      if (error) {
        throw error;
      }

      /*
       * If Supabase immediately creates a session,
       * the user is already logged in.
       */
      if (data?.session && data?.user) {
        window.dispatchEvent(
          new CustomEvent("star:auth-success", {
            detail: {
              user: data.user,
            },
          })
        );

        setSuccessMessage(
          "Account created successfully."
        );

        window.setTimeout(() => {
          onClose();
        }, 500);

        return;
      }

      /*
       * If email confirmation is enabled in Supabase,
       * there will be no session yet.
       */
      setSuccessMessage(
        "Account created. Please check your email to confirm your account."
      );

    } catch (error) {
      console.error(
        "STAR signup error:",
        error
      );

      setErrorMessage(
        error?.message ||
          "Unable to create your account. Please try again."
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
          Create your STAR account
        </h2>

        <p>
          Join STAR and create your account
        </p>

      </div>

      {/* GOOGLE */}

      <button
        type="button"
        className="star-auth-google"
        onClick={handleGoogleSignUp}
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

      {/* SIGN UP FORM */}

      <form
        className="star-auth-form"
        onSubmit={handleSubmit}
      >

        <label>
          Name
        </label>

        <input
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrorMessage("");
          }}
          placeholder="Enter your name"
          autoComplete="name"
          required
          disabled={loading}
        />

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
          placeholder="Create a password"
          autoComplete="new-password"
          required
          disabled={loading}
        />

        <label>
          Confirm Password
        </label>

        <input
          type="password"
          value={confirmPassword}
          onChange={(event) => {
            setConfirmPassword(event.target.value);
            setErrorMessage("");
          }}
          placeholder="Confirm your password"
          autoComplete="new-password"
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
            ? "Creating account..."
            : "Create Account"}
        </button>

      </form>

      <div className="star-auth-switch">

        <span>
          Already have an account?
        </span>

        <button
          type="button"
          onClick={onSwitchToLogin}
          disabled={loading}
        >
          Log In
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

export default SignUp;

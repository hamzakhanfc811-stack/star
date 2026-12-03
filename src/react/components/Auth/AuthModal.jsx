import { useState } from "react";
import "./AuthModal.css";

import Login from "./Login.jsx";
import SignUp from "./SignUp.jsx";

function AuthModal({ isOpen, onClose }) {
  const [mode, setMode] = useState("login");

  if (!isOpen) {
    return null;
  }

  const switchToSignUp = () => {
    setMode("signup");
  };

  const switchToLogin = () => {
    setMode("login");
  };

  const handleOverlayClick = (event) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="star-auth-overlay"
      onClick={handleOverlayClick}
    >
      <div className="star-auth-modal">
        {mode === "login" ? (
          <Login
            onSwitchToSignUp={switchToSignUp}
            onClose={onClose}
          />
        ) : (
          <SignUp
            onSwitchToLogin={switchToLogin}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}

export default AuthModal;


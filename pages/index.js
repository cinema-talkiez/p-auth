// pages/index.js
import { useState } from "react";

export default function Home() {
  const [mode, setMode] = useState("login"); // 'login' | 'register'
  const [regStep, setRegStep] = useState(1); // 1=init, 2=scan+verify
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [qr, setQr] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [totp, setTotp] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function callFn(path, body) {
    const res = await fetch(`/.netlify/functions/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || "Request failed");
    return data;
  }

  // Register init (generate secret + qr)
  const handleRegisterInit = async () => {
    setMessage("");
    if (!email || !password) {
      setMessage("Email and password required");
      return;
    }
    setLoading(true);
    try {
      const data = await callFn("register", { action: "init", email, password });
      setQr(data.qr);
      setManualKey(data.manualKey);
      setRegStep(2);
      setMessage(data.message || "Scan QR and enter code below");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Verify the TOTP and create user
  const handleRegisterVerify = async () => {
    setMessage("");
    if (!totp) {
      setMessage("Enter TOTP code");
      return;
    }
    setLoading(true);
    try {
      const data = await callFn("register", { action: "verify", email, token: totp });
      setMessage(data.message || "Registered successfully");
      // reset form and switch to login
      setMode("login");
      setRegStep(1);
      setQr("");
      setManualKey("");
      setTotp("");
      setPassword("");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Login
  const handleLogin = async () => {
    setMessage("");
    if (!email || !password) {
      setMessage("Email and password required");
      return;
    }
    setLoading(true);
    try {
      const data = await callFn("login", { email, password });
      setMessage(data.message || "Logged in");
      // redirect or set auth state as you wish
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={{ marginBottom: 12 }}>{mode === "login" ? "Login" : "Register"}</h2>

        {/* Email + Password for both */}
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={styles.input}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={styles.input}
        />

        {mode === "register" && regStep === 1 && (
          <button style={styles.button} onClick={handleRegisterInit} disabled={loading}>
            {loading ? "Please wait..." : "Generate QR"}
          </button>
        )}

        {mode === "register" && regStep === 2 && (
          <>
            <p style={{ fontSize: 14, color: "#333" }}>Scan QR with Proton Authenticator (or use manual key)</p>
            {qr && <img src={qr} alt="TOTP QR" style={{ width: 180, margin: "10px 0" }} />}
            {manualKey && (
              <p style={{ fontSize: 12, color: "#666", wordBreak: "break-all" }}>
                Manual key: <code>{manualKey}</code>
              </p>
            )}

            <input
              type="text"
              placeholder="Enter 6-digit authenticator code"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
              style={styles.input}
            />

            <button style={styles.button} onClick={handleRegisterVerify} disabled={loading}>
              {loading ? "Verifying..." : "Verify & Complete Registration"}
            </button>
          </>
        )}

        {mode === "login" && (
          <>
            <button style={styles.button} onClick={handleLogin} disabled={loading}>
              {loading ? "Please wait..." : "Login"}
            </button>
          </>
        )}

        <p style={{ marginTop: 12 }}>
          {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
          <button
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setMessage("");
              setRegStep(1);
              setQr("");
              setManualKey("");
              setTotp("");
            }}
            style={styles.linkButton}
          >
            {mode === "login" ? "Register here" : "Login here"}
          </button>
        </p>

        {message && <p style={styles.message}>{message}</p>}
      </div>
    </div>
  );
}

const styles = {
  container: { display: "flex", height: "100vh", justifyContent: "center", alignItems: "center" },
  card: {
    width: 380,
    padding: 24,
    borderRadius: 10,
    boxShadow: "0 6px 18px rgba(0,0,0,0.08)",
  },
  input: { width: "100%", padding: 10, marginBottom: 10, borderRadius: 6, border: "1px solid #ddd" },
  button: {
    width: "100%",
    padding: 10,
    borderRadius: 6,
    background: "#0070f3",
    color: "white",
    border: "none",
    cursor: "pointer",
    marginBottom: 8,
  },
  linkButton: { background: "none", border: "none", color: "#0070f3", cursor: "pointer", textDecoration: "underline" },
  message: { marginTop: 10, color: "green" },
};

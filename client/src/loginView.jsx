import { useState } from "react";
import { Boxes, Eye, EyeOff, LockKeyhole } from "lucide-react";

function LoginView({ onLogin, request }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await request("/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
      localStorage.setItem("spk-token", result.token);
      onLogin(result.user);
    } catch (exception) {
      setError(exception.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      {busy && <div className="loading-overlay" role="status" aria-live="polite" aria-busy="true">
        <div className="loading-card"><span className="loading-spinner" aria-hidden="true" /><strong>Memeriksa kredensial pengguna...</strong></div>
      </div>}
      <section className="login-card">
        <div className="login-brand"><div className="brand-mark"><Boxes size={20} strokeWidth={2.6} /></div><span>Rantai · SPK</span></div>
        <h1>Login</h1><p>Masukkan username atau email dan kata sandi akun Anda.</p>
        <form onSubmit={submit}>
          {error && <div className="alert error">{error}</div>}
          <label>Username atau email<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Masukkan username atau email" required /></label>
          <label>Kata sandi<div className="password-field"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" required /><button className="password-toggle" type="button" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div></label>
          <button className="button primary login-submit" disabled={busy}><LockKeyhole size={16} /> Masuk</button>
        </form>
      </section>
    </main>
  );
}

export const loginView = LoginView;

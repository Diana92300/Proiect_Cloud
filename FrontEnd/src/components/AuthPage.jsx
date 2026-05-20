import ReceiptLogo from "./ReceiptLogo";

export default function AuthPage({
  authMode,
  authForm,
  message,
  error,
  onModeChange,
  onFormChange,
  onLogin,
  onRegister,
  onConfirm
}) {
  return (
    <main className="page shell-center">
      <section className="card auth-card">
        <div className="brand-block">
          <div className="brand-row auth-brand">
            <ReceiptLogo />
            <div>
              <h1>Smart Receipt Manager</h1>
            </div>
          </div>
        </div>

        <div className="tabs" aria-label="Authentication mode">
          <button className={authMode === "login" ? "active" : ""} onClick={() => onModeChange("login")}>
            Login
          </button>
          <button className={authMode === "register" ? "active" : ""} onClick={() => onModeChange("register")}>
            Register
          </button>
          <button className={authMode === "confirm" ? "active" : ""} onClick={() => onModeChange("confirm")}>
            Confirm
          </button>
        </div>

        {authMode === "login" && (
          <form onSubmit={onLogin} className="form">
            <label>
              Email
              <input name="email" type="email" value={authForm.email} onChange={onFormChange} required />
            </label>
            <label>
              Password
              <input name="password" type="password" value={authForm.password} onChange={onFormChange} required />
            </label>
            <button type="submit" className="primary">Login</button>
          </form>
        )}

        {authMode === "register" && (
          <form onSubmit={onRegister} className="form">
            <label>
              Email
              <input name="email" type="email" value={authForm.email} onChange={onFormChange} required />
            </label>
            <label>
              Password
              <input name="password" type="password" value={authForm.password} onChange={onFormChange} required />
            </label>
            <button type="submit" className="primary">Create account</button>
          </form>
        )}

        {authMode === "confirm" && (
          <form onSubmit={onConfirm} className="form">
            <label>
              Email
              <input name="email" type="email" value={authForm.email} onChange={onFormChange} required />
            </label>
            <label>
              Confirmation code
              <input name="code" value={authForm.code} onChange={onFormChange} required />
            </label>
            <button type="submit" className="primary">Confirm account</button>
          </form>
        )}

        {message && <p className="notice success">{message}</p>}
        {error && <p className="notice error">{error}</p>}
      </section>
    </main>
  );
}

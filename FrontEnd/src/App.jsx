import { useEffect, useMemo, useState } from "react";
import {
  signUp,
  confirmSignUp,
  signIn,
  signOut,
  getCurrentUser,
  fetchAuthSession
} from "aws-amplify/auth";
import { API_URL } from "./awsConfig";
import AuthPage from "./components/AuthPage";
import Dashboard from "./components/Dashboard";
import LoadingPage from "./components/LoadingPage";
import { fileToBase64 } from "./utils/file";

const initialAuthForm = {
  email: "",
  password: "",
  code: ""
};

export default function App() {
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState(initialAuthForm);
  const [user, setUser] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const stats = useMemo(() => {
    const totalReceipts = receipts.length;
    const totalSpent = receipts.reduce((sum, receipt) => sum + Number(receipt.total || 0), 0);

    return {
      totalReceipts,
      totalSpent,
      averageReceipt: totalReceipts ? totalSpent / totalReceipts : 0
    };
  }, [receipts]);

  async function getToken() {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString();
  }

  async function apiRequest(path, options = {}) {
    const token = await getToken();
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Request failed.");
    }

    return data;
  }

  async function loadReceipts() {
    const data = await apiRequest("/receipts");
    const items = data.receipts || [];
    setReceipts(items);
    setSelectedReceipt(items[0] || null);
  }

  async function checkCurrentUser() {
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      await loadReceipts();
    } catch {
      setUser(null);
      setReceipts([]);
      setSelectedReceipt(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    checkCurrentUser();
  }, []);

  function updateAuthForm(event) {
    setAuthForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  }

  async function handleRegister(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      await signUp({
        username: authForm.email,
        password: authForm.password,
        options: {
          userAttributes: {
            email: authForm.email
          }
        }
      });
      setAuthMode("confirm");
      setMessage("Account created. Check your email for the confirmation code.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConfirm(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      await confirmSignUp({
        username: authForm.email,
        confirmationCode: authForm.code
      });
      setAuthMode("login");
      setMessage("Account confirmed. You can sign in now.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      const result = await signIn({
        username: authForm.email,
        password: authForm.password
      });

      if (result.nextStep?.signInStep === "CONFIRM_SIGN_UP") {
        setAuthMode("confirm");
        setMessage("Confirm your account before signing in.");
        return;
      }

      const currentUser = await getCurrentUser();
      setUser(currentUser);
      await loadReceipts();
      setAuthForm(initialAuthForm);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogout() {
    await signOut();
    setUser(null);
    setReceipts([]);
    setSelectedReceipt(null);
    setMessage("");
    setError("");
  }

  async function handleUpload(event) {
    event.preventDefault();

    if (!selectedFile) {
      setError("Choose an image first.");
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const fileContent = await fileToBase64(selectedFile);
      const receipt = await apiRequest("/receipts", {
        method: "POST",
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileType: selectedFile.type || "application/octet-stream",
          fileContent
        })
      });

      setSelectedFile(null);
      setReceipts((current) => [receipt, ...current]);
      setSelectedReceipt(receipt);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(receiptId) {
    setError("");
    setMessage("");

    try {
      await apiRequest(`/receipts/${receiptId}`, {
        method: "DELETE"
      });
      setReceipts((current) => current.filter((receipt) => receipt.receiptId !== receiptId));
      setSelectedReceipt((current) => (current?.receiptId === receiptId ? null : current));
    } catch (err) {
      if (!String(err.message || "").toLowerCase().includes("receipt not found")) {
        setError(err.message);
      }
    }
  }

  if (loading) {
    return <LoadingPage />;
  }

  if (!user) {
    return (
      <AuthPage
        authMode={authMode}
        authForm={authForm}
        message={message}
        error={error}
        onModeChange={setAuthMode}
        onFormChange={updateAuthForm}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onConfirm={handleConfirm}
      />
    );
  }

  return (
    <Dashboard
      user={user}
      stats={stats}
      receipts={receipts}
      selectedReceipt={selectedReceipt}
      selectedFile={selectedFile}
      uploading={uploading}
      message={message}
      error={error}
      onLogout={handleLogout}
      onUpload={handleUpload}
      onFileChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
      onRefresh={loadReceipts}
      onSelectReceipt={setSelectedReceipt}
      onDeleteReceipt={handleDelete}
    />
  );
}

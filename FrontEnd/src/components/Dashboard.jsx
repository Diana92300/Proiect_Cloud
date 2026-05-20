import ReceiptLogo from "./ReceiptLogo";
import { formatMoney } from "../utils/format";

export default function Dashboard({
  user,
  stats,
  receipts,
  selectedReceipt,
  selectedFile,
  uploading,
  message,
  error,
  onLogout,
  onUpload,
  onFileChange,
  onRefresh,
  onSelectReceipt,
  onDeleteReceipt
}) {
  return (
    <main className="page">
      <header className="topbar">
        <div className="brand-row dashboard-brand">
          <ReceiptLogo />
          <h1>Smart Receipt Manager</h1>
        </div>
        <div className="user-actions">
          <span>{user.signInDetails?.loginId || user.username}</span>
          <button onClick={onLogout} className="secondary">Logout</button>
        </div>
      </header>

      {(message || error) && (
        <div className="status-row">
          {message && <p className="notice success">{message}</p>}
          {error && <p className="notice error">{error}</p>}
        </div>
      )}

      <section className="stats-grid">
        <article className="card stat-card">
          <span>Total receipts</span>
          <strong>{stats.totalReceipts}</strong>
        </article>
        <article className="card stat-card">
          <span>Total spent</span>
          <strong>{formatMoney(stats.totalSpent)}</strong>
        </article>
        <article className="card stat-card">
          <span>Average receipt</span>
          <strong>{formatMoney(stats.averageReceipt)}</strong>
        </article>
      </section>

      <section className="workspace">
        <div className="left-column">
          <section className="card">
            <h2>Upload receipt</h2>
            <form onSubmit={onUpload} className="upload-form">
              <label className="file-picker">
                <input type="file" accept="image/*" onChange={onFileChange} />
                <span className="file-button">Choose file</span>
                <span className="file-name">{selectedFile?.name || "No file selected"}</span>
              </label>
              <button type="submit" className="primary" disabled={uploading}>
                {uploading ? "Processing..." : "Upload"}
              </button>
            </form>
          </section>

          <section className="card table-card">
            <div className="section-heading">
              <h2>Receipts</h2>
              <button onClick={onRefresh} className="secondary">Refresh</button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Store</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>File</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((receipt) => (
                    <tr key={receipt.receiptId}>
                      <td>{receipt.store || "Unknown"}</td>
                      <td>{receipt.date || "N/A"}</td>
                      <td>{formatMoney(receipt.total)}</td>
                      <td>{receipt.fileName}</td>
                      <td className="actions">
                        <button onClick={() => onSelectReceipt(receipt)} className="secondary">View</button>
                        <button onClick={() => onDeleteReceipt(receipt.receiptId)} className="danger">Delete</button>
                      </td>
                    </tr>
                  ))}
                  {!receipts.length && (
                    <tr>
                      <td colSpan="5" className="empty">No receipts uploaded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section className="card text-card">
          <div className="section-heading">
            <h2>Extracted text</h2>
            {selectedReceipt && <span>{selectedReceipt.store || selectedReceipt.fileName}</span>}
          </div>
          <pre>{selectedReceipt?.extractedText || "Select or upload a receipt to see OCR text here."}</pre>
        </section>
      </section>
    </main>
  );
}

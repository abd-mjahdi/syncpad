import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { updateUsername } from "../services/authService";
import Brand from "../components/Brand";
import "../dashboard.css";

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function Profile() {
  const navigate = useNavigate();
  const stored = getUser();
  const [name, setName] = useState(stored?.username || "");
  const [username, setUsername] = useState(stored?.username || "");
  const [email] = useState(stored?.email || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);

    try {
      const result = await updateUsername(username.trim());
      localStorage.setItem("user", JSON.stringify(result.user));
      setName(result.user.username);
      setUsername(result.user.username);
      setSaved(true);
    } catch (err) {
      if (err.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
        return;
      }
      setError(err.message || "Could not save your username.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dash">
      <nav className="dash-navbar">
        <div className="dash-navbar-inner">
          <Brand to="/dashboard" size="md" />
          <div className="dash-user">
            <span className="dash-username">{name || "Account"}</span>
            <div className="dash-actions">
              <Link to="/dashboard" className="dash-textlink">Documents</Link>
              <button type="button" className="dash-pill" onClick={logout}>
                Log out
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="dash-main">
        <h1 className="profile-title">Profile</h1>
        <p className="profile-lead">
          This is the name other people see while you are in a document.
        </p>

        <form className="profile-form" onSubmit={handleSubmit}>
          <div className="profile-field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setSaved(false);
              }}
              maxLength={40}
              required
            />
          </div>

          <div className="profile-field">
            <p className="profile-label">Email</p>
            <p>{email || "No email on this account"}</p>
          </div>

          {error && <p className="dash-error">{error}</p>}
          {saved && <p className="profile-saved">Username saved.</p>}

          <button
            type="submit"
            className="dash-primary"
            disabled={saving || !username.trim()}
          >
            {saving ? "Saving" : "Save username"}
          </button>
        </form>
      </main>
    </div>
  );
}

export default Profile;

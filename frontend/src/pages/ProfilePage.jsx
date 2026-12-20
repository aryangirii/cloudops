import { useAuth } from "../hooks/useAuth";

export default function ProfilePage() {
  const { user } = useAuth();

  return (
    <section className="profile-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Account</p>
          <h1>My Profile</h1>
          <p className="page-description">Your CloudOps account details.</p>
        </div>
      </div>
      <div className="content-panel profile-card">
        <div className="profile-avatar" aria-hidden="true">
          {(user?.name || "U").trim().charAt(0).toUpperCase()}
        </div>
        <dl className="profile-details">
          <div>
            <dt>Name</dt>
            <dd>{user?.name || "—"}</dd>
          </div>
          <div>
            <dt>Email address</dt>
            <dd>{user?.email || "—"}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

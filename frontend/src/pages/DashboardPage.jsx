import { useState } from 'react';
import { LogOut, UserCog, MessageCircle, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { ProfileModal } from '../components/ProfileModal';
import { UserDirectory } from '../components/UserDirectory';

export function DashboardPage() {
  const { user, logout } = useAuth();
  const [showProfile, setShowProfile] = useState(false);

  return (
    <div className="app-container">
      <header className="top-bar">
        <div className="top-bar-brand">
          <MessageCircle size={22} className="accent-icon" />
          <span>KsolvesChat</span>
        </div>
        <div className="top-bar-actions">
          <button className="profile-pill" onClick={() => setShowProfile(true)}>
            <Avatar name={user.name} avatarUrl={user.avatar_url} isOnline={true} size={32} />
            <span>{user.name}</span>
            <UserCog size={15} />
          </button>
          <button className="btn-ghost" onClick={logout} title="Logout">
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="phase1-main">
        <section className="card-panel">
          <div className="panel-header">
            <Users size={20} className="accent-icon" />
            <div>
              <h2>Registered Users Directory</h2>
              <p className="muted-text">Search and inspect registered users on KsolvesChat.</p>
            </div>
          </div>
          <UserDirectory />
        </section>
      </main>

      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}
    </div>
  );
}


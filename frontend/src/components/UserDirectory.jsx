import { useEffect, useState } from 'react';
import { Search, MessageSquarePlus, Users } from 'lucide-react';
import { apiRequest } from '../api/apiClient';
import { Avatar } from './Avatar';

export function UserDirectory({ onSelectUser }) {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
        const data = await apiRequest(`/api/users${query}`);
        setUsers(data.users || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [search]);

  return (
    <div className="user-directory">
      <div className="search-box">
        <Search size={16} className="search-icon" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search registered users by name or email..."
        />
      </div>

      {error && <p className="error-banner">{error}</p>}

      {loading ? (
        <p className="muted-text center-pad">Loading users...</p>
      ) : users.length === 0 ? (
        <div className="empty-state-sm">
          <Users size={28} />
          <p>No matching registered users found.</p>
        </div>
      ) : (
        <div className="user-list">
          {users.map((u) => (
            <div key={u.id} className="user-row">
              <Avatar name={u.name} avatarUrl={u.avatar_url} isOnline={u.is_online} size={42} />
              <div className="user-row-info">
                <div className="user-row-top">
                  <span className="user-name">{u.name}</span>
                  <span className={`badge ${u.is_online ? 'badge-online' : 'badge-offline'}`}>
                    {u.is_online ? 'Online' : 'Offline'}
                  </span>
                </div>
                <span className="user-email">{u.email}</span>
                {u.bio && <span className="user-bio">{u.bio}</span>}
              </div>
              {onSelectUser && (
                <button
                  className="btn-icon-accent"
                  onClick={() => onSelectUser(u)}
                  title="Start chat"
                >
                  <MessageSquarePlus size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


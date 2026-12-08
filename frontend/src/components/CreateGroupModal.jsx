import { useEffect, useState } from 'react';
import { X, Users, Check, Search } from 'lucide-react';
import { apiRequest } from '../api/apiClient';
import { Avatar } from './Avatar';

export function CreateGroupModal({ onClose, onGroupCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      try {
        const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
        const data = await apiRequest(`/api/users${query}`);
        setUsers(data.users || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingUsers(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  function toggleMember(userId) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Group name is required.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Please select at least one member.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          memberIds: selectedIds,
        }),
      });
      onGroupCreated(data.group);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Users size={18} className="accent-icon" />
            <h3>Create New Group</h3>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label>
            Group Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Ksolves Full-Stack Team"
              maxLength={120}
              required
            />
          </label>

          <label>
            Description (Optional)
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this group about?"
              maxLength={255}
            />
          </label>

          <div>
            <span className="field-label">
              Select Members ({selectedIds.length} selected)
            </span>
            <div className="search-box compact-search">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter users..."
              />
            </div>

            <div className="member-picker-list">
              {loadingUsers ? (
                <p className="muted-text center-pad">Loading users...</p>
              ) : users.length === 0 ? (
                <p className="muted-text center-pad">No users found.</p>
              ) : (
                users.map((u) => {
                  const selected = selectedIds.includes(u.id);
                  return (
                    <button
                      type="button"
                      key={u.id}
                      className={`member-pick-row ${selected ? 'selected' : ''}`}
                      onClick={() => toggleMember(u.id)}
                    >
                      <Avatar name={u.name} avatarUrl={u.avatar_url} isOnline={u.is_online} size={34} />
                      <div className="member-pick-info">
                        <span>{u.name}</span>
                        <span className="muted-text">{u.email}</span>
                      </div>
                      <span className={`check-circle ${selected ? 'checked' : ''}`}>
                        {selected && <Check size={13} />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {error && <p className="error-banner">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

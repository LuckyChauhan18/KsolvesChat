import { useCallback, useEffect, useState } from 'react';
import {
  X,
  Shield,
  UserPlus,
  UserMinus,
  LogOut,
  Save,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { apiRequest } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './Avatar';

export function GroupInfoModal({ groupId, onClose, onGroupUpdated, onLeftGroup }) {
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Admin edit group info
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Admin add member search
  const [showAddMember, setShowAddMember] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [candidateUsers, setCandidateUsers] = useState([]);

  const fetchDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/groups/${groupId}`);
      setGroup(data.group);
      setMembers(data.members || []);
      setEditName(data.group.name || '');
      setEditDesc(data.group.description || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  useEffect(() => {
    if (!showAddMember) return;
    const timer = setTimeout(async () => {
      try {
        const query = userSearch.trim()
          ? `?search=${encodeURIComponent(userSearch.trim())}`
          : '';
        const data = await apiRequest(`/api/users${query}`);
        const existingIds = new Set(members.map((m) => m.id));
        setCandidateUsers((data.users || []).filter((u) => !existingIds.has(u.id)));
      } catch (err) {
        setError(err.message);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [showAddMember, userSearch, members]);

  const isAdmin = group?.my_role === 'admin';

  async function handleSaveInfo(e) {
    e.preventDefault();
    setSavingInfo(true);
    setError('');
    try {
      await apiRequest(`/api/groups/${groupId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName, description: editDesc }),
      });
      await fetchDetails();
      onGroupUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleAddMember(targetUserId) {
    setError('');
    try {
      await apiRequest(`/api/groups/${groupId}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId: targetUserId }),
      });
      await fetchDetails();
      onGroupUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRemoveMember(targetUserId) {
    setError('');
    try {
      await apiRequest(`/api/groups/${groupId}/members/${targetUserId}`, {
        method: 'DELETE',
      });
      await fetchDetails();
      onGroupUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleRole(member) {
    setError('');
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    try {
      await apiRequest(`/api/groups/${groupId}/members/${member.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      await fetchDetails();
      onGroupUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLeaveGroup() {
    setError('');
    try {
      await apiRequest(`/api/groups/${groupId}/leave`, { method: 'POST' });
      onLeftGroup?.(groupId);
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Group Information</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <p className="muted-text center-pad">Loading group details...</p>
        ) : group ? (
          <div className="group-info-body">
            {isAdmin ? (
              <form onSubmit={handleSaveInfo} className="modal-form group-edit-box">
                <label>
                  Group Name
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Description
                  <input
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Add a group description..."
                  />
                </label>
                <div className="modal-actions">
                  <button type="submit" className="btn-primary" disabled={savingInfo}>
                    <Save size={15} />
                    {savingInfo ? 'Saving...' : 'Update Group Info'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="group-readonly-box">
                <h4>{group.name}</h4>
                <p className="muted-text">{group.description || 'No description provided.'}</p>
              </div>
            )}

            <div className="members-section-header">
              <h4>Members ({members.length})</h4>
              {isAdmin && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddMember((v) => !v)}
                >
                  <UserPlus size={15} />
                  <span>{showAddMember ? 'Done Adding' : 'Add Member'}</span>
                </button>
              )}
            </div>

            {isAdmin && showAddMember && (
              <div className="add-member-panel">
                <div className="search-box compact-search">
                  <Search size={14} className="search-icon" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search registered users to add..."
                  />
                </div>
                <div className="member-picker-list short-list">
                  {candidateUsers.length === 0 ? (
                    <p className="muted-text center-pad">No available users to add.</p>
                  ) : (
                    candidateUsers.map((u) => (
                      <div key={u.id} className="member-row">
                        <Avatar name={u.name} avatarUrl={u.avatar_url} isOnline={u.is_online} size={32} />
                        <div className="member-pick-info">
                          <span>{u.name}</span>
                          <span className="muted-text">{u.email}</span>
                        </div>
                        <button
                          type="button"
                          className="btn-icon-accent"
                          onClick={() => handleAddMember(u.id)}
                          title="Add to group"
                        >
                          <UserPlus size={15} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="group-members-list">
              {members.map((m) => (
                <div key={m.id} className="member-row">
                  <Avatar name={m.name} avatarUrl={m.avatar_url} isOnline={m.is_online} size={36} />
                  <div className="member-pick-info">
                    <div className="user-row-top">
                      <span className="user-name">
                        {m.name} {m.id === user.id ? '(You)' : ''}
                      </span>
                      {m.role === 'admin' && (
                        <span className="badge badge-admin">
                          <Shield size={10} /> Admin
                        </span>
                      )}
                    </div>
                    <span className="muted-text">{m.email}</span>
                  </div>

                  {isAdmin && m.id !== user.id && (
                    <div className="member-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleToggleRole(m)}
                        title={m.role === 'admin' ? 'Demote to member' : 'Make admin'}
                      >
                        <ShieldCheck size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger-icon"
                        onClick={() => handleRemoveMember(m.id)}
                        title="Remove member"
                      >
                        <UserMinus size={16} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {error && <p className="error-banner">{error}</p>}

            <div className="modal-footer-split">
              <button type="button" className="btn-danger" onClick={handleLeaveGroup}>
                <LogOut size={15} />
                <span>Leave Group</span>
              </button>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <p className="error-banner">{error || 'Unable to load group.'}</p>
        )}
      </div>
    </div>
  );
}

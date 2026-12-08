import { useCallback, useEffect, useState } from 'react';
import { LogOut, UserCog, MessageCircle, Wifi, WifiOff } from 'lucide-react';
import { apiRequest } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Avatar } from '../components/Avatar';
import { ProfileModal } from '../components/ProfileModal';
import { CreateGroupModal } from '../components/CreateGroupModal';
import { GroupInfoModal } from '../components/GroupInfoModal';
import { Sidebar } from '../components/Sidebar';
import { ChatWindow } from '../components/ChatWindow';

export function DashboardPage() {
  const { user, logout } = useAuth();
  const { socket, isConnected } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupInfoId, setGroupInfoId] = useState(null);

  const fetchConversations = useCallback(async () => {
    try {
      const data = await apiRequest('/api/conversations');
      setConversations(data.conversations || []);
    } catch (err) {
      console.error('Failed to load conversations:', err);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (!socket) return;

    function handleNewMessage(msg) {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === msg.conversation_id);
        if (!exists) {
          fetchConversations();
          return prev;
        }
        const updated = prev.map((c) =>
          c.id === msg.conversation_id
            ? {
                ...c,
                last_message_id: msg.id,
                last_message_content: msg.content,
                last_message_type: msg.message_type,
                last_message_at: msg.created_at,
                last_message_sender_id: msg.sender_id,
                last_message_sender_name: msg.sender_name,
                updated_at: msg.created_at,
              }
            : c
        );
        return updated.sort(
          (a, b) =>
            new Date(b.last_message_at || b.updated_at) -
            new Date(a.last_message_at || a.updated_at)
        );
      });
    }

    function handleConversationCreated(conv) {
      if (!conv) return;
      setConversations((prev) => {
        if (prev.some((c) => c.id === conv.id)) return prev;
        return [conv, ...prev];
      });
    }

    function handleGroupUpdated() {
      fetchConversations();
    }

    function handleGroupRemoved({ groupId }) {
      setConversations((prev) => prev.filter((c) => c.id !== groupId));
      setActiveConversationId((prev) => (prev === groupId ? null : prev));
      setGroupInfoId((prev) => (prev === groupId ? null : prev));
    }

    function handleUserStatus({ userId, is_online, last_seen }) {
      setConversations((prev) =>
        prev.map((c) =>
          c.type === 'direct' && c.other_user_id === userId
            ? { ...c, other_user_is_online: is_online, other_user_last_seen: last_seen }
            : c
        )
      );
    }

    socket.on('new_message', handleNewMessage);
    socket.on('conversation_created', handleConversationCreated);
    socket.on('group_created', handleConversationCreated);
    socket.on('group_updated', handleGroupUpdated);
    socket.on('group_removed', handleGroupRemoved);
    socket.on('user_status_changed', handleUserStatus);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('conversation_created', handleConversationCreated);
      socket.off('group_created', handleConversationCreated);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('group_removed', handleGroupRemoved);
      socket.off('user_status_changed', handleUserStatus);
    };
  }, [socket, fetchConversations]);

  async function handleStartDirectChat(targetUserId) {
    const data = await apiRequest('/api/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
    const conv = data.conversation;
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === conv.id);
      return exists ? prev : [conv, ...prev];
    });
    setActiveConversationId(conv.id);
  }

  function handleGroupCreated(group) {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === group.id);
      return exists ? prev : [group, ...prev];
    });
    setActiveConversationId(group.id);
  }

  function handleLeftGroup(groupId) {
    setConversations((prev) => prev.filter((c) => c.id !== groupId));
    setActiveConversationId((prev) => (prev === groupId ? null : prev));
  }

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || null;

  return (
    <div className="app-container">
      <header className="top-bar">
        <div className="top-bar-brand">
          <MessageCircle size={22} className="accent-icon" />
          <span>KsolvesChat</span>
          <span className={`conn-pill ${isConnected ? 'conn-up' : 'conn-down'}`}>
            {isConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
            {isConnected ? 'Live' : 'Reconnecting'}
          </span>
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

      <main className="chat-workspace">
        <Sidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={setActiveConversationId}
          onStartDirectChat={handleStartDirectChat}
          onOpenCreateGroup={() => setShowCreateGroup(true)}
        />
        <ChatWindow
          conversation={activeConversation}
          onOpenGroupInfo={(id) => setGroupInfoId(id)}
        />
      </main>

      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}

      {showCreateGroup && (
        <CreateGroupModal
          onClose={() => setShowCreateGroup(false)}
          onGroupCreated={handleGroupCreated}
        />
      )}

      {groupInfoId && (
        <GroupInfoModal
          groupId={groupInfoId}
          onClose={() => setGroupInfoId(null)}
          onGroupUpdated={fetchConversations}
          onLeftGroup={handleLeftGroup}
        />
      )}
    </div>
  );
}

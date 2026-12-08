import { useState } from 'react';
import { Search, UserPlus, MessageSquare, Users, PlusCircle } from 'lucide-react';
import { Avatar } from './Avatar';
import { UserDirectory } from './UserDirectory';
import { formatConversationTime } from '../utils/formatTime';
import { useAuth } from '../context/AuthContext';

export function Sidebar({
  conversations,
  activeConversationId,
  onSelectConversation,
  onStartDirectChat,
  onOpenCreateGroup,
}) {
  const { user } = useAuth();
  const [tab, setTab] = useState('chats');
  const [filterText, setFilterText] = useState('');

  const filteredConversations = conversations.filter((conv) => {
    const label = conv.type === 'direct' ? conv.other_user_name : conv.name;
    return (label || '').toLowerCase().includes(filterText.trim().toLowerCase());
  });

  async function handlePickUser(targetUser) {
    await onStartDirectChat(targetUser.id);
    setTab('chats');
  }

  return (
    <aside className="chat-sidebar">
      <div className="sidebar-tabs">
        <button
          className={tab === 'chats' ? 'active' : ''}
          onClick={() => setTab('chats')}
        >
          <MessageSquare size={15} />
          <span>Chats ({conversations.length})</span>
        </button>
        <button
          className={tab === 'users' ? 'active' : ''}
          onClick={() => setTab('users')}
        >
          <UserPlus size={15} />
          <span>Find Users</span>
        </button>
      </div>

      <div className="sidebar-group-cta">
        <button className="btn-secondary full-width" onClick={onOpenCreateGroup}>
          <PlusCircle size={15} />
          <span>New Group Chat</span>
        </button>
      </div>

      {tab === 'users' ? (
        <div className="sidebar-directory-wrap">
          <UserDirectory onSelectUser={handlePickUser} />
        </div>
      ) : (
        <>
          <div className="sidebar-search">
            <div className="search-box">
              <Search size={15} className="search-icon" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search chats or groups..."
              />
            </div>
          </div>

          <div className="conversation-list">
            {filteredConversations.length === 0 ? (
              <div className="empty-state-sm">
                <Users size={26} />
                <p>No conversations yet.</p>
                <button className="btn-secondary" onClick={() => setTab('users')}>
                  Start a Direct Chat
                </button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isDirect = conv.type === 'direct';
                const displayName = isDirect ? conv.other_user_name : conv.name;
                const avatarUrl = isDirect ? conv.other_user_avatar_url : '';
                const isOnline = isDirect ? conv.other_user_is_online : undefined;
                const isActive = conv.id === activeConversationId;

                let previewText = 'No messages yet';
                if (conv.last_message_content) {
                  if (conv.last_message_type === 'system') {
                    previewText = conv.last_message_content;
                  } else {
                    const prefix =
                      conv.last_message_sender_id === user.id
                        ? 'You: '
                        : `${conv.last_message_sender_name?.split(' ')[0] || 'User'}: `;
                    previewText = `${prefix}${conv.last_message_content}`;
                  }
                }

                return (
                  <button
                    key={conv.id}
                    className={`conversation-item ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectConversation(conv.id)}
                  >
                    <Avatar
                      name={displayName}
                      avatarUrl={avatarUrl}
                      isOnline={isOnline}
                      isGroup={!isDirect}
                      size={44}
                    />
                    <div className="conv-meta">
                      <div className="conv-top-row">
                        <span className="conv-name">
                          {displayName}
                          {!isDirect && <span className="group-tag">Group</span>}
                        </span>
                        <span className="conv-time">
                          {formatConversationTime(conv.last_message_at || conv.updated_at)}
                        </span>
                      </div>
                      <div className="conv-bottom-row">
                        <span className="conv-preview">{previewText}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </aside>
  );
}

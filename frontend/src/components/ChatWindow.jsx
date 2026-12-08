import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Send, ArrowUpCircle, MessageCircle, Info } from 'lucide-react';
import { apiRequest } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Avatar } from './Avatar';
import { formatMessageTime } from '../utils/formatTime';

export function ChatWindow({ conversation, onOpenGroupInfo }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [typingUsers, setTypingUsers] = useState({});

  const listRef = useRef(null);
  const typingTimerRef = useRef(null);
  const prevScrollHeightRef = useRef(0);
  const shouldScrollBottomRef = useRef(true);

  useEffect(() => {
    if (!conversation) return;
    let cancelled = false;

    async function loadInitialMessages() {
      setLoading(true);
      setError('');
      setTypingUsers({});
      shouldScrollBottomRef.current = true;
      try {
        const data = await apiRequest(`/api/messages/${conversation.id}?limit=30`);
        if (!cancelled) {
          setMessages(data.messages || []);
          setHasMore(Boolean(data.hasMore));
          setNextCursor(data.nextCursor || null);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadInitialMessages();
    return () => {
      cancelled = true;
    };
  }, [conversation?.id]);

  useEffect(() => {
    if (!socket || !conversation) return;

    function handleNewMessage(msg) {
      if (msg.conversation_id !== conversation.id) return;
      shouldScrollBottomRef.current = true;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    }

    function handleTyping({ conversationId, userId, userName }) {
      if (conversationId !== conversation.id || userId === user.id) return;
      setTypingUsers((prev) => ({ ...prev, [userId]: userName }));
    }

    function handleStopTyping({ conversationId, userId }) {
      if (conversationId !== conversation.id) return;
      setTypingUsers((prev) => {
        const copy = { ...prev };
        delete copy[userId];
        return copy;
      });
    }

    socket.on('new_message', handleNewMessage);
    socket.on('user_typing', handleTyping);
    socket.on('user_stop_typing', handleStopTyping);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('user_typing', handleTyping);
      socket.off('user_stop_typing', handleStopTyping);
    };
  }, [socket, conversation?.id, user.id]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;

    if (shouldScrollBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    } else if (prevScrollHeightRef.current > 0) {
      el.scrollTop = el.scrollHeight - prevScrollHeightRef.current;
      prevScrollHeightRef.current = 0;
    }
  }, [messages]);

  async function loadOlderMessages() {
    if (!conversation || !hasMore || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    shouldScrollBottomRef.current = false;
    prevScrollHeightRef.current = listRef.current ? listRef.current.scrollHeight : 0;

    try {
      const data = await apiRequest(
        `/api/messages/${conversation.id}?limit=30&beforeId=${nextCursor}`
      );
      setMessages((prev) => [...(data.messages || []), ...prev]);
      setHasMore(Boolean(data.hasMore));
      setNextCursor(data.nextCursor || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  function handleInputChange(e) {
    setText(e.target.value);
    if (!socket || !conversation) return;

    socket.emit('typing', { conversationId: conversation.id });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit('stop_typing', { conversationId: conversation.id });
    }, 1200);
  }

  async function handleSend(e) {
    e.preventDefault();
    const content = text.trim();
    if (!content || sending || !conversation) return;

    setSending(true);
    setError('');
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    socket?.emit('stop_typing', { conversationId: conversation.id });

    try {
      if (socket && socket.connected) {
        await new Promise((resolve, reject) => {
          socket.emit('send_message', { conversationId: conversation.id, content }, (ack) => {
            if (ack?.ok) resolve(ack.message);
            else reject(new Error(ack?.error || 'Failed to send message.'));
          });
        });
      } else {
        const data = await apiRequest(`/api/messages/${conversation.id}`, {
          method: 'POST',
          body: JSON.stringify({ content }),
        });
        shouldScrollBottomRef.current = true;
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
      }
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (!conversation) {
    return (
      <section className="chat-empty-pane">
        <div className="empty-chat-card">
          <MessageCircle size={42} className="accent-icon" />
          <h2>Select a conversation</h2>
          <p className="muted-text">
            Pick a direct chat or group on the left, click <strong>Find Users</strong> to message
            someone, or create a <strong>New Group Chat</strong>.
          </p>
        </div>
      </section>
    );
  }

  const isDirect = conversation.type === 'direct';
  const title = isDirect ? conversation.other_user_name : conversation.name;
  const typingNames = Object.values(typingUsers);

  return (
    <section className="chat-window">
      <header className="chat-header">
        <div className="chat-header-info">
          <Avatar
            name={title}
            avatarUrl={isDirect ? conversation.other_user_avatar_url : ''}
            isOnline={isDirect ? conversation.other_user_is_online : undefined}
            isGroup={!isDirect}
            size={40}
          />
          <div>
            <h3>{title}</h3>
            <p className="muted-text">
              {typingNames.length > 0
                ? `${typingNames.join(', ')} typing...`
                : isDirect
                ? conversation.other_user_is_online
                  ? 'Online'
                  : `Offline · Last seen ${formatMessageTime(conversation.other_user_last_seen)}`
                : `${conversation.member_count} members · ${
                    conversation.my_role === 'admin' ? 'Admin' : 'Member'
                  }`}
            </p>
          </div>
        </div>

        {!isDirect && (
          <button
            className="btn-secondary"
            onClick={() => onOpenGroupInfo?.(conversation.id)}
          >
            <Info size={16} />
            <span>Group Info</span>
          </button>
        )}
      </header>

      <div className="message-list" ref={listRef}>
        {hasMore && (
          <div className="load-older-wrap">
            <button
              className="btn-secondary"
              onClick={loadOlderMessages}
              disabled={loadingOlder}
            >
              <ArrowUpCircle size={15} />
              <span>{loadingOlder ? 'Loading...' : 'Load older messages'}</span>
            </button>
          </div>
        )}

        {loading ? (
          <p className="muted-text center-pad">Loading message history...</p>
        ) : messages.length === 0 ? (
          <p className="muted-text center-pad">No messages yet. Say hello!</p>
        ) : (
          messages.map((msg) => {
            if (msg.message_type === 'system') {
              return (
                <div key={msg.id} className="system-message">
                  <span>{msg.content}</span>
                </div>
              );
            }

            const isOwn = msg.sender_id === user.id;
            return (
              <div key={msg.id} className={`message-row ${isOwn ? 'own' : 'other'}`}>
                {!isOwn && (
                  <Avatar
                    name={msg.sender_name}
                    avatarUrl={msg.sender_avatar_url}
                    size={30}
                  />
                )}
                <div className={`message-bubble ${isOwn ? 'own' : 'other'}`}>
                  <div className="message-sender">
                    <span>{isOwn ? 'You' : msg.sender_name}</span>
                    <span className="message-time">{formatMessageTime(msg.created_at)}</span>
                  </div>
                  <p className="message-text">{msg.content}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {error && <div className="error-banner chat-error">{error}</div>}

      <form className="chat-composer" onSubmit={handleSend}>
        <input
          type="text"
          value={text}
          onChange={handleInputChange}
          placeholder={`Message ${title}...`}
          maxLength={2000}
        />
        <button type="submit" className="btn-primary" disabled={!text.trim() || sending}>
          <Send size={16} />
          <span>Send</span>
        </button>
      </form>
    </section>
  );
}

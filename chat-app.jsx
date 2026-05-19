import { useState, useEffect, useRef, useCallback } from "react";

const COLORS = [
  { bg: "#E6F1FB", text: "#185FA5", dot: "#378ADD" },
  { bg: "#FAECE7", text: "#993C1D", dot: "#D85A30" },
  { bg: "#E1F5EE", text: "#0F6E56", dot: "#1D9E75" },
  { bg: "#FBEAF0", text: "#993556", dot: "#D4537E" },
  { bg: "#FAEEDA", text: "#854F0B", dot: "#BA7517" },
  { bg: "#EAF3DE", text: "#3B6D11", dot: "#639922" },
];

function getColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % COLORS.length;
  return COLORS[h];
}

function Avatar({ name, size = 36 }) {
  const c = getColor(name);
  const initials = name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: c.bg, color: c.text,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.38, fontWeight: 600, flexShrink: 0,
      border: `1.5px solid ${c.dot}22`
    }}>{initials}</div>
  );
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function formatDate(ts) {
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Hôm nay";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Hôm qua";
  return d.toLocaleDateString("vi-VN");
}

const POLL_INTERVAL = 1200;
const ROOM_KEY = "chatroom_v1_messages";
const USERS_KEY = "chatroom_v1_users";

export default function ChatApp() {
  const [screen, setScreen] = useState("login");
  const [username, setUsername] = useState("");
  const [inputName, setInputName] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [roomId, setRoomId] = useState("chung");
  const [inputRoom, setInputRoom] = useState("chung");
  const messagesEndRef = useRef(null);
  const heartbeatRef = useRef(null);
  const pollRef = useRef(null);
  const myMsgKey = ROOM_KEY + "_" + roomId;
  const myUserKey = USERS_KEY + "_" + roomId;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages]);

  const fetchMessages = useCallback(async () => {
    try {
      const res = await window.storage.get(myMsgKey, true);
      if (res && res.value) {
        const data = JSON.parse(res.value);
        setMessages(data);
      }
    } catch {}
  }, [myMsgKey]);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await window.storage.get(myUserKey, true);
      if (res && res.value) {
        const users = JSON.parse(res.value);
        const now = Date.now();
        const active = users.filter(u => now - u.lastSeen < 15000);
        setOnlineUsers(active);
        if (active.length !== users.length) {
          await window.storage.set(myUserKey, JSON.stringify(active), true);
        }
      }
    } catch {}
  }, [myUserKey]);

  const sendHeartbeat = useCallback(async (name) => {
    if (!name) return;
    try {
      const res = await window.storage.get(myUserKey, true);
      let users = [];
      try { users = res ? JSON.parse(res.value) : []; } catch {}
      const now = Date.now();
      const idx = users.findIndex(u => u.name === name);
      if (idx >= 0) users[idx].lastSeen = now;
      else users.push({ name, lastSeen: now });
      const active = users.filter(u => now - u.lastSeen < 15000);
      await window.storage.set(myUserKey, JSON.stringify(active), true);
    } catch {}
  }, [myUserKey]);

  useEffect(() => {
    if (screen !== "chat") return;
    fetchMessages();
    fetchUsers();
    pollRef.current = setInterval(() => {
      fetchMessages();
      fetchUsers();
    }, POLL_INTERVAL);
    heartbeatRef.current = setInterval(() => sendHeartbeat(username), 5000);
    return () => {
      clearInterval(pollRef.current);
      clearInterval(heartbeatRef.current);
    };
  }, [screen, fetchMessages, fetchUsers, sendHeartbeat, username]);

  const handleJoin = async () => {
    const name = inputName.trim();
    const room = inputRoom.trim() || "chung";
    if (!name) { setError("Vui lòng nhập tên của bạn"); return; }
    if (name.length > 20) { setError("Tên tối đa 20 ký tự"); return; }
    setError("");
    setUsername(name);
    setRoomId(room);
    await sendHeartbeat(name);
    setScreen("chat");
  };

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    setSending(true);
    try {
      const res = await window.storage.get(myMsgKey, true);
      let msgs = [];
      try { msgs = res ? JSON.parse(res.value) : []; } catch {}
      const newMsg = {
        id: Date.now() + Math.random().toString(36).slice(2),
        author: username,
        text: input.trim(),
        ts: Date.now(),
      };
      msgs.push(newMsg);
      if (msgs.length > 200) msgs = msgs.slice(-200);
      await window.storage.set(myMsgKey, JSON.stringify(msgs), true);
      setMessages([...msgs]);
      setInput("");
    } catch { }
    setSending(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleLeave = async () => {
    clearInterval(pollRef.current);
    clearInterval(heartbeatRef.current);
    try {
      const res = await window.storage.get(myUserKey, true);
      let users = [];
      try { users = res ? JSON.parse(res.value) : []; } catch {}
      const updated = users.filter(u => u.name !== username);
      await window.storage.set(myUserKey, JSON.stringify(updated), true);
    } catch {}
    setMessages([]);
    setOnlineUsers([]);
    setUsername("");
    setInput("");
    setScreen("login");
  };

  const groupedMessages = () => {
    const groups = [];
    let lastDate = null;
    for (const msg of messages) {
      const d = formatDate(msg.ts);
      if (d !== lastDate) { groups.push({ type: "date", label: d }); lastDate = d; }
      groups.push({ type: "msg", ...msg });
    }
    return groups;
  };

  if (screen === "login") {
    return (
      <div style={{
        minHeight: 520, display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        fontFamily: "var(--font-sans)", padding: "2rem 1rem"
      }}>
        <div style={{
          width: "100%", maxWidth: 380,
          background: "var(--color-background-primary)",
          border: "0.5px solid var(--color-border-tertiary)",
          borderRadius: "var(--border-radius-lg)",
          padding: "2rem 2rem 1.75rem",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <div style={{
              width: 38, height: 38, borderRadius: "50%",
              background: "#E6F1FB", display: "flex", alignItems: "center", justifyContent: "center"
            }}>
              <i className="ti ti-message-circle" style={{ fontSize: 20, color: "#185FA5" }} aria-hidden="true"></i>
            </div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 500, color: "var(--color-text-primary)" }}>Chat trực tiếp</h2>
          </div>
          <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: "0 0 1.5rem" }}>
            Nhắn tin thời gian thực với mọi người trong cùng phòng chat.
          </p>

          <label style={{ fontSize: 13, color: "var(--color-text-secondary)", display: "block", marginBottom: 6 }}>Tên của bạn</label>
          <input
            value={inputName}
            onChange={e => setInputName(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleJoin()}
            placeholder="Nhập tên hiển thị..."
            maxLength={20}
            autoFocus
            style={{ width: "100%", marginBottom: 12, boxSizing: "border-box" }}
          />

          <label style={{ fontSize: 13, color: "var(--color-text-secondary)", display: "block", marginBottom: 6 }}>Phòng chat</label>
          <input
            value={inputRoom}
            onChange={e => setInputRoom(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleJoin()}
            placeholder="Tên phòng (mặc định: chung)"
            maxLength={30}
            style={{ width: "100%", marginBottom: 4, boxSizing: "border-box" }}
          />
          <p style={{ fontSize: 12, color: "var(--color-text-tertiary)", margin: "0 0 1.25rem" }}>
            Nhập cùng tên phòng với bạn bè để chat chung.
          </p>

          {error && <p style={{ fontSize: 13, color: "var(--color-text-danger)", marginBottom: 12 }}>{error}</p>}

          <button onClick={handleJoin} style={{ width: "100%", padding: "10px 0", fontSize: 14, fontWeight: 500 }}>
            Vào phòng chat →
          </button>
        </div>
      </div>
    );
  }

  const grouped = groupedMessages();
  const myColor = getColor(username);

  return (
    <div style={{
      display: "flex", flexDirection: "column", height: 560,
      fontFamily: "var(--font-sans)",
      border: "0.5px solid var(--color-border-tertiary)",
      borderRadius: "var(--border-radius-lg)",
      overflow: "hidden",
      background: "var(--color-background-primary)",
    }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "10px 16px", borderBottom: "0.5px solid var(--color-border-tertiary)",
        background: "var(--color-background-secondary)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 10, height: 10, borderRadius: "50%",
            background: "#1D9E75", flexShrink: 0
          }} />
          <span style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-primary)" }}>
            #{roomId}
          </span>
          <span style={{
            fontSize: 12, color: "var(--color-text-secondary)",
            background: "var(--color-background-tertiary)",
            padding: "2px 8px", borderRadius: 999,
            border: "0.5px solid var(--color-border-tertiary)"
          }}>
            {onlineUsers.length} online
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {onlineUsers.slice(0, 4).map(u => (
              <div key={u.name} title={u.name} style={{ position: "relative" }}>
                <Avatar name={u.name} size={28} />
                <div style={{
                  position: "absolute", bottom: 0, right: 0,
                  width: 8, height: 8, borderRadius: "50%",
                  background: "#1D9E75",
                  border: "1.5px solid var(--color-background-secondary)"
                }} />
              </div>
            ))}
            {onlineUsers.length > 4 && (
              <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>+{onlineUsers.length - 4}</span>
            )}
          </div>
          <button onClick={handleLeave} style={{
            padding: "4px 12px", fontSize: 12, color: "var(--color-text-secondary)"
          }}>
            Thoát
          </button>
        </div>
      </div>

      <div style={{
        flex: 1, overflowY: "auto", padding: "12px 16px",
        display: "flex", flexDirection: "column", gap: 2,
      }}>
        {grouped.length === 0 && (
          <div style={{
            flex: 1, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 8,
            color: "var(--color-text-tertiary)", fontSize: 14
          }}>
            <i className="ti ti-message-dots" style={{ fontSize: 32 }} aria-hidden="true" />
            <p style={{ margin: 0 }}>Chưa có tin nhắn nào. Hãy bắt đầu cuộc trò chuyện!</p>
          </div>
        )}
        {grouped.map((item, i) => {
          if (item.type === "date") {
            return (
              <div key={"d" + i} style={{
                display: "flex", alignItems: "center", gap: 8,
                margin: "8px 0", color: "var(--color-text-tertiary)", fontSize: 12
              }}>
                <div style={{ flex: 1, height: "0.5px", background: "var(--color-border-tertiary)" }} />
                {item.label}
                <div style={{ flex: 1, height: "0.5px", background: "var(--color-border-tertiary)" }} />
              </div>
            );
          }
          const isMe = item.author === username;
          const c = getColor(item.author);
          return (
            <div key={item.id} style={{
              display: "flex", flexDirection: isMe ? "row-reverse" : "row",
              alignItems: "flex-end", gap: 8, marginBottom: 2,
            }}>
              {!isMe && <Avatar name={item.author} size={30} />}
              <div style={{ maxWidth: "72%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
                {!isMe && (
                  <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginBottom: 3, marginLeft: 4, fontWeight: 500, color: c.text }}>
                    {item.author}
                  </span>
                )}
                <div style={{
                  background: isMe ? myColor.bg : "var(--color-background-secondary)",
                  color: isMe ? myColor.text : "var(--color-text-primary)",
                  border: `0.5px solid ${isMe ? myColor.dot + "33" : "var(--color-border-tertiary)"}`,
                  borderRadius: isMe ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                  padding: "8px 12px",
                  fontSize: 14, lineHeight: 1.5, wordBreak: "break-word",
                }}>
                  {item.text}
                </div>
                <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginTop: 3, marginLeft: 4, marginRight: 4 }}>
                  {formatTime(item.ts)}
                </span>
              </div>
              {isMe && <div style={{ width: 30 }} />}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <div style={{
        padding: "10px 12px", borderTop: "0.5px solid var(--color-border-tertiary)",
        display: "flex", gap: 8, alignItems: "flex-end",
        background: "var(--color-background-primary)",
      }}>
        <Avatar name={username} size={32} />
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Nhắn tin với tư cách ${username}…`}
          rows={1}
          maxLength={500}
          style={{
            flex: 1, resize: "none", fontSize: 14, lineHeight: 1.5,
            padding: "8px 12px", borderRadius: 20,
            fontFamily: "var(--font-sans)", minHeight: 38, maxHeight: 100,
          }}
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || sending}
          style={{
            width: 38, height: 38, borderRadius: "50%", padding: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            background: input.trim() ? myColor.bg : "var(--color-background-secondary)",
            border: `0.5px solid ${input.trim() ? myColor.dot + "55" : "var(--color-border-tertiary)"}`,
            color: input.trim() ? myColor.text : "var(--color-text-tertiary)",
            cursor: input.trim() ? "pointer" : "default",
            transition: "all 0.15s",
          }}
          aria-label="Gửi"
        >
          <i className="ti ti-send" style={{ fontSize: 16 }} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

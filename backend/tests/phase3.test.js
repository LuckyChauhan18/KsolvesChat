const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { io: ioClient } = require('socket.io-client');
require('dotenv').config();

const app = require('../src/app');
const { initDb } = require('../src/config/initDb');
const { initSocket } = require('../src/socket/socketManager');
const { pool } = require('../src/config/db');

let server;
let io;
let baseUrl;
const suffix = Date.now();
const emails = [
  `admin_p3_${suffix}@ksolves.com`,
  `member1_p3_${suffix}@ksolves.com`,
  `member2_p3_${suffix}@ksolves.com`,
];

test.before(async () => {
  await initDb();
  server = http.createServer(app);
  io = initSocket(server);
  app.set('io', io);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [emails]);
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('Phase 3: group chat creation, admin permissions, Socket.IO rooms, member removal, and leave auto-promotion', async () => {
  const [adminUser, member1, member2] = await Promise.all(
    emails.map((email, idx) =>
      fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `User${idx + 1} P3`, email, password: 'password123' }),
      }).then((r) => r.json())
    )
  );

  // Connect sockets for adminUser and member1
  const adminSocket = ioClient(baseUrl, { auth: { token: adminUser.token } });
  const m1Socket = ioClient(baseUrl, { auth: { token: member1.token } });
  await Promise.all([
    new Promise((res) => adminSocket.on('connect', res)),
    new Promise((res) => m1Socket.on('connect', res)),
  ]);

  // 1. Admin creates group with member1
  const createRes = await fetch(`${baseUrl}/api/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminUser.token}`,
    },
    body: JSON.stringify({
      name: 'Ksolves Engineering',
      description: 'Phase 3 test group',
      memberIds: [member1.user.id],
    }),
  });
  assert.equal(createRes.status, 201);
  const { group } = await createRes.json();
  assert.equal(group.type, 'group');
  assert.equal(group.my_role, 'admin');

  // 2. Non-admin member1 tries to add member2 -> 403 Forbidden
  const forbiddenAdd = await fetch(`${baseUrl}/api/groups/${group.id}/members`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${member1.token}`,
    },
    body: JSON.stringify({ userId: member2.user.id }),
  });
  assert.equal(forbiddenAdd.status, 403);

  // 3. Admin adds member2 -> 201 Created
  const adminAdd = await fetch(`${baseUrl}/api/groups/${group.id}/members`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminUser.token}`,
    },
    body: JSON.stringify({ userId: member2.user.id }),
  });
  assert.equal(adminAdd.status, 201);

  // 4. Group real-time message delivery via Socket.IO group room
  const m1Received = new Promise((resolve) => {
    m1Socket.on('new_message', (msg) => {
      if (msg.content === 'Hello Ksolves Team!') resolve(msg);
    });
  });

  const sendAck = await new Promise((resolve) => {
    adminSocket.emit(
      'send_message',
      { conversationId: group.id, content: 'Hello Ksolves Team!' },
      resolve
    );
  });
  assert.equal(sendAck.ok, true);
  const deliveredMsg = await m1Received;
  assert.equal(deliveredMsg.conversation_id, group.id);

  // 5. View group info & members
  const infoRes = await fetch(`${baseUrl}/api/groups/${group.id}`, {
    headers: { Authorization: `Bearer ${member1.token}` },
  }).then((r) => r.json());
  assert.equal(infoRes.members.length, 3);
  assert.equal(infoRes.group.my_role, 'member');

  // 6. Admin removes member2
  const removeRes = await fetch(`${baseUrl}/api/groups/${group.id}/members/${member2.user.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminUser.token}` },
  });
  assert.equal(removeRes.status, 200);

  // 7. Admin leaves group -> member1 auto-promoted to admin
  const leaveRes = await fetch(`${baseUrl}/api/groups/${group.id}/leave`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminUser.token}` },
  });
  assert.equal(leaveRes.status, 200);

  const infoAfterLeave = await fetch(`${baseUrl}/api/groups/${group.id}`, {
    headers: { Authorization: `Bearer ${member1.token}` },
  }).then((r) => r.json());
  assert.equal(infoAfterLeave.members.length, 1);
  assert.equal(infoAfterLeave.group.my_role, 'admin');

  adminSocket.disconnect();
  m1Socket.disconnect();
});

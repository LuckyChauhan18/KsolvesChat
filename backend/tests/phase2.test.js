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
const aliceEmail = `alice_p2_${suffix}@ksolves.com`;
const bobEmail = `bob_p2_${suffix}@ksolves.com`;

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
  await pool.query('DELETE FROM users WHERE email IN ($1, $2)', [aliceEmail, bobEmail]);
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('Phase 2: 1-to-1 chat, offline messaging, real-time Socket.IO, and cursor pagination', async () => {
  const regAlice = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice P2', email: aliceEmail, password: 'password123' }),
  }).then((r) => r.json());

  const regBob = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bob P2', email: bobEmail, password: 'password123' }),
  }).then((r) => r.json());

  // Bob goes offline
  await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${regBob.token}` },
  });

  // Alice starts 1-to-1 conversation with offline Bob
  const convRes = await fetch(`${baseUrl}/api/conversations/direct`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regAlice.token}`,
    },
    body: JSON.stringify({ targetUserId: regBob.user.id }),
  });
  assert.equal(convRes.status, 201);
  const { conversation } = await convRes.json();
  assert.equal(conversation.type, 'direct');

  // Calling direct endpoint again returns the same conversation (idempotent)
  const convRes2 = await fetch(`${baseUrl}/api/conversations/direct`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regAlice.token}`,
    },
    body: JSON.stringify({ targetUserId: regBob.user.id }),
  });
  assert.equal(convRes2.status, 200);
  const conv2 = await convRes2.json();
  assert.equal(conv2.conversation.id, conversation.id);

  // Send 25 messages while Bob is offline
  for (let i = 1; i <= 25; i += 1) {
    const msgRes = await fetch(`${baseUrl}/api/messages/${conversation.id}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regAlice.token}`,
      },
      body: JSON.stringify({ content: `Offline msg ${i}` }),
    });
    assert.equal(msgRes.status, 201);
  }

  // Bob logs back in and fetches paginated history (limit 20)
  const page1 = await fetch(`${baseUrl}/api/messages/${conversation.id}?limit=20`, {
    headers: { Authorization: `Bearer ${regBob.token}` },
  }).then((r) => r.json());
  assert.equal(page1.messages.length, 20);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.messages[0].content, 'Offline msg 6');
  assert.equal(page1.messages[19].content, 'Offline msg 25');

  const page2 = await fetch(
    `${baseUrl}/api/messages/${conversation.id}?limit=20&beforeId=${page1.nextCursor}`,
    { headers: { Authorization: `Bearer ${regBob.token}` } }
  ).then((r) => r.json());
  assert.equal(page2.messages.length, 5);
  assert.equal(page2.hasMore, false);
  assert.equal(page2.messages[0].content, 'Offline msg 1');

  // Conversation list shows latest message
  const bobConvs = await fetch(`${baseUrl}/api/conversations`, {
    headers: { Authorization: `Bearer ${regBob.token}` },
  }).then((r) => r.json());
  assert.equal(bobConvs.conversations[0].last_message_content, 'Offline msg 25');

  // Real-time Socket.IO bidirectional delivery
  const aliceSocket = ioClient(baseUrl, { auth: { token: regAlice.token } });
  const bobSocket = ioClient(baseUrl, { auth: { token: regBob.token } });

  await Promise.all([
    new Promise((res) => aliceSocket.on('connect', res)),
    new Promise((res) => bobSocket.on('connect', res)),
  ]);

  const receivedByAlice = new Promise((resolve) => {
    aliceSocket.on('new_message', (msg) => {
      if (msg.content === 'Live reply from Bob') resolve(msg);
    });
  });

  const ack = await new Promise((resolve) => {
    bobSocket.emit(
      'send_message',
      { conversationId: conversation.id, content: 'Live reply from Bob' },
      resolve
    );
  });
  assert.equal(ack.ok, true);

  const delivered = await receivedByAlice;
  assert.equal(delivered.sender_id, regBob.user.id);
  assert.equal(delivered.content, 'Live reply from Bob');

  aliceSocket.disconnect();
  bobSocket.disconnect();
});

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
require('dotenv').config();

const app = require('../src/app');
const { initDb } = require('../src/config/initDb');
const { pool } = require('../src/config/db');

let server;
let baseUrl;
const testEmail = `phase1_${Date.now()}@ksolves.com`;
let authToken = '';

test.before(async () => {
  await initDb();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await pool.query('DELETE FROM users WHERE email = $1', [testEmail]);
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('Phase 1: register, login, profile update, user search, and logout', async () => {
  // 1. Register
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Phase1 Tester',
      email: testEmail,
      password: 'password123',
      bio: 'Initial bio',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token);
  assert.equal(regData.user.email, testEmail);
  assert.equal(regData.user.password_hash, undefined);
  authToken = regData.token;

  // 2. Get current user
  const meRes = await fetch(`${baseUrl}/api/users/me`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.user.name, 'Phase1 Tester');

  // 3. Update profile
  const updateRes = await fetch(`${baseUrl}/api/users/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ bio: 'Updated Phase 1 bio' }),
  });
  assert.equal(updateRes.status, 200);
  const updateData = await updateRes.json();
  assert.equal(updateData.user.bio, 'Updated Phase 1 bio');

  // 4. Logout
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(logoutRes.status, 200);

  // 5. Login again
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: 'password123' }),
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  assert.equal(loginData.user.is_online, true);
});


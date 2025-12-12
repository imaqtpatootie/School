import request from 'supertest';
import { app } from '../src/index.js';
import { store } from '../src/store.js';

// Helper function to create a test user
const createTestUser = async (userData = {}) => {
  const db = await store.read();
  const user = {
    id: 'test-user-' + Math.random().toString(36).substring(2, 9),
    email: `test-${Math.random().toString(36).substring(2, 9)}@example.com`,
    password: 'password123',
    firstName: 'Test',
    lastName: 'User',
    role: 'student',
    ...userData
  };
  
  db.users.push(user);
  await store.write(db);
  return user;
};

describe('Authentication API', () => {
  let testUser;
  
  // Clean up test data after each test
  afterEach(async () => {
    if (testUser) {
      const db = await store.read();
      db.users = db.users.filter(u => u.id !== testUser.id);
      await store.write(db);
    }
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user', async () => {
      const userData = {
        email: `test-${Date.now()}@example.com`,
        password: 'password123',
        firstName: 'John',
        lastName: 'Doe',
        role: 'student'
      };

      const res = await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect('Content-Type', /json/)
        .expect(201);

      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toMatchObject({
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        role: userData.role
      });
      expect(res.body.user).not.toHaveProperty('password');
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should return 400 for invalid registration data', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({})
        .expect('Content-Type', /json/)
        .expect(400);

      expect(res.body).toHaveProperty('error');
      expect(res.body.error).toMatch(/required/);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      testUser = await createTestUser({
        email: 'login-test@example.com',
        password: 'testpass123',
        firstName: 'Login',
        lastName: 'Test',
        role: 'student'
      });
    });

    it('should login with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'login-test@example.com',
          password: 'testpass123'
        })
        .expect('Content-Type', /json/)
        .expect(200);

      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toMatchObject({
        email: 'login-test@example.com',
        firstName: 'Login',
        lastName: 'Test'
      });
      expect(res.body.user).not.toHaveProperty('password');
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('should return 401 for invalid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'login-test@example.com',
          password: 'wrongpassword'
        })
        .expect('Content-Type', /json/)
        .expect(401);

      expect(res.body).toHaveProperty('error');
      expect(res.body.error).toMatch(/invalid credentials/i);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should clear the session cookie', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .expect(200);

      const cookies = res.headers['set-cookie'] || [];
      const sessionCookie = cookies.find(cookie => 
        cookie.startsWith('connect.sid=')
      );
      
      expect(sessionCookie).toMatch(/Expires=.*GMT.*1970/);
    });
  });

  describe('GET /api/auth/me', () => {
    let authCookie;

    beforeEach(async () => {
      testUser = await createTestUser({
        email: 'me-test@example.com',
        password: 'testpass123',
        firstName: 'Me',
        lastName: 'Test',
        role: 'student'
      });

      // Login to get auth cookie
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'me-test@example.com',
          password: 'testpass123'
        });
      
      authCookie = loginRes.headers['set-cookie'];
    });

    it('should return the current user when authenticated', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', authCookie)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toMatchObject({
        email: 'me-test@example.com',
        firstName: 'Me',
        lastName: 'Test'
      });
      expect(res.body.user).not.toHaveProperty('password');
    });

    it('should return 401 when not authenticated', async () => {
      await request(app)
        .get('/api/auth/me')
        .expect(401);
    });
  });
});

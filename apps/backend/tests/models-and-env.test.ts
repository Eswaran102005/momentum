import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { TaskModel } from '../src/models/Task.js';
import { UserModel } from '../src/models/User.js';

describe('Backend environment & Mongoose models', () => {
  it('loads valid defaults from environment', () => {
    const env = loadEnv({});
    expect(env.nodeEnv).toBe('development');
    expect(env.port).toBe(4000);
    expect(env.corsOrigins).toEqual(['http://localhost:8081', 'http://localhost:5173']);
    expect(env.firebaseProjectId).toBe('');
  });

  it('rejects invalid PORT values', () => {
    expect(() => loadEnv({ PORT: '99999' })).toThrow();
    expect(() => loadEnv({ PORT: 'not-a-number' })).toThrow();
  });

  it('validates UserModel schema constraints', async () => {
    const valid = new UserModel({
      firebaseUid: 'uid-123',
      email: 'alex@example.com',
      displayName: 'Alex',
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const invalid = new UserModel({
      firebaseUid: 'uid-123',
      themePreference: 'neon-pink',
    });

    await expect(invalid.validate()).rejects.toMatchObject({
      errors: {
        displayName: expect.anything(),
        themePreference: expect.anything(),
      },
    });
  });

  it('validates TaskModel schema constraints', async () => {
    const valid = new TaskModel({
      ownerId: new mongoose.Types.ObjectId(),
      title: 'Prepare tax documents',
      priority: 'high',
      status: 'scheduled',
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const invalid = new TaskModel({
      ownerId: new mongoose.Types.ObjectId(),
      title: '',
      priority: 'impossible',
    });

    await expect(invalid.validate()).rejects.toMatchObject({
      errors: {
        title: expect.anything(),
        priority: expect.anything(),
      },
    });
  });
});

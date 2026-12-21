import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { TitanesSystems } from '../src/game-systems.ts';

const storage = new Map<string, string>();

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key)
  }
});

beforeEach(() => storage.clear());

test('resource transactions reject invalid maps without changing balances', () => {
  const systems = new TitanesSystems();
  const before = systems.snapshot().resources;

  assert.equal(systems.addResources({ alloy: 25, unknown: 5 } as never), false);
  assert.equal(systems.spendResources({ alloy: 25, energy: 9999 }), false);
  assert.deepEqual(systems.snapshot().resources, before);
});

test('resource rewards respect shared storage capacity', () => {
  const systems = new TitanesSystems();

  assert.equal(systems.addResources({ alloy: 10000 }), true);
  assert.equal(systems.snapshot().resources.alloy, systems.storageCapacity());
});

test('mission completion grants its reward once and persists progression', () => {
  const systems = new TitanesSystems();
  const result = systems.completeMission(1);

  assert.equal(result.ok, true);
  assert.equal(systems.snapshot().completedMissions.includes(1), true);
  assert.equal(systems.completeMission(1).ok, false);

  const restored = new TitanesSystems();
  assert.equal(restored.snapshot().completedMissions.includes(1), true);
  assert.equal(restored.snapshot().unlockedMissions, 2);
});

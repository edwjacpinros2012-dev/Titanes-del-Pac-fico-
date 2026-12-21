import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, String(v)),
  removeItem: (k: string) => store.delete(k),
  clear: () => store.clear()
};

const { TitanesSystems } = await import('../src/game-systems');
const {
  canRolePerform,
  interpretLocalCommand,
  TITAN_CORE_ROLE_META
} = await import('../src/titan-core/titanCoreEngine');

test('TITAN CORE enforces 5-role RBAC permission boundaries', () => {
  store.clear();
  const sys = new TitanesSystems();

  assert.equal(Object.keys(TITAN_CORE_ROLE_META).length, 5);
  assert.equal(canRolePerform('director', 'approve_economic').allowed, true);
  assert.equal(canRolePerform('tech_admin', 'rollback_backup').allowed, true);
  assert.equal(canRolePerform('commander', 'approve_economic').allowed, false);
  assert.equal(canRolePerform('commander', 'rollback_backup').allowed, false);
  assert.equal(canRolePerform('engineer', 'approve_economic').allowed, false);
  assert.equal(canRolePerform('scientist', 'generate_tech').allowed, true);

  // Switch to commander -> blocked from forging buildings or Jaegers
  assert.equal(sys.setTitanCoreRole('commander').ok, true);
  const blockedBuilding = sys.proposeTitanCoreContent('building', 'Reactor Norte');
  assert.equal(blockedBuilding.ok, false);

  const blockedModJaeger = sys.createModularJaegerWithCore({
    name: 'Titan Prohibido',
    chassis: 'gipsy',
    headStyle: 'visor',
    torsoStyle: 'turbine',
    armStyle: 'balanced',
    legStyle: 'standard',
    primaryColor: '#224466',
    accentColor: '#ff8822'
  });
  assert.equal(blockedModJaeger.ok, false);

  // Commander CAN generate missions and Kaijus
  const allowedMission = sys.proposeTitanCoreContent('mission', 'Operación Marea');
  assert.equal(allowedMission.ok, true);
  assert.ok(allowedMission.item);
});

test('TITAN CORE supports all 10 procedural creation kinds, versioning, and diffs', () => {
  store.clear();
  const sys = new TitanesSystems();
  sys.setTitanCoreRole('director');

  const allKinds = [
    'building',
    'module',
    'jaeger',
    'kaiju',
    'npc',
    'bot',
    'mission',
    'contract',
    'tech',
    'zone'
  ] as const;

  for (const kind of allKinds) {
    const res = sys.proposeTitanCoreContent(kind, `Test ${kind}`);
    assert.equal(res.ok, true, `director should propose ${kind}`);
    assert.equal(res.item?.kind, kind);
    assert.equal(res.item?.version, 1);
  }

  const buildingItem = sys.getTitanCoreState().creations.find((c) => c.kind === 'building');
  assert.ok(buildingItem);
  const upd = sys.updateTitanCoreCreation(buildingItem!.id, {
    name: 'Módulo Aegis Reforzado',
    stats: { alloyPerHour: 88, defenseBonus: 32 }
  });
  assert.equal(upd.ok, true);
  assert.equal(upd.item?.version, 2);
  assert.equal(upd.item?.previousVersions.length, 1);
  assert.equal(upd.item?.previousVersions[0].version, 1);
});

test('TITAN CORE confirmation queue gates economic/structural actions and supports rollback', () => {
  store.clear();
  const sys = new TitanesSystems();
  sys.setTitanCoreRole('director');
  sys.addResources({ alloy: 1500, materials: 1500, credits: 1500, components: 200 });

  const propA = sys.proposeTitanCoreContent('building', 'Bastión Sur');
  assert.equal(propA.ok, true);
  const reqA = sys.requestImplementCreation(propA.item!.id);
  assert.equal(reqA.ok, true);
  assert.equal(reqA.queuedForConfirmation, true);
  assert.ok(reqA.task);

  // Rejecting leaves resources and dynamicStructures unchanged
  const alloyBeforeReject = sys.snapshot().resources.alloy;
  const structCountBeforeReject = sys.snapshot().dynamicStructures.length;
  const rej = sys.rejectTitanCoreTask(reqA.task!.id);
  assert.equal(rej.ok, true);
  assert.equal(sys.snapshot().resources.alloy, alloyBeforeReject);
  assert.equal(sys.snapshot().dynamicStructures.length, structCountBeforeReject);

  // Propose & queue again, confirm Commander cannot approve, then Director approves
  const reqB = sys.requestImplementCreation(propA.item!.id);
  assert.equal(reqB.ok, true);
  assert.ok(reqB.task);

  sys.setTitanCoreRole('commander');
  const blockedApprove = sys.approveTitanCoreTask(reqB.task!.id);
  assert.equal(blockedApprove.ok, false);

  sys.setTitanCoreRole('director');
  const alloyBeforeApprove = sys.snapshot().resources.alloy;
  const okApprove = sys.approveTitanCoreTask(reqB.task!.id);
  assert.equal(okApprove.ok, true);
  assert.ok(sys.snapshot().resources.alloy < alloyBeforeApprove);
  assert.equal(sys.snapshot().dynamicStructures.length, 1);

  // Rollback restores prior alloy and removes the dynamic structure
  const rbPoints = sys.getTitanCoreState().rollbackPoints;
  assert.ok(rbPoints.length >= 1);
  sys.setTitanCoreRole('tech_admin');
  const rbRes = sys.rollbackTitanCorePoint(rbPoints[0].id);
  assert.equal(rbRes.ok, true);
  assert.equal(sys.snapshot().resources.alloy, alloyBeforeApprove);
  assert.equal(sys.snapshot().dynamicStructures.length, 0);
});

test('TITAN CORE modular 3D Jaeger forge, custom campaigns, diagnostics, error log, and autonomous cycle', () => {
  store.clear();
  const sys = new TitanesSystems();
  sys.setTitanCoreRole('director');

  // Modular 3D Jaeger forge
  const forgeRes = sys.createModularJaegerWithCore({
    name: 'Kestrel Delta',
    chassis: 'striker',
    headStyle: 'radar',
    torsoStyle: 'v_core',
    armStyle: 'railgun',
    legStyle: 'interceptor',
    primaryColor: '#1d4f6e',
    accentColor: '#4ef2ff',
    armorBonus: 36,
    powerBonus: 22
  });
  assert.equal(forgeRes.ok, true);
  assert.equal(forgeRes.blueprint?.headStyle, 'radar');
  assert.equal(forgeRes.blueprint?.armStyle, 'railgun');
  assert.equal(sys.getActiveCustomJaeger()?.id, forgeRes.blueprint?.id);

  // Custom AI campaign generation (non-economic -> applies immediately) & completion
  const mProp = sys.proposeTitanCoreContent('mission', 'Operación Trinchera');
  assert.equal(mProp.ok, true);
  const mImpl = sys.requestImplementCreation(mProp.item!.id);
  assert.equal(mImpl.ok, true);
  assert.equal(mImpl.queuedForConfirmation, false);
  const customMissions = sys.snapshot().customMissions;
  assert.equal(customMissions.length, 1);

  const creditsBefore = sys.snapshot().resources.credits;
  const doneM = sys.completeCustomMission(customMissions[0].id);
  assert.equal(doneM.ok, true);
  assert.ok(sys.snapshot().resources.credits > creditsBefore);
  assert.equal(sys.snapshot().customMissions[0].completedCount, 1);

  // Diagnostics & error resolution
  const diag = sys.runTitanCoreDiagnostics({
    supabaseConfigured: false,
    supabaseAuthenticated: false,
    isOnline: true,
    geminiConfigured: false
  });
  assert.ok(diag.health.length >= 6);
  sys.recordTitanCoreError('TestModule', 'Fallo simulado de telemetría', 'warn');
  const errEntry = sys.getTitanCoreState().errorLog.find((e) => e.module === 'TestModule');
  assert.ok(errEntry);
  assert.equal(sys.resolveTitanCoreError(errEntry!.id), true);
  assert.equal(sys.getTitanCoreState().errorLog.find((e) => e.id === errEntry!.id)?.resolved, true);

  // Autonomous cycle runs cleanly without silent resource drain
  const resourcesSnapshot = JSON.stringify(sys.snapshot().resources);
  const cycle = sys.runTitanCoreCycle({
    supabaseConfigured: false,
    supabaseAuthenticated: false,
    isOnline: true,
    geminiConfigured: false
  });
  assert.equal(cycle.ran, true);
  assert.equal(JSON.stringify(sys.snapshot().resources), resourcesSnapshot);

  // Deterministic local command interpreter
  const cmdRes = interpretLocalCommand('crea nueva campaña y jaeger blindado', 'director', {
    baseLevel: sys.getBaseLevel(),
    unlockedMission: sys.snapshot().unlockedMissions,
    diagRecommendations: diag.recommendations
  });
  assert.ok(cmdRes.proposedKinds.includes('mission'));
  assert.ok(cmdRes.proposedKinds.includes('jaeger'));
});

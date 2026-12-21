import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, String(v)),
  removeItem: (k: string) => store.delete(k),
  clear: () => store.clear()
};

const { TitanesSystems, JAEGERS, getUnlockedJaegers, getConstructionPhaseInfo } = await import('../src/game-systems');

test('4-Titan roster unlock cadence and legacy save migration', () => {
  store.clear();
  store.set(
    'pacific-rim-titanes-save-v1',
    JSON.stringify({
      version: 2,
      lastSavedAt: Date.now(),
      completedMissions: [1, 2, 3],
      selectedJaeger: 'striker',
      jaegerLevels: { gipsy: 2, striker: 2, cherno: 1 },
      jaegerModules: {
        gipsy: { armor: 1, weapons: 0, reactor: 0, sensors: 0, thrusters: 0 },
        striker: { armor: 0, weapons: 1, reactor: 0, sensors: 0, thrusters: 0 },
        cherno: { armor: 0, weapons: 0, reactor: 0, sensors: 0, thrusters: 0 }
      },
      jaegerMaintenance: { gipsy: 95, striker: 90, cherno: 100 }
    })
  );

  const sys = new TitanesSystems();
  const snap = sys.snapshot();
  assert.equal(snap.selectedJaeger, 'striker');
  assert.equal(snap.jaegerLevels.sentinel, 1);
  assert.equal(snap.jaegerMaintenance.sentinel, 100);
  assert.deepEqual(snap.jaegerModules.sentinel, { armor: 0, weapons: 0, reactor: 0, sensors: 0, thrusters: 0 });

  assert.deepEqual(getUnlockedJaegers(snap.completedMissions), ['gipsy', 'striker', 'sentinel']);
  assert.equal(sys.setJaeger('sentinel'), true);
  assert.equal(sys.setJaeger('cherno'), false);

  const m4 = sys.completeMission(4);
  assert.equal(m4.ok, true);
  assert.equal(sys.setJaeger('cherno'), true);
  assert.equal(Object.keys(JAEGERS).length, 4);

  const before = sys.combatStats('sentinel');
  const modRes = sys.installJaegerModule('sentinel', 'armor', true);
  assert.equal(modRes.ok, true);
  const after = sys.combatStats('sentinel');
  assert.ok(after.maxArmor > before.maxArmor);
});

test('7-phase construction progress and builder bot execution', () => {
  store.clear();
  const sys = new TitanesSystems();
  assert.equal(getConstructionPhaseInfo(0.05).index, 0);
  assert.equal(getConstructionPhaseInfo(0.5).index, 3);
  assert.equal(getConstructionPhaseInfo(0.97).index, 6);

  const start = sys.startBuilderTask('atlas', 'workshop', 'upgrade');
  assert.equal(start.ok, true);
  assert.ok(start.task);
  const doneMsgs = sys.tickBuilderTasks((start.task?.endsAt ?? Date.now()) + 100);
  assert.equal(doneMsgs.length, 1);
  assert.equal(sys.snapshot().buildings.workshop, 2);
});

test('infinite mission progression 1 -> 25+ with Apex bosses and uncapped upgrades', async () => {
  store.clear();
  const sys = new TitanesSystems();

  // Progress linearly beyond the original 12-level cap up to level 25
  for (let m = 1; m <= 25; m++) {
    const res = sys.completeMission(m, m);
    assert.equal(res.ok, true, `mission ${m} should complete cleanly`);
    assert.ok(res.reward.credits > 0);
  }
  const prog = sys.campaignProgress();
  assert.equal(prog.completed, 25);
  assert.equal(prog.highestUnlocked, 26);
  assert.equal(prog.campaignComplete, true);
  assert.equal(prog.endlessTier, 13);

  const { getMissionDefinition } = await import('../src/game-systems');
  const def42 = getMissionDefinition(42);
  assert.equal(def42.id, 42);
  assert.match(def42.sector, /SECTOR 48/);
  assert.equal(sys.missionStatus(26).unlocked, true);
  assert.equal(sys.missionStatus(27).unlocked, false);

  // Uncapped Jaeger level past 15
  for (let i = 0; i < 16; i++) {
    sys.addResources({ alloy: 3500, energy: 3500, credits: 3500, components: 1500, materials: 1500 });
    const up = sys.upgradeJaeger('gipsy');
    assert.equal(up.ok, true, `jaeger upgrade step ${i + 1} should remain uncapped`);
  }
  assert.ok(sys.snapshot().jaegerLevels.gipsy >= 17);
});

test('infinite mission generators, sonar/refinery/artillery structures, alliance perks, contracts & tactical chat', async () => {
  store.clear();
  const { getMissionDefinition, getMissionScenario, getMissionReward } = await import('../src/game-systems');
  const { sanitizeAndValidateChatBody } = await import('../src/online/supabaseClient');

  const m25 = getMissionDefinition(25);
  const s25 = getMissionScenario(25);
  const r25 = getMissionReward(25);
  const r24 = getMissionReward(24);
  assert.match(m25.name, /APEX ABISAL/i);
  assert.equal(s25.isBoss, true);
  assert.equal(s25.archetype, 'colossus');
  assert.ok(r25.credits > r24.credits, 'Apex boss level 25 grants boss multiplier');

  const sys = new TitanesSystems();
  const topUp = () =>
    sys.addResources({ alloy: 3500, energy: 3500, materials: 3500, components: 1500, credits: 5000, research: 200 });
  topUp();

  // Upgrade initial buildings so base reaches >= 3 to unlock sonar, artillery, refinery
  assert.equal(sys.upgradeBuilding('command').ok, true);
  assert.equal(sys.upgradeBuilding('warehouse').ok, true);
  assert.equal(sys.upgradeBuilding('workshop').ok, true);
  assert.equal(sys.upgradeBuilding('reactor').ok, true);
  assert.ok(sys.getBaseLevel() >= 3);

  topUp();
  const baseBefore = sys.combatStats('gipsy');
  assert.equal(sys.upgradeBuilding('sonar').ok, true);
  assert.equal(sys.upgradeBuilding('artillery').ok, true);
  assert.equal(sys.upgradeBuilding('refinery').ok, true);

  const baseWithStructures = sys.combatStats('gipsy');
  assert.ok(baseWithStructures.sonarArmorShred > baseBefore.sonarArmorShred);
  assert.ok(baseWithStructures.turretDamage > 0);
  assert.ok(baseWithStructures.turretInterval < 99);

  // Alliance creation, perk boost & upgrade
  const al = sys.createOrUpdateAlliance('Vanguardia Pacífico', 'VP', 'armor');
  assert.equal(al.ok, true);
  const armorStats = sys.combatStats('gipsy');
  assert.ok(armorStats.maxArmor > baseWithStructures.maxArmor);
  assert.equal(sys.upgradeAlliance().ok, true);
  assert.equal(sys.snapshot().alliance.level, 2);

  // Rotating endless contracts auto-advance cycle after claiming all 3 in cycle 0
  const cycle0 = sys.getActiveContracts();
  assert.equal(cycle0.length, 3);
  for (const c of cycle0) {
    assert.equal(sys.claimContract(c.id).ok, true);
  }
  assert.equal(sys.snapshot().contractCycle, 1);
  const cycle1 = sys.getActiveContracts();
  assert.notEqual(cycle1[0].id, cycle0[0].id);

  // Tactical chat slash commands
  const stCmd = sys.postTacticalMessage('/estado');
  assert.equal(stCmd.ok, true);
  assert.match(stCmd.entry?.body || '', /Base Nv\./);
  const jCmd = sys.postTacticalMessage('/jaeger');
  assert.equal(jCmd.ok, true);
  assert.match(jCmd.entry?.body || '', /GIPSY-CLASS/);
  const cBlocked = sys.postTacticalMessage('/convoy');
  assert.equal(cBlocked.ok, false);
  topUp();
  assert.equal(sys.upgradeBuilding('port').ok, true);
  const cCmd = sys.postTacticalMessage('/convoy');
  assert.equal(cCmd.ok, true);

  // Chat PII moderation helper
  assert.equal(sanitizeAndValidateChatBody('Listo en sector 7').ok, true);
  assert.equal(sanitizeAndValidateChatBody('Mi tel es +34 612345678').ok, false);
});

test('director admin controls, custom 3D Jaeger/Kaiju creation, multi-track evolution & JSON export/import', () => {
  store.clear();
  const sys = new TitanesSystems();

  // Director toggles & resource grant
  const cfg = sys.setDirectorConfig({ freeSandbox: true, godMode: true, infiniteEnergy: true, ecoMult: 5, timeScale: 2 });
  assert.equal(cfg.freeSandbox, true);
  assert.equal(cfg.godMode, true);
  assert.equal(cfg.ecoMult, 5);
  assert.equal(cfg.timeScale, 2);
  assert.equal(sys.missionStatus(45).unlocked, true);

  const beforeAlloy = sys.snapshot().resources.alloy;
  sys.adminGrantResources({ alloy: 2500, credits: 2500 }, 10);
  assert.equal(sys.snapshot().resources.alloy, beforeAlloy + 2500);
  assert.equal(sys.snapshot().evolution.points, 12);

  // Instant task completion
  const task = sys.startBuilderTask('atlas', 'workshop', 'upgrade');
  assert.equal(task.ok, true);
  const doneCount = sys.adminCompleteAllTasks();
  assert.ok(doneCount >= 1);
  assert.equal(sys.snapshot().buildings.workshop, 2);

  // Level jumper
  const jumped = sys.adminJumpToMission(15);
  assert.equal(jumped, 15);
  assert.ok(sys.snapshot().unlockedMissions >= 15);

  // Custom Jaeger blueprint creation, selection, combat stats & evolution
  const baseStats = sys.combatStats('gipsy');
  const cjRes = sys.createCustomJaeger({
    name: 'Omega Titán',
    chassis: 'striker',
    primaryColor: '#123456',
    accentColor: '#ffaa00',
    armorBonus: 50,
    powerBonus: 25,
    agilityBonus: 20,
    reactorBonus: 40
  });
  assert.equal(cjRes.ok, true);
  assert.ok(cjRes.blueprint);
  const cjId = cjRes.blueprint!.id;
  assert.equal(sys.getActiveCustomJaeger()?.name, 'OMEGA TITÁN');

  const evoCj = sys.evolveCustomJaeger(cjId);
  assert.equal(evoCj.ok, true);
  assert.equal(evoCj.level, 2);
  const cjStats = sys.combatStats();
  assert.ok(cjStats.maxArmor > baseStats.maxArmor);
  assert.ok(cjStats.attackDamage > baseStats.attackDamage);

  // Custom Kaiju bioforge creation & mutation
  const ckRes = sys.createCustomKaiju({
    name: 'Hidra Rex',
    archetype: 'colossus',
    hp: 360,
    damage: 24,
    scale: 1.5,
    waveCount: 2,
    colorHex: '#00ffaa'
  });
  assert.equal(ckRes.ok, true);
  const ckId = ckRes.kaiju!.id;
  const mutRes = sys.evolveCustomKaiju(ckId);
  assert.equal(mutRes.ok, true);
  assert.equal(mutRes.level, 2);
  assert.ok(sys.snapshot().customKaijus[0].hp > 360);

  // Multi-track evolution (jaeger, base, kaiju)
  const ratesBefore = sys.productionRates();
  assert.equal(sys.evolveTrack('jaeger').ok, true);
  assert.equal(sys.evolveTrack('base').ok, true);
  assert.equal(sys.evolveTrack('kaiju').ok, true);
  const afterEvoSnap = sys.snapshot();
  assert.equal(afterEvoSnap.evolution.jaegerTier, 2);
  assert.equal(afterEvoSnap.evolution.baseTier, 2);
  assert.equal(afterEvoSnap.evolution.kaijuTier, 2);
  assert.ok(sys.combatStats().visualScale > 1.0);
  assert.ok(sys.productionRates().alloy > ratesBefore.alloy);

  // JSON export & import roundtrip
  const exported = sys.exportSaveJson();
  sys.reset();
  assert.equal(sys.snapshot().customJaegers.length, 0);
  const imported = sys.importSaveJson(exported);
  assert.equal(imported.ok, true);
  assert.equal(sys.snapshot().customJaegers.length, 1);
  assert.equal(sys.snapshot().evolution.jaegerTier, 2);
});

test('daily 7-day streak, endless wave records, parry/overdrive counters & achievements', () => {
  const sys = new TitanesSystems();
  sys.reset();

  const day1 = new Date('2026-12-10T12:00:00Z');
  const day2 = new Date('2026-12-11T12:00:00Z');
  const day5 = new Date('2026-12-14T12:00:00Z');

  assert.equal(sys.getDailyRewardStatus(day1).canClaim, true);
  const c1 = sys.claimDailyReward(day1);
  assert.equal(c1.ok, true);
  assert.equal(c1.streak, 1);
  assert.equal(sys.claimDailyReward(day1).ok, false);
  assert.equal(sys.getDailyRewardStatus(day2).streak, 1);
  const c2 = sys.claimDailyReward(day2);
  assert.equal(c2.ok, true);
  assert.equal(c2.streak, 2);
  assert.equal(sys.getDailyRewardStatus(day5).streak, 0);
  const c5 = sys.claimDailyReward(day5);
  assert.equal(c5.ok, true);
  assert.equal(c5.streak, 1);

  sys.recordParry();
  sys.recordParry();
  sys.recordParry();
  sys.recordOverdrive();
  sys.recordOverdrive();
  sys.recordOverdrive();
  sys.recordWaveSurvival(4, 9, 10);

  const snap = sys.snapshot();
  assert.equal(snap.bestWave, 4);
  assert.equal(snap.totalParries, 3);
  assert.equal(snap.totalOverdrives, 3);
  assert.equal(snap.bestCombo, 10);

  const achs = sys.getAchievements();
  assert.equal(achs.length, 12);
  assert.equal(achs.find(a => a.id === 'ach_parry_3')?.unlocked, true);
  assert.equal(achs.find(a => a.id === 'ach_overdrive_3')?.unlocked, true);
  assert.equal(achs.find(a => a.id === 'ach_wave_3')?.unlocked, true);
  assert.equal(achs.find(a => a.id === 'ach_combo_8')?.unlocked, true);
  assert.equal(achs.find(a => a.id === 'ach_wave_6')?.unlocked, false);

  assert.equal(sys.claimAchievement('ach_parry_3').ok, true);
  assert.equal(sys.claimAchievement('ach_parry_3').ok, false);
  assert.equal(sys.claimAchievement('ach_wave_6').ok, false);
});

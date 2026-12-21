import Phaser from 'phaser';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import './game-panels.css';
import {
  TitanesSystems,
  JAEGERS,
  getMissionDefinition,
  getMissionScenario,
  getUnlockedJaegers
} from './game-systems';
import type { CustomKaijuBlueprint, CustomMissionRecord, JaegerId } from './game-systems';
import type { JaegerModularVisual3d } from './titan-core/titanCoreEngine';
import { mountGamePanels, type PanelHandle } from './game-panels';
import { createMaterialLibrary, type MaterialLibrary } from './scene/materials';
import { buildArticulatedJaeger, animateJaegerRig, type JaegerRig, type JaegerFinishId } from './scene/jaegerBuilder';
import { buildArticulatedKaiju, animateKaijuRig, type KaijuRig } from './scene/kaijuBuilder';
import { buildShatterdomeWorld, type ShatterdomeWorldHandle } from './scene/shatterdomeWorld';
import { buildNpcAndBotsSystem, BASE_NPC_DEFINITIONS, type NpcAndBotsHandle } from './scene/npcAndBotsManager';
import { SEA_LEVEL, getGroundHeightAt, getWaveHeightAt, type SkyMood } from './scene/oceanAndBreach';
import type { BuildingObstacleBox } from './scene/baseFacilities';
import { sfx } from './scene/audioSfx';
import { musicEngine } from './scene/musicEngine';
import { platformController, detectDeviceCapabilities } from './platform/pwaAndPlatform';
import { fetchWithTimeout } from './platform/safeFetch';
import { onlineClient } from './online/supabaseClient';
import {
  EARTH_WARS_CATALOG,
  EARTH_WARS_CATALOG_MAP,
  createEarthWarsBuilder,
  getEarthWarsCost,
  isValidBuildCell,
  type EarthWarsBuilderHandle,
  type EarthWarsStructureKind
} from './scene/earthWarsBuilder';
import {
  subscribeAuth,
  signInWithGoogle,
  signOutGoogle,
  saveCloudSave,
  saveCloudBaseLayout,
  loadCloudBaseLayout,
  subscribeChatChannel,
  sendChatMessage,
  type LiveChatChannel,
  type LiveChatMessage
} from './firebase';
import type { User } from 'firebase/auth';

type CameraPreset = 'combat' | 'hangar' | 'coast' | 'explore' | 'heli' | 'build';
type QualityMode = 'auto' | 'high' | 'medium' | 'eco';

interface ActiveKaiju {
  rig: KaijuRig;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackCooldown: number;
  telegraphTimer: number;
  defeated: boolean;
  wakeTimer: number;
}

interface SupplyDrop {
  mesh: THREE.Mesh;
  alloy: number;
  energy: number;
}

interface ShockwaveFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface ActiveAllyJaeger {
  id: JaegerId;
  rig: JaegerRig;
  attackCooldown: number;
  attackAnim: number;
}

interface PatrolVtol {
  group: THREE.Group;
  rotor: THREE.Group;
  tailRotor: THREE.Group;
  spotlight: THREE.Mesh;
  strobe: THREE.Mesh;
  angle: number;
  radius: number;
  height: number;
  speed: number;
  fireCooldown: number;
}

interface BeamFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface CommanderAvatar {
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  dispose: () => void;
}

interface ActiveProximityAction {
  key: string;
  label: string;
  onTrigger: () => void;
}

const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();
const _deltaMove = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _nearestKaijuVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function resolveObstacles(
  x: number,
  z: number,
  radius: number,
  obstacles: BuildingObstacleBox[]
): [number, number] {
  let rx = x;
  let rz = z;
  for (const box of obstacles) {
    const cx = Math.max(box.minX, Math.min(rx, box.maxX));
    const cz = Math.max(box.minZ, Math.min(rz, box.maxZ));
    const dx = rx - cx;
    const dz = rz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        // Inside AABB: push out along shallowest axis
        const dLeft = Math.abs(rx - box.minX);
        const dRight = Math.abs(box.maxX - rx);
        const dTop = Math.abs(rz - box.minZ);
        const dBot = Math.abs(box.maxZ - rz);
        const minEdge = Math.min(dLeft, dRight, dTop, dBot);
        if (minEdge === dLeft) rx = box.minX - radius;
        else if (minEdge === dRight) rx = box.maxX + radius;
        else if (minEdge === dTop) rz = box.minZ - radius;
        else rz = box.maxZ + radius;
      }
    }
  }
  return [rx, rz];
}

function buildCommanderAvatar(lib: MaterialLibrary): CommanderAvatar {
  const root = new THREE.Group();
  root.name = 'CommanderAvatar';
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const suitMat = lib.armorPlate(0x1b3344, 0.42, 0.55);
  const trimMat = lib.armorPlate(0x2d5066, 0.35, 0.7);
  const visorMat = lib.emissiveGlow(0x52f2ff, 2.3);
  const beaconMat = lib.emissiveGlow(0xff9a3d, 2.0);

  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.68, 0.34)), suitMat);
  torso.position.y = 1.16;
  torso.castShadow = true;
  root.add(torso);

  const chestBadge = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.14, 0.06)), visorMat);
  chestBadge.position.set(0, 1.24, 0.18);
  root.add(chestBadge);

  const spineBeacon = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.44, 0.08)), beaconMat);
  spineBeacon.position.set(0, 1.16, -0.19);
  root.add(spineBeacon);

  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const helmet = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.34)), trimMat);
  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.11, 0.06)), visorMat);
  visor.position.set(0, 0.03, 0.17);
  head.add(helmet, visor);
  root.add(head);

  const mkLimb = (w: number, h: number, d: number, x: number, y: number, mat: THREE.Material) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.y = -h * 0.46;
    mesh.castShadow = true;
    pivot.add(mesh);
    root.add(pivot);
    return pivot;
  };

  const leftArm = mkLimb(0.16, 0.56, 0.16, -0.37, 1.44, trimMat);
  const rightArm = mkLimb(0.16, 0.56, 0.16, 0.37, 1.44, trimMat);
  const leftLeg = mkLimb(0.2, 0.72, 0.22, -0.15, 0.78, suitMat);
  const rightLeg = mkLimb(0.2, 0.72, 0.22, 0.15, 0.78, suitMat);

  return {
    root,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    dispose() {
      for (const g of geos) g.dispose();
    }
  };
}

class TitanesScene extends Phaser.Scene {
  private systems = new TitanesSystems();
  private world!: THREE.Scene;
  private camera3d!: THREE.PerspectiveCamera;
  private renderer3d!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private matLib!: MaterialLibrary;
  private shatterdome!: ShatterdomeWorldHandle;
  private npcBots!: NpcAndBotsHandle;
  private commanderRig!: CommanderAvatar;
  private jaegerRig: JaegerRig | null = null;
  private kaijus: ActiveKaiju[] = [];
  private pickups: SupplyDrop[] = [];
  private shockwaves: ShockwaveFx[] = [];
  private sharedGeo: THREE.BufferGeometry[] = [];
  private sharedMat: THREE.Material[] = [];

  private panelHandle: PanelHandle | null = null;
  private isSoftwareGl = false;
  private contextLost = false;
  private qualityMode: QualityMode = 'auto';
  private rafId = 0;
  private clock = new THREE.Clock();
  private userOrbiting = false;
  private hangarSpin = true;
  private cameraPreset: CameraPreset = 'hangar';
  private presetTransition = 0;
  private submerged = false;
  private cinemaMode = false;
  private systemsTickTimer = 0;
  private statusTimeout = 0;

  private currentMissionId = 1;
  private missionActive = false;
  private missionEnded = false;
  private hp = 120;
  private maxHp = 120;
  private energy = 100;
  private maxEnergy = 100;
  private attackPower = 26;
  private pulsePower = 48;
  private moveSpeed = 8.5;
  private energyRegen = 7;

  private attackCooldown = 0;
  private attackAnim = 0;
  private pulseCooldown = 0;
  private pulseAnim = 0;
  private dashCooldown = 0;
  private dashTimer = 0;
  private dashDir = new THREE.Vector3(0, 0, -1);
  private jaegerVelY = 0;
  private commanderVelY = 0;
  private sprintActive = false;
  private hitStun = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private guarding = false;
  private guardWindowTimer = 0;
  private prevGuardDown = false;
  private comboCount = 0;
  private comboTimer = 0;
  private maxComboRun = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private lockedKaijuIndex = -1;
  private activeCustomMissionId: string | null = null;
  private previewModularJaeger: JaegerModularVisual3d | null = null;
  private lockRingMesh: THREE.Mesh | null = null;
  private targetPillEl: HTMLElement | null = null;
  private titanCoreCycleTimer = 0;
  private joyCleanup: (() => void) | null = null;

  private skyMood: SkyMood = 'day';
  private hemiLight!: THREE.HemisphereLight;
  private keySunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private allies: ActiveAllyJaeger[] = [];
  private vtols: PatrolVtol[] = [];
  private beams: BeamFx[] = [];
  private burstParticles: BurstParticle[] = [];
  private plasmaCooldown = 0;
  private strafingCooldown = 0;
  private heliCooldown = 0;
  private heliSupportTimer = 0;
  private strafingTimer = 0;
  private strafingTick = 0;
  private kaijuBeamCooldown = 3.5;
  private lastHudTick = 0;
  private compassEl: HTMLElement | null = null;
  private paperDollEl: HTMLElement | null = null;
  private objectivesEl: HTMLElement | null = null;
  private overdriveCharge = 0;
  private overdriveTimer = 0;
  private waveModeActive = false;
  private waveNumber = 1;
  private waveKillsRun = 0;
  private waveTransitionTimer = 0;
  private gamePaused = false;
  private geminiAvailable = false;
  private pauseModalEl: HTMLElement | null = null;
  private dmgLayerEl: HTMLElement | null = null;
  private floatingTexts: Array<{ el: HTMLElement; worldPos: THREE.Vector3; age: number; ttl: number; rise: number }> = [];

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private hudOverlayEl: HTMLElement | null = null;
  private heliHudEl: HTMLElement | null = null;
  private keysModalEl: HTMLElement | null = null;
  private earthWars!: EarthWarsBuilderHandle;
  private ewSelectedId: string | null = null;
  private ewActiveKind: EarthWarsStructureKind | null = null;
  private ewMovingId: string | null = null;
  private ewGhostRot = 0;
  private ewHoverCell: [number, number] | null = null;
  private ewBuildBarEl: HTMLElement | null = null;
  private ewInspectorEl: HTMLElement | null = null;
  private ewRepairAccum = 0;
  private chatDrawerEl: HTMLElement | null = null;
  private chatOpen = false;
  private chatChannel: LiveChatChannel = 'global';
  private chatUnsub: (() => void) | null = null;
  private chatMessages: LiveChatMessage[] = [];
  private chatLocalMessages: Array<{ author: string; tag: string; text: string }> = [];
  private googleUser: User | null = null;
  private cloudSaveTimer: number | null = null;
  private interactPillEl: HTMLElement | null = null;
  private activeInteract: ActiveProximityAction | null = null;
  private lastInteractKey = '';

  // Phaser 2D transparent telemetry HUD
  private hudPanelBg!: Phaser.GameObjects.Rectangle;
  private titleText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private hpBg!: Phaser.GameObjects.Rectangle;
  private hpBar!: Phaser.GameObjects.Rectangle;
  private hpLabel!: Phaser.GameObjects.Text;
  private eBg!: Phaser.GameObjects.Rectangle;
  private energyBar!: Phaser.GameObjects.Rectangle;
  private energyLabel!: Phaser.GameObjects.Text;
  private kBg!: Phaser.GameObjects.Rectangle;
  private kaijuBar!: Phaser.GameObjects.Rectangle;
  private kaijuLabel!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private radarGfx!: Phaser.GameObjects.Graphics;
  private hudBarWidth = 196;

  constructor() {
    super('TitanesScene');
  }

  create() {
    this.isSoftwareGl = detectSoftwareWebGL();
    const canvas = document.createElement('canvas');
    canvas.id = 'world3d';
    document.querySelector('#game-root')?.prepend(canvas);

    this.world = new THREE.Scene();
    this.world.background = new THREE.Color(0x90cbf0);
    this.world.fog = new THREE.FogExp2(0xb2def5, 0.0034);

    this.camera3d = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.3, 320);
    this.camera3d.position.set(14, 11, 2);

    canvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      this.contextLost = true;
      cancelAnimationFrame(this.rafId);
      clearTimeout(this.rafId);
      this.setStatusBanner('CONTEXTO 3D SUSPENDIDO · RECUPERANDO RENDERIZADO...', 8);
    }, false);

    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.renderer3d.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer3d.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer3d.toneMappingExposure = 1.18;
      this.setQuality(this.qualityMode);
      if (!this.isSoftwareGl) {
        this.renderer3d.compile(this.world, this.camera3d);
      }
      this.clock.getDelta();
      this.renderer3d.render(this.world, this.camera3d);
      this.startRenderLoop();
      this.setStatusBanner('CONTEXTO WEBGL RESTAURADO', 4);
    }, false);

    this.renderer3d = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance'
    });
    this.renderer3d.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer3d.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer3d.toneMappingExposure = 1.18;
    this.renderer3d.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer3d.setSize(innerWidth, innerHeight);
    this.renderer3d.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer3d.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer3d);
    this.world.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.matLib = createMaterialLibrary(this.renderer3d);
    this.setupLighting();
    this.shatterdome = buildShatterdomeWorld(this.world, this.matLib, this.isSoftwareGl);
    this.earthWars = createEarthWarsBuilder(this.world, this.matLib, this.isSoftwareGl);
    this.earthWars.syncItems(this.systems.getEarthWarsBase(), null);
    this.npcBots = buildNpcAndBotsSystem(this.world, this.matLib);
    this.refreshBaseWorld();

    subscribeAuth(async (user) => {
      this.googleUser = user;
      this.updateGoogleUi();
      if (user) {
        try {
          const remoteBase = await loadCloudBaseLayout();
          if (remoteBase && remoteBase.length > 0) {
            this.systems.setEarthWarsBase(remoteBase);
            this.syncEarthWarsVisuals();
          } else {
            this.scheduleCloudSync();
          }
        } catch (err) {
          console.warn('Cloud base load warning:', err);
        }
        if (this.chatOpen && (this.chatChannel === 'global' || this.chatChannel === 'alliance')) {
          this.restartChatSubscription();
        }
      } else {
        this.chatUnsub?.();
        this.chatUnsub = null;
        this.chatMessages = [];
        this.renderChatMessages();
      }
    });

    const lockGeo = new THREE.RingGeometry(3.1, 4.0, 32);
    const lockMat = new THREE.MeshBasicMaterial({
      color: 0xff5e36,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    this.sharedGeo.push(lockGeo);
    this.sharedMat.push(lockMat);
    this.lockRingMesh = new THREE.Mesh(lockGeo, lockMat);
    this.lockRingMesh.rotation.x = -Math.PI / 2;
    this.lockRingMesh.visible = false;
    this.world.add(this.lockRingMesh);

    this.commanderRig = buildCommanderAvatar(this.matLib);
    this.commanderRig.root.position.set(-5.8, 0, 17.5);
    this.world.add(this.commanderRig.root);

    this.controls = new OrbitControls(this.camera3d, canvas);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minPolarAngle = 0.12;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 128;
    this.controls.target.set(0, 4.8, 17);
    this.controls.addEventListener('start', () => {
      this.userOrbiting = true;
      this.presetTransition = 0;
    });

    // Raycast click interaction on 3D NPCs, Builder Bots, Shop 3D, and Facilities
    canvas.addEventListener('pointerdown', (ev) => {
      this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
      musicEngine.unlock();
    });
    canvas.addEventListener('pointerup', (ev) => {
      if (ev.button !== 0) return;
      const moved = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
      if (moved > 7) return;
      this.handleCanvasClick(ev.clientX, ev.clientY);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (this.cameraPreset !== 'build') return;
      const rect = canvas.getBoundingClientRect();
      _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, this.camera3d);
      const cell = this.earthWars.pickGridCell(_raycaster);
      this.ewHoverCell = cell;
      if (cell && (this.ewActiveKind || this.ewMovingId)) {
        const occupied = this.systems.getEarthWarsBase().some(
          it => it.gx === cell[0] && it.gz === cell[1] && it.id !== this.ewMovingId
        );
        const movingItem = this.ewMovingId
          ? this.systems.getEarthWarsBase().find(it => it.id === this.ewMovingId)
          : null;
        const previewKind = (movingItem?.kind || this.ewActiveKind) as EarthWarsStructureKind | null;
        this.earthWars.setGhost(previewKind, cell[0], cell[1], movingItem?.rotSteps ?? this.ewGhostRot, !occupied);
      } else {
        this.earthWars.setGhost(null, 0, 0, 0, false);
      }
    });

    const snap = this.systems.snapshot();
    this.setQuality(snap.audioSettings.quality || 'auto');
    this.rebuildJaeger(snap.selectedJaeger, new THREE.Vector3(0, 0, 18.5));
    this.currentMissionId = snap.unlockedMissions;

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT,F,E,Q,R,T,G,C,V,H,X,J,B,L,K,U,N,O,M,P,Y,TAB,ONE,TWO,THREE,FOUR,FIVE,SIX'
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN
    };
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      musicEngine.unlock();
      if (pointer.rightButtonDown() && this.missionActive && this.cameraPreset !== 'explore') {
        this.performPulse();
      }
    });

    this.buildPhaserHud();
    this.setHudVisible(false);
    this.buildMainMenu();

    if (!this.isSoftwareGl) {
      this.renderer3d.compile(this.world, this.camera3d);
    }
    this.startRenderLoop();

    this.scale.on('resize', (size: Phaser.Structs.Size) => {
      this.camera3d.aspect = size.width / size.height;
      this.camera3d.updateProjectionMatrix();
      this.renderer3d.setSize(size.width, size.height);
      this.layoutPhaserHud(size.width, size.height);
      this.renderer3d.render(this.world, this.camera3d);
    });

    const resetTransientInput = () => {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.guarding = false;
      this.prevGuardDown = false;
      this.input.keyboard?.resetKeys();
    };

    const onVisibilityOrHide = () => {
      resetTransientInput();
      this.systems.flushSave();
      if (!document.hidden && !this.contextLost) {
        this.clock.getDelta();
        this.renderer3d.render(this.world, this.camera3d);
      }
    };
    const onGlobalKeydown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      const inForm = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (ev.key === 'Tab' && this.hudOverlayEl && !inForm && document.body.dataset.state === 'playing') {
        ev.preventDefault();
      }
      if (document.body.dataset.state === 'playing' && !inForm) {
        if (ev.key === 'p' || ev.key === 'P') {
          ev.preventDefault();
          this.toggleKeysModal();
        } else if (ev.key === 'Escape') {
          if (this.keysModalEl && !this.keysModalEl.hidden) {
            ev.preventDefault();
            this.toggleKeysModal(false);
          } else if (!document.querySelector('#titan-panels .tp-window.open') && !document.getElementById('titan-outcome-modal')) {
            ev.preventDefault();
            this.togglePauseModal();
          }
        }
      }
      if (document.body.dataset.state === 'title' && (ev.key === 'Enter' || ev.key === ' ')) {
        if (!inForm && tag !== 'BUTTON') {
          ev.preventDefault();
          (document.getElementById('tm-start') as HTMLButtonElement | null)?.click();
        }
      }
    };
    const onWindowError = (ev: ErrorEvent) => {
      this.systems.recordTitanCoreError('Motor 3D / Runtime', ev.message || 'Error en ejecución', 'error');
    };
    const onUnhandledRejection = (ev: PromiseRejectionEvent) => {
      this.systems.recordTitanCoreError('Red / Promesa', String(ev.reason || 'Fallo asíncrono'), 'warn');
    };
    document.addEventListener('visibilitychange', onVisibilityOrHide);
    window.addEventListener('pagehide', onVisibilityOrHide);
    window.addEventListener('blur', resetTransientInput);
    window.addEventListener('keydown', onGlobalKeydown);
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    platformController.init({
      onReconnect: () => {
        this.systems.flushSave();
        onlineClient.syncPendingState().then((res) => {
          this.setStatusBanner(`CONEXIÓN RESTAURADA · ${res.msg.toUpperCase()}`, 5);
          this.panelHandle?.refreshIfOpen();
        }).catch(() => {});
      },
      onBackRequest: () => {
        const outcome = document.getElementById('titan-outcome-modal');
        if (outcome) {
          outcome.remove();
          document.body.dataset.state = 'playing';
          return true;
        }
        const keysModal = document.getElementById('th-keys-modal');
        if (keysModal && !keysModal.hidden) {
          keysModal.hidden = true;
          return true;
        }
        const iosGuide = document.getElementById('titan-ios-guide');
        if (iosGuide) {
          iosGuide.remove();
          return true;
        }
        const roster = document.getElementById('tm-roster');
        if (roster?.classList.contains('open')) {
          roster.classList.remove('open');
          return true;
        }
        const openPanel = document.querySelector('#titan-panels .tp-window.open');
        if (openPanel) {
          (document.querySelector('#titan-panels .tp-close') as HTMLButtonElement | null)?.click();
          return true;
        }
        const menu = document.getElementById('titan-menu');
        if (menu?.classList.contains('started')) {
          menu.classList.remove('started');
          document.body.dataset.state = 'title';
          this.setHudVisible(false);
          if (this.hudOverlayEl) this.hudOverlayEl.style.display = 'none';
          return true;
        }
        return false;
      },
      onNotify: (msg) => this.setStatusBanner(msg, 5)
    });

    this.events.once('destroy', () => {
      document.removeEventListener('visibilitychange', onVisibilityOrHide);
      window.removeEventListener('pagehide', onVisibilityOrHide);
      window.removeEventListener('blur', resetTransientInput);
      window.removeEventListener('keydown', onGlobalKeydown);
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      this.joyCleanup?.();
      cancelAnimationFrame(this.rafId);
      clearTimeout(this.rafId);
      this.controls.dispose();
      this.commanderRig.dispose();
      this.jaegerRig?.dispose();
      this.clearCombatEntities();
      this.npcBots.dispose();
      this.shatterdome.dispose();
      this.matLib.dispose();
      for (const g of this.sharedGeo) g.dispose();
      for (const m of this.sharedMat) m.dispose();
      this.renderer3d.dispose();
      canvas.remove();
    });
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0x9ad8ff, 0x3b6e42, 1.48);
    this.world.add(this.hemiLight);

    this.keySunLight = new THREE.DirectionalLight(0xfff1d2, 2.85);
    this.keySunLight.position.set(28, 46, -26);
    this.keySunLight.castShadow = !this.isSoftwareGl;
    this.keySunLight.shadow.mapSize.set(1024, 1024);
    this.keySunLight.shadow.camera.near = 2;
    this.keySunLight.shadow.camera.far = 160;
    const d = 56;
    this.keySunLight.shadow.camera.left = -d;
    this.keySunLight.shadow.camera.right = d;
    this.keySunLight.shadow.camera.top = d;
    this.keySunLight.shadow.camera.bottom = -d;
    this.keySunLight.shadow.bias = -0.0005;
    this.keySunLight.shadow.normalBias = 0.02;
    this.world.add(this.keySunLight);

    this.rimLight = new THREE.DirectionalLight(0x88dfff, 0.92);
    this.rimLight.position.set(-28, 22, 32);
    this.world.add(this.rimLight);

    this.renderer3d.toneMappingExposure = 1.16;
    this.spawnPatrolVtols();
  }

  private cycleSkyMood() {
    const order: SkyMood[] = ['day', 'sunset', 'storm'];
    const idx = order.indexOf(this.skyMood);
    this.skyMood = order[(idx + 1) % order.length];
    this.shatterdome.oceanSystem.setSkyMood(this.skyMood);
    this.updateEnvironmentAtmosphere(this.submerged);
    const btn = this.hudOverlayEl?.querySelector('#th-sky');
    if (btn) {
      btn.textContent = this.skyMood === 'day' ? '☀ DÍA' : this.skyMood === 'sunset' ? '◐ ATARDECER' : '⛈ TORMENTA';
    }
    this.setStatusBanner(
      this.skyMood === 'day'
        ? 'CLIMA COSTERO: DÍA DESPEJADO EN EL PACÍFICO'
        : this.skyMood === 'sunset'
          ? 'CLIMA COSTERO: ATARDECER DORADO'
          : 'CLIMA COSTERO: TORMENTA DE BRECHA',
      3
    );
  }

  private spawnPatrolVtols() {
    if (this.vtols.length > 0) return;
    const hullMat = this.matLib.armorPlate(0x2a3a42, 0.45, 0.72);
    const accentMat = this.matLib.armorPlate(0xd99b0a, 0.42, 0.45);
    const glassMat = this.matLib.emissiveGlow(0x52ebff, 1.8);
    const rotorMat = this.matLib.armorPlate(0x161d22, 0.55, 0.45);
    const strobeRed = this.matLib.emissiveGlow(0xff3a2e, 2.6);
    const strobeGreen = this.matLib.emissiveGlow(0x36ff88, 2.4);
    const strobeAmber = this.matLib.emissiveGlow(0xffc933, 2.8);

    const bodyGeo = new THREE.BoxGeometry(1.5, 0.95, 4.2);
    const cockpitGeo = new THREE.BoxGeometry(1.1, 0.65, 1.6);
    const tailGeo = new THREE.BoxGeometry(0.42, 0.48, 3.6);
    const finGeo = new THREE.BoxGeometry(0.18, 1.45, 0.85);
    const wingGeo = new THREE.BoxGeometry(4.4, 0.22, 0.95);
    const podGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.45, 8);
    podGeo.rotateX(Math.PI / 2);
    const skidGeo = new THREE.BoxGeometry(0.14, 0.14, 2.9);
    const strutGeo = new THREE.BoxGeometry(0.1, 0.55, 0.14);
    const bladeGeo = new THREE.BoxGeometry(6.8, 0.08, 0.34);
    const tailBladeGeo = new THREE.BoxGeometry(0.12, 1.55, 0.18);
    const strobeGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const coneGeo = new THREE.ConeGeometry(4.2, 20, 12, 1, true);
    coneGeo.translate(0, -10, 0);
    this.sharedGeo.push(bodyGeo, cockpitGeo, tailGeo, finGeo, wingGeo, podGeo, skidGeo, strutGeo, bladeGeo, tailBladeGeo, strobeGeo, coneGeo);

    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, hullMat);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.2, 2.4), accentMat);
      stripe.position.set(0, 0.15, -0.2);
      const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
      cockpit.position.set(0, 0.02, 2.15);
      const tail = new THREE.Mesh(tailGeo, hullMat);
      tail.position.set(0, 0.22, -3.5);
      const fin = new THREE.Mesh(finGeo, accentMat);
      fin.position.set(0, 0.72, -5.0);
      const wing = new THREE.Mesh(wingGeo, hullMat);
      wing.position.set(0, 0.18, 0.2);
      const podL = new THREE.Mesh(podGeo, rotorMat);
      podL.position.set(-1.95, -0.18, 0.35);
      const podR = new THREE.Mesh(podGeo, rotorMat);
      podR.position.set(1.95, -0.18, 0.35);
      const skidL = new THREE.Mesh(skidGeo, rotorMat);
      skidL.position.set(-0.85, -0.82, 0.1);
      const skidR = new THREE.Mesh(skidGeo, rotorMat);
      skidR.position.set(0.85, -0.82, 0.1);
      for (const sx of [-0.85, 0.85]) {
        for (const sz of [-0.8, 0.9]) {
          const st = new THREE.Mesh(strutGeo, rotorMat);
          st.position.set(sx, -0.55, sz);
          grp.add(st);
        }
      }
      const navL = new THREE.Mesh(strobeGeo, strobeRed);
      navL.position.set(-2.25, 0.2, 0.2);
      const navR = new THREE.Mesh(strobeGeo, strobeGreen);
      navR.position.set(2.25, 0.2, 0.2);
      const strobe = new THREE.Mesh(strobeGeo, strobeAmber);
      strobe.position.set(0, -0.56, 1.5);

      const rotor = new THREE.Group();
      rotor.position.set(0, 0.72, 0.15);
      const b1 = new THREE.Mesh(bladeGeo, rotorMat);
      const b2 = new THREE.Mesh(bladeGeo, rotorMat);
      b2.rotation.y = Math.PI / 2;
      rotor.add(b1, b2);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(0.28, 0.88, -5.12);
      const tb1 = new THREE.Mesh(tailBladeGeo, rotorMat);
      const tb2 = new THREE.Mesh(tailBladeGeo, rotorMat);
      tb2.rotation.x = Math.PI / 2;
      tailRotor.add(tb1, tb2);

      const spotMat = new THREE.MeshBasicMaterial({
        color: 0xaef6ff,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.sharedMat.push(spotMat);
      const spotlight = new THREE.Mesh(coneGeo, spotMat);
      spotlight.position.set(0, -0.5, 1.6);

      grp.add(body, stripe, cockpit, tail, fin, wing, podL, podR, skidL, skidR, navL, navR, strobe, rotor, tailRotor, spotlight);
      this.world.add(grp);
      this.vtols.push({
        group: grp,
        rotor,
        tailRotor,
        spotlight,
        strobe,
        angle: (i * Math.PI * 2) / 3,
        radius: 17 + i * 4.5,
        height: 12.5 + i * 2.2,
        speed: i === 1 ? -0.46 : 0.48 + i * 0.06,
        fireCooldown: 0.25 + i * 0.18
      });
    }
  }

  private setQuality(mode: QualityMode) {
    this.qualityMode = mode;
    const cap = detectDeviceCapabilities(this.isSoftwareGl);
    const effective = mode === 'auto' ? cap.recommendedQuality : mode;
    if (effective === 'eco') {
      this.renderer3d.setPixelRatio(1);
      this.renderer3d.shadowMap.enabled = false;
      this.world.environmentIntensity = 0.72;
      this.camera3d.far = 210;
      this.shatterdome.rainPoints.visible = false;
      this.npcBots.setDensityScale(0.45);
    } else if (effective === 'medium') {
      this.renderer3d.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
      this.renderer3d.shadowMap.enabled = !this.isSoftwareGl;
      this.world.environmentIntensity = 0.88;
      this.camera3d.far = 280;
      this.shatterdome.rainPoints.visible = this.skyMood === 'storm' && !this.isSoftwareGl;
      this.npcBots.setDensityScale(0.75);
    } else {
      this.renderer3d.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer3d.shadowMap.enabled = !this.isSoftwareGl;
      this.world.environmentIntensity = 1.0;
      this.camera3d.far = 360;
      this.shatterdome.rainPoints.visible = this.skyMood === 'storm';
      this.npcBots.setDensityScale(1.0);
    }
    this.camera3d.updateProjectionMatrix();
    this.renderer3d.shadowMap.needsUpdate = true;
  }

  private setStatusBanner(msg: string, holdSeconds = 4.5) {
    this.statusText?.setText(msg);
    this.statusTimeout = holdSeconds;
  }

  private handleCanvasClick(clientX: number, clientY: number) {
    if (!this.hudOverlayEl || document.querySelector('#titan-panels .tp-window.open')) return;
    const rect = this.renderer3d.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera3d);

    if (this.cameraPreset === 'build') {
      if (this.ewMovingId) {
        const cell = this.earthWars.pickGridCell(_raycaster);
        if (cell) {
          const res = this.systems.moveEarthWarsStructure(this.ewMovingId, cell[0], cell[1]);
          this.setStatusBanner(res.msg, 3.5);
          if (res.ok) {
            sfx.playRadioChime();
            this.ewMovingId = null;
            this.earthWars.setGhost(null, 0, 0, 0, false);
            this.syncEarthWarsVisuals();
            this.scheduleCloudSync();
            this.renderEwInspector();
          }
        }
        return;
      }
      if (this.ewActiveKind) {
        const cell = this.earthWars.pickGridCell(_raycaster);
        if (cell && isValidBuildCell(cell[0], cell[1])) {
          const res = this.systems.placeEarthWarsStructure(this.ewActiveKind, cell[0], cell[1], this.ewGhostRot, false);
          this.setStatusBanner(res.msg, 3.5);
          if (res.ok) {
            sfx.playRadioChime();
            this.ewSelectedId = res.item?.id || null;
            this.syncEarthWarsVisuals();
            this.scheduleCloudSync();
            this.renderEwInspector();
            this.renderEwBuildBar();
          }
        }
        return;
      }
      const pickedId = this.earthWars.pickStructureId(_raycaster);
      this.ewSelectedId = pickedId;
      this.syncEarthWarsVisuals();
      this.renderEwInspector();
      if (pickedId) sfx.playRadioChime();
      return;
    }

    const targets = [...this.shatterdome.interactColliders, ...this.npcBots.interactColliders];
    const hits = _raycaster.intersectObjects(targets, false);
    if (!hits.length) return;

    const hitData = hits[0].object.userData;
    if (hitData.shopVendor) {
      sfx.playRadioChime();
      this.setStatusBanner('Intendente Kael Vance: "Bienvenido a la Tienda Militar PPDC. Mira nuestras vitrinas."');
      this.panelHandle?.openPanel('shop', 'store3d');
      return;
    }
    if (hitData.npcId) {
      const def = BASE_NPC_DEFINITIONS.find(n => n.id === hitData.npcId);
      sfx.playRadioChime();
      if (def) {
        this.setStatusBanner(`${def.name} (${def.profession}): "${def.dialogue}"`);
      }
      this.panelHandle?.openPanel('base');
      return;
    }
    if (hitData.botId) {
      sfx.playRadioChime();
      this.setStatusBanner(`Unidad constructora ${String(hitData.botId).toUpperCase()} en línea.`);
      this.panelHandle?.openPanel('build');
      return;
    }
    if (hitData.panel) {
      sfx.playRadioChime();
      this.setStatusBanner(`CONSOLA ACTIVA: ${String(hitData.label || hitData.facilityId).toUpperCase()}`);
      this.panelHandle?.openPanel(String(hitData.panel), hitData.subTab ? String(hitData.subTab) : undefined);
    }
  }

  private startRenderLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer3d.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(cb, 75);
        }
      };
      this.rafId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.contextLost) return;
      if (document.hidden) {
        this.rafId = window.setTimeout(tick, 250);
        return;
      }
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;
      const saveSnap = this.systems.snapshot();

      // Closest active Kaiju position for defense turret tracking
      let nearestPos: THREE.Vector3 | null = null;
      let nearestDist = Infinity;
      const refPos = this.jaegerRig ? this.jaegerRig.root.position : _nearestKaijuVec.set(0, 0, 0);
      for (const k of this.kaijus) {
        if (k.defeated) continue;
        const d = k.rig.root.position.distanceTo(refPos);
        if (d < nearestDist) {
          nearestDist = d;
          nearestPos = k.rig.root.position;
        }
      }

      const jZ = this.jaegerRig ? this.jaegerRig.root.position.z : 19;
      const blastDoorsOpen = this.cameraPreset === 'hangar' || jZ < 13 || this.missionActive || this.cameraPreset === 'explore' || this.cameraPreset === 'coast' || this.cameraPreset === 'heli';
      const elevatorY = this.cameraPreset === 'hangar' && !this.missionActive ? 0.28 : 0.1;
      const activeKaijusCount = this.kaijus.filter(k => !k.defeated).length;

      const nowMs = Date.now();
      const activeConstructionTasks = saveSnap.builderTasks
        .filter(t => t.targetBuilding !== 'jaeger')
        .map(t => ({
          targetBuilding: t.targetBuilding,
          progress: Math.min(1, Math.max(0.02, (nowMs - t.startedAt) / Math.max(1, t.durationMs)))
        }));

      const combatStatsNow = this.systems.combatStats(saveSnap.selectedJaeger);
      const aliveList = this.kaijus.filter(k => !k.defeated);
      const activeKaijuTargets = aliveList.map(k => ({
        pos: k.rig.root.position,
        radius: 3.4
      }));

      this.shatterdome.update(elapsed, dt, {
        blastDoorsOpen,
        elevatorY,
        alertActive: this.missionActive && activeKaijusCount > 0,
        waveLevel: Math.max(1, Math.min(3, Math.ceil(this.currentMissionId / 4))),
        nearestKaijuPos: nearestPos,
        activeKaijus: activeKaijuTargets,
        turretInterval: combatStatsNow.turretInterval,
        onTurretHit: (kIdx, hitPos) => {
          const target = aliveList[kIdx];
          if (!target || target.defeated || this.missionEnded) return;
          const dmg = combatStatsNow.turretDamage;
          this.spawnShockwave(hitPos.x, Math.max(SEA_LEVEL + 0.3, hitPos.y), hitPos.z, 0x5fe8ff, 3.8);
          this.damageKaiju(target, dmg, hitPos, 0.8, true);
        },
        activeBuilderTasks: activeConstructionTasks,
        baseLevel: this.systems.getBaseLevel()
      });

      this.earthWars.update(elapsed, dt, {
        inCombat: this.missionActive && !this.missionEnded && aliveList.length > 0,
        targetPositions: aliveList.map(k => k.rig.root.position),
        onTurretFire: (from, to, kind, level) => {
          const isMissile = kind === 'turret_missile';
          this.spawnBeam(from, to, isMissile ? 0xff9b36 : 0x45e8ff, isMissile ? 0.34 : 0.24, isMissile ? 0.32 : 0.2);
          this.spawnShockwave(to.x, Math.max(SEA_LEVEL + 0.3, to.y - 2.4), to.z, isMissile ? 0xff9b36 : 0x45e8ff, isMissile ? 4.2 : 2.8);
          let bestIdx = -1;
          let bestD = Infinity;
          for (let i = 0; i < aliveList.length; i++) {
            const d = aliveList[i].rig.root.position.distanceToSquared(to);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          }
          if (bestIdx >= 0 && !aliveList[bestIdx].defeated && !this.missionEnded) {
            const dmg = Math.round((isMissile ? 24 : 13) * (1 + (level - 1) * 0.3));
            this.damageKaiju(aliveList[bestIdx], dmg, to, isMissile ? 0.7 : 0.3, true);
          }
        }
      });

      // Repair bay passive healing during combat
      if (this.missionActive && !this.missionEnded && this.hp > 0 && this.hp < this.maxHp) {
        const ewB = this.systems.getEarthWarsBonuses();
        if (ewB.healPerSec > 0) {
          this.ewRepairAccum += ewB.healPerSec * dt;
          if (this.ewRepairAccum >= 1) {
            const gain = Math.floor(this.ewRepairAccum);
            this.ewRepairAccum -= gain;
            this.hp = Math.min(this.maxHp, this.hp + gain);
          }
        }
      }

      this.npcBots.update(
        elapsed,
        dt,
        saveSnap.npcAssignments,
        this.shatterdome.buildingPositions,
        saveSnap.builderTasks,
        this.shatterdome.obstacles,
        this.missionActive && activeKaijusCount > 0,
        this.systems.getUnlockedBotIds()
      );

      this.updateCamera3d(dt, elapsed);
      this.updateShockwaves(dt);
      this.updateCombatFx(dt, elapsed);
      this.controls.update();

      // Update ocean/underwater optical mode
      this.shatterdome.oceanSystem.setUnderwaterMode(
        this.submerged && this.cameraPreset !== 'explore',
        this.camera3d.position
      );

      this.renderer3d.render(this.world, this.camera3d);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  private refreshBaseWorld() {
    const snap = this.systems.snapshot();
    const activeTargets = snap.builderTasks.map(t => t.targetBuilding);
    this.shatterdome.refreshBuildings(snap.buildings, this.systems.getBaseLevel(), activeTargets);
    this.shatterdome.syncDynamicStructures(snap.dynamicStructures || []);
    this.npcBots?.syncDynamicCrew(snap.dynamicCrew || []);
  }

  private rebuildJaeger(id: JaegerId, atPos?: THREE.Vector3, modularOverride?: JaegerModularVisual3d | null) {
    if (modularOverride !== undefined) {
      this.previewModularJaeger = modularOverride;
    } else {
      this.previewModularJaeger = null;
    }
    const snap = this.systems.snapshot();
    const prevPos = atPos ?? (this.jaegerRig ? this.jaegerRig.root.position.clone() : new THREE.Vector3(0, 0, 18.5));
    const prevRotY = this.jaegerRig ? this.jaegerRig.root.rotation.y : Math.PI;
    const finish = snap.activeJaegerFinish;
    if (this.jaegerRig) {
      this.world.remove(this.jaegerRig.root);
      this.jaegerRig.dispose();
    }
    const customBlue = this.systems.getActiveCustomJaeger();
    const modularSpec: Partial<JaegerModularVisual3d> | undefined = this.previewModularJaeger
      ? this.previewModularJaeger
      : customBlue
        ? {
            chassis: customBlue.chassis,
            headStyle: customBlue.headStyle || 'visor',
            torsoStyle: customBlue.torsoStyle || 'turbine',
            armStyle: customBlue.armStyle || 'balanced',
            legStyle: customBlue.legStyle || 'standard',
            primaryColor: customBlue.primaryColor,
            accentColor: customBlue.accentColor
          }
        : undefined;

    const buildChassis = modularSpec?.chassis || id;
    this.jaegerRig = buildArticulatedJaeger(buildChassis, this.matLib, !this.isSoftwareGl, finish, modularSpec);
    this.jaegerRig.applyModules(snap.jaegerModules[id]);
    if (modularSpec?.primaryColor || modularSpec?.accentColor) {
      this.jaegerRig.setCustomColors(modularSpec.primaryColor, modularSpec.accentColor);
    }
    prevPos.y = Math.max(prevPos.y, getGroundHeightAt(prevPos.x, prevPos.z));
    this.jaegerRig.root.position.copy(prevPos);
    this.jaegerRig.root.rotation.y = prevRotY;
    this.world.add(this.jaegerRig.root);

    const stats = this.systems.combatStats(id);
    this.jaegerRig.root.scale.setScalar(stats.visualScale);
    this.maxHp = stats.maxArmor;
    this.hp = Math.min(this.maxHp, this.missionActive ? this.hp : this.maxHp);
    this.maxEnergy = stats.maxEnergy;
    this.energy = Math.min(this.maxEnergy, this.missionActive ? this.energy : this.maxEnergy);
    this.attackPower = stats.attackDamage;
    this.pulsePower = stats.pulseDamage;
    this.moveSpeed = stats.moveSpeed;
    this.energyRegen = stats.energyRegen;
  }

  private setCameraPreset(mode: CameraPreset, snap = false) {
    const prev = this.cameraPreset;
    this.cameraPreset = mode;
    this.userOrbiting = false;
    this.presetTransition = snap ? 0 : 1.0;

    if (mode === 'explore') {
      this.submerged = false;
      this.updateEnvironmentAtmosphere(false);
      // Place Commander on the illuminated main plaza facing Tienda Militar PPDC 3D when entering from Hangar/Combat
      if (prev !== 'explore' && this.commanderRig.root.position.distanceTo(new THREE.Vector3(-5.8, 0, 17.5)) < 2.4) {
        this.commanderRig.root.position.set(-6.5, 0, 2.5);
        this.commanderRig.root.rotation.y = -Math.PI * 0.58;
      }
      this.controls.minDistance = 3.0;
      this.controls.maxDistance = 42;
      this.controls.maxPolarAngle = Math.PI * 0.485;
      if (!musicEngine.getState().hasCustomTrack) musicEngine.setTrack('explore');
      this.subText?.setText('MODO EXPLORACIÓN BASE 3D · CAMINA POR EL SHATTERDOME Y LA TIENDA [WASD / E]');
    } else {
      this.controls.minDistance = 8;
      this.controls.maxDistance = 125;
      this.controls.maxPolarAngle = Math.PI * 0.49;
      if (mode === 'hangar') {
        this.submerged = false;
        this.updateEnvironmentAtmosphere(false);
        if (this.jaegerRig) {
          this.jaegerRig.root.position.set(0, 0.25, 18.5);
          this.jaegerRig.root.rotation.y = Math.PI;
        }
        this.commanderRig.root.position.set(-5.8, 0, 17.5);
        this.commanderRig.root.rotation.y = Math.PI * 0.25;
        if (!musicEngine.getState().hasCustomTrack) musicEngine.setTrack('main');
        this.subText?.setText('BAHÍA DE HANGAR 01 · INSPECCIÓN DE UNIDADES JAEGER');
      } else if (mode === 'coast') {
        if (!musicEngine.getState().hasCustomTrack && this.missionActive) musicEngine.setTrack('combat');
        this.subText?.setText('VISTA TÁCTICA COSTERA · BASES, PUERTO Y BRECHA DEL PACÍFICO');
      } else if (mode === 'heli') {
        this.submerged = false;
        this.updateEnvironmentAtmosphere(false);
        this.controls.minDistance = 4;
        this.controls.maxDistance = 85;
        this.controls.maxPolarAngle = Math.PI * 0.49;
        if (!musicEngine.getState().hasCustomTrack && this.missionActive) musicEngine.setTrack('combat');
        this.subText?.setText('VISIÓN VTOL-01 · [U] FUEGO · [1] JAEGER');
      } else if (mode === 'build') {
        this.submerged = false;
        this.updateEnvironmentAtmosphere(false);
        this.controls.minDistance = 24;
        this.controls.maxDistance = 135;
        this.controls.maxPolarAngle = Math.PI * 0.44;
        this.subText?.setText('MODO CONSTRUIR 3D · ELIGE ESTRUCTURA Y HAZ CLIC EN LA CUADRÍCULA [R ROTAR · Y SALIR]');
      } else {
        if (this.jaegerRig && this.jaegerRig.root.position.z > 6) {
          this.jaegerRig.root.position.set(0, 0, -6);
          this.jaegerRig.root.rotation.y = Math.PI;
        }
        if (!musicEngine.getState().hasCustomTrack && this.missionActive) musicEngine.setTrack('combat');
        const scen = getMissionScenario(this.currentMissionId);
        const mMeta = getMissionDefinition(this.currentMissionId);
        this.subText?.setText(`${mMeta.sector} · AMENAZA: ${scen.kaijuName.toUpperCase()} (CLASE ${scen.tier})`);
      }
    }

    if (snap && this.jaegerRig) {
      const jPos = this.jaegerRig.root.position;
      const cPos = this.commanderRig.root.position;
      const prevDamp = this.controls.enableDamping;
      this.controls.enableDamping = false;
      if (mode === 'hangar') {
        this.controls.target.set(0, 4.8, 18.5);
        this.camera3d.position.set(6.4, 6.4, 5.6);
      } else if (mode === 'coast') {
        this.controls.target.set(0, 0, -22);
        this.camera3d.position.set(56, 36, -4);
      } else if (mode === 'heli') {
        const tgt = this.getLockedKaiju()?.rig.root.position || this.kaijus.find(k => !k.defeated)?.rig.root.position || jPos;
        const lead = this.vtols[0];
        this.controls.target.set(tgt.x, tgt.y + 4.0, tgt.z);
        if (lead) {
          this.camera3d.position.set(lead.group.position.x, lead.group.position.y + 2.2, lead.group.position.z);
        } else {
          this.camera3d.position.set(tgt.x + 22, 18, tgt.z + 22);
        }
      } else if (mode === 'build') {
        this.controls.target.set(0, 0, 12);
        this.camera3d.position.set(22, 64, 72);
      } else if (mode === 'explore') {
        this.controls.target.set(cPos.x - 1.2, 1.65, cPos.z - 0.5);
        this.camera3d.position.set(cPos.x + 5.2, 3.6, cPos.z + 5.4);
      } else {
        this.controls.target.set(jPos.x, jPos.y + 4.0, jPos.z - 4.0);
        this.camera3d.position.set(jPos.x - 13.5, Math.max(4.0, jPos.y + 11.5), jPos.z + 10.5);
      }
      this.camera3d.lookAt(this.controls.target);
      this.controls.update();
      this.controls.enableDamping = prevDamp;
      this.renderer3d.render(this.world, this.camera3d);
    }

    document.querySelectorAll('.th-cam-bar button[data-cam]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cam') === mode);
    });
    if (this.heliHudEl) {
      this.heliHudEl.classList.toggle('visible', mode === 'heli');
    }
    this.hudOverlayEl?.querySelector('#th-heli-cam')?.classList.toggle('active', mode === 'heli');
    const isBuild = mode === 'build';
    this.earthWars?.setBuildMode(isBuild);
    document.body.classList.toggle('build-mode', isBuild);
    if (this.ewBuildBarEl) {
      this.ewBuildBarEl.hidden = !isBuild;
      if (isBuild) this.renderEwBuildBar();
    }
    if (this.ewInspectorEl) {
      if (!isBuild) {
        this.ewInspectorEl.hidden = true;
        this.ewMovingId = null;
        this.ewActiveKind = null;
      } else {
        this.renderEwInspector();
      }
    }
    this.updateDiveButtonUi();
  }

  private updateDiveButtonUi() {
    const diveBtn = this.hudOverlayEl?.querySelector('#th-dive');
    if (!diveBtn) return;
    diveBtn.classList.toggle('active', this.submerged);
    diveBtn.textContent = this.submerged ? '⬆ EMERGER (C)' : '⬇ SUMERGIR (C)';
  }

  private toggleDive() {
    if (this.cameraPreset === 'explore') {
      this.setStatusBanner('Cambia a modo Piloto Jaeger (1) y entra al océano para sumergirte.');
      return;
    }
    if (!this.jaegerRig) return;
    const jPos = this.jaegerRig.root.position;
    const groundY = getGroundHeightAt(jPos.x, jPos.z);
    if (!this.submerged && groundY >= SEA_LEVEL - 1.2) {
      // Auto-guide message if still on deck
      this.setStatusBanner('Avanza por la rampa hacia aguas profundas (z < -26) para activar inmersión.');
      return;
    }
    this.submerged = !this.submerged;
    this.updateEnvironmentAtmosphere(this.submerged);
    this.updateDiveButtonUi();
    if (this.submerged) {
      sfx.playSonarPing();
      this.setStatusBanner('MODO SUBMARINO ACTIVO · PROPULSORES HIDRÁULICOS Y SONAR EN LÍNEA');
    } else {
      sfx.playSplash(1.2);
      this.setStatusBanner('EMERGENCIA SUPERFICIAL COMPLETADA');
    }
  }

  private updateEnvironmentAtmosphere(isSubmerged: boolean) {
    if (isSubmerged) {
      (this.world.background as THREE.Color).setHex(0x041a29);
      (this.world.fog as THREE.FogExp2).color.setHex(0x041d2e);
      (this.world.fog as THREE.FogExp2).density = 0.017;
      if (this.hemiLight) { this.hemiLight.color.setHex(0x4cb8d8); this.hemiLight.intensity = 0.9; }
      if (this.keySunLight) { this.keySunLight.color.setHex(0x6bdcff); this.keySunLight.intensity = 1.1; }
      this.shatterdome.rainPoints.visible = false;
      return;
    }
    if (this.skyMood === 'sunset') {
      (this.world.background as THREE.Color).setHex(0xe89e64);
      (this.world.fog as THREE.FogExp2).color.setHex(0xdfa072);
      (this.world.fog as THREE.FogExp2).density = 0.0038;
      if (this.hemiLight) { this.hemiLight.color.setHex(0xffbe88); this.hemiLight.groundColor.setHex(0x2d3a46); this.hemiLight.intensity = 1.25; }
      if (this.keySunLight) { this.keySunLight.color.setHex(0xffb45c); this.keySunLight.intensity = 2.65; this.keySunLight.position.set(38, 18, -32); }
      if (this.rimLight) { this.rimLight.color.setHex(0x5ea8ff); this.rimLight.intensity = 1.15; }
      this.shatterdome.rainPoints.visible = false;
    } else if (this.skyMood === 'storm') {
      (this.world.background as THREE.Color).setHex(0x162d3e);
      (this.world.fog as THREE.FogExp2).color.setHex(0x193446);
      (this.world.fog as THREE.FogExp2).density = 0.0068;
      if (this.hemiLight) { this.hemiLight.color.setHex(0x7cb8d8); this.hemiLight.groundColor.setHex(0x0b151e); this.hemiLight.intensity = 1.18; }
      if (this.keySunLight) { this.keySunLight.color.setHex(0xc8e4f5); this.keySunLight.intensity = 1.85; this.keySunLight.position.set(-24, 38, 28); }
      if (this.rimLight) { this.rimLight.color.setHex(0xff8438); this.rimLight.intensity = 1.3; }
      this.shatterdome.rainPoints.visible = true;
    } else {
      (this.world.background as THREE.Color).setHex(0x90cbf0);
      (this.world.fog as THREE.FogExp2).color.setHex(0xb2def5);
      (this.world.fog as THREE.FogExp2).density = 0.0034;
      if (this.hemiLight) { this.hemiLight.color.setHex(0x9ad8ff); this.hemiLight.groundColor.setHex(0x3b6e42); this.hemiLight.intensity = 1.48; }
      if (this.keySunLight) { this.keySunLight.color.setHex(0xfff1d2); this.keySunLight.intensity = 2.85; this.keySunLight.position.set(28, 46, -26); }
      if (this.rimLight) { this.rimLight.color.setHex(0x88dfff); this.rimLight.intensity = 0.92; }
      this.shatterdome.rainPoints.visible = false;
    }
  }

  private updateCamera3d(dt: number, elapsed: number) {
    if (!this.jaegerRig) return;
    const jPos = this.jaegerRig.root.position;
    const cPos = this.commanderRig.root.position;

    if (this.cameraPreset === 'hangar') {
      _targetGoal.set(0, 4.8, 18.5);
      if (this.hangarSpin && !this.userOrbiting) {
        const angle = Math.sin(elapsed * 0.28) * 0.42;
        _camGoal.set(Math.sin(angle) * 9.0, 6.4, 18.5 - Math.cos(angle) * 12.8);
        this.controls.target.lerp(_targetGoal, 1 - Math.exp(-6.0 * dt));
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-3.5 * dt));
      } else if (!this.userOrbiting || this.presetTransition > 0) {
        _camGoal.set(6.4, 6.4, 5.6);
        this.controls.target.lerp(_targetGoal, 1 - Math.exp(-7.0 * dt));
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-6.5 * dt));
        if (this.camera3d.position.distanceTo(_camGoal) < 0.45) this.presetTransition = 0;
      }
    } else if (this.cameraPreset === 'coast') {
      _targetGoal.set(0, 0, -22);
      _camGoal.set(56, 36, -4);
      if (!this.userOrbiting && this.presetTransition > 0) {
        this.controls.target.lerp(_targetGoal, 1 - Math.exp(-6.5 * dt));
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-6.0 * dt));
        if (this.camera3d.position.distanceTo(_camGoal) < 0.7) this.presetTransition = 0;
      }
    } else if (this.cameraPreset === 'build') {
      _targetGoal.set(0, 0, 12);
      _camGoal.set(22, 64, 72);
      if (!this.userOrbiting && this.presetTransition > 0) {
        this.controls.target.lerp(_targetGoal, 1 - Math.exp(-6.5 * dt));
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-6.0 * dt));
        if (this.camera3d.position.distanceTo(_camGoal) < 0.9) this.presetTransition = 0;
      }
    } else if (this.cameraPreset === 'heli') {
      const lead = this.vtols[0];
      const activeTgt = this.getLockedKaiju()?.rig.root.position || this.kaijus.find(k => !k.defeated)?.rig.root.position || jPos;
      _targetGoal.set(
        THREE.MathUtils.lerp(jPos.x, activeTgt.x, 0.65),
        Math.max(2.0, activeTgt.y + 3.8),
        THREE.MathUtils.lerp(jPos.z, activeTgt.z, 0.65)
      );
      this.controls.target.lerp(_targetGoal, 1 - Math.exp(-6.5 * dt));
      if (lead && !this.userOrbiting) {
        _camForward.copy(lead.group.position).sub(_targetGoal).normalize();
        _camGoal.copy(lead.group.position).addScaledVector(_camForward, 10.2);
        _camGoal.y = Math.max(SEA_LEVEL + 9.0, lead.group.position.y + 4.2);
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-6.0 * dt));
      }
    } else if (this.cameraPreset === 'explore') {
      _targetGoal.set(cPos.x - 1.2, 1.65, cPos.z - 0.5);
      const prevTarget = _lookAtPos.copy(this.controls.target);
      this.controls.target.lerp(_targetGoal, 1 - Math.exp(-10.0 * dt));
      if (this.presetTransition > 0) {
        _camGoal.set(cPos.x + 5.2, 3.6, cPos.z + 5.4);
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-7.0 * dt));
        if (this.camera3d.position.distanceTo(_camGoal) < 0.45) this.presetTransition = 0;
      } else {
        _deltaMove.subVectors(this.controls.target, prevTarget);
        this.camera3d.position.add(_deltaMove);
      }
    } else {
      // 'combat' follow mode (coastal, surf & underwater)
      _targetGoal.set(jPos.x, jPos.y + 4.0, jPos.z - 2.5);
      const locked = this.getLockedKaiju();
      if (locked && !this.userOrbiting) {
        _targetGoal.x = THREE.MathUtils.lerp(_targetGoal.x, locked.rig.root.position.x, 0.16);
        _targetGoal.z = THREE.MathUtils.lerp(_targetGoal.z, locked.rig.root.position.z, 0.14);
      }
      const prevTarget = _lookAtPos.copy(this.controls.target);
      this.controls.target.lerp(_targetGoal, 1 - Math.exp(-8.0 * dt));
      if (this.presetTransition > 0) {
        _camGoal.set(jPos.x - 13.5, Math.max(3.0, jPos.y + 11.5), jPos.z + 10.5);
        this.camera3d.position.lerp(_camGoal, 1 - Math.exp(-6.5 * dt));
        if (this.camera3d.position.distanceTo(_camGoal) < 0.5) this.presetTransition = 0;
      } else {
        _deltaMove.subVectors(this.controls.target, prevTarget);
        this.camera3d.position.add(_deltaMove);
        const camGround = getGroundHeightAt(this.camera3d.position.x, this.camera3d.position.z);
        if (this.camera3d.position.y < camGround + 1.4) {
          this.camera3d.position.y = camGround + 1.4;
        }
      }
    }

    const desiredFov = this.cameraPreset === 'combat' && (this.sprintActive || this.dashTimer > 0) ? 57 : 52;
    if (Math.abs(this.camera3d.fov - desiredFov) > 0.08) {
      this.camera3d.fov = THREE.MathUtils.lerp(this.camera3d.fov, desiredFov, Math.min(1, dt * 8));
      this.camera3d.updateProjectionMatrix();
    }

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
      const shake = this.trauma * this.trauma * 0.65;
      this.camera3d.position.x += (Math.random() - 0.5) * shake;
      this.camera3d.position.y += (Math.random() - 0.5) * shake * 0.7;
    }
  }

  private buildMainMenu() {
    document.body.dataset.state = 'title';
    const menu = document.createElement('section');
    menu.id = 'titan-menu';
    menu.innerHTML = `
      <header><b>PPDC // DEFENSE NETWORK</b><span>● ALERTA COSTERA</span><div class="menu-header-right"><button type="button" id="tm-google-btn" class="th-google-pill">G ENTRAR CON GOOGLE</button><div class="menu-rank">SHATTERDOME · PROTOCOLO 2047</div></div></header>
      <main>
        <div class="menu-copy">
          <small>OPERACIÓN · TITANES DEL ABISMO</small>
          <h1>EL PACÍFICO<br><em>NO CAERÁ.</em></h1>
          <p>El Shatterdome está en línea. Explora la base a pie, entra en la Tienda Militar 3D, refuerza defensas y combate en la costa y el océano abisal.</p>
          <div class="mission-card">
            <small id="tm-mission-sector">▰ MISIÓN ACTIVA · SECTOR 07</small>
            <b id="tm-mission-title">DEFENSA DE LA COSTA</b>
            <span id="tm-mission-desc">OBJETIVO: interceptar a Bruma Abismal en el muro costero.</span>
            <div id="tm-resources" class="resource-strip"></div>
            <div class="mission-progress"><i></i></div>
            <label><span>AMENAZA DETECTADA</span><b id="tm-mission-tier">CLASE I</b></label>
          </div>
          <div class="tm-cta-row">
            <button id="tm-explore-start">◈ ENTRAR A LA BASE 3D (NV.${this.systems.getBaseLevel()})</button>
            <button id="tm-start" data-start="true">▶ DESPLEGAR EN LA COSTA</button>
            <button id="tm-hangar">▣ HANGAR / JAEGERS</button>
            <button id="tm-upgrade">⬆ MEJORAR BLINDAJE</button>
          </div>
          <div class="tm-audio-strip">
            <button type="button" id="tm-music">♪ BANDA SONORA</button>
            <label class="tm-audio-label">♫ CARGAR MP3<input id="tp-unused-stub" type="hidden"><input id="tm-mp3-input" type="file" accept="audio/*"></label>
            <label class="tm-vol-wrap">VOL <input id="tm-vol" type="range" min="0" max="100" value="58" aria-label="Volumen de banda sonora"></label>
            <button type="button" id="tm-pwa-install" class="tm-install-btn">⬇ INSTALAR APP</button>
          </div>
          <small id="tm-system-notice">${this.systems.offlineReport}</small>
          <footer><span>BASE<b>SHATTERDOME · NV.${this.systems.getBaseLevel()}</b></span><span>ESTADO<b>● SISTEMAS EN LÍNEA</b></span></footer>
        </div>
        <div class="tm-mech"><label id="tm-mech-label">JAEGER // GIPSY-CLASS<small>UNIDAD ACTIVA · MARK-III</small></label></div>
      </main>
      <div class="tm-bottom">PPDC · PAN-PACIFIC DEFENSE CORPS <span>ARRASTRA PARA ROTAR EL HANGAR 3D</span></div>
      <aside id="tm-roster">
        <div class="roster-window">
          <button id="tm-close">×</button>
          <small>HANGAR / SELECCIÓN DE UNIDADES</small>
          <h2>ESCUADRÓN JAEGER</h2>
          <p>Cada Jaeger cuenta con armadura, armamento y silueta articulada propia en la escena 3D.</p>
          <div class="roster-cards">
            <article data-id="gipsy"><img class="roster-art" src="./assets/jaeger-gipsy.svg" alt="Jaeger Gipsy-Class"><span class="unit-icon">01</span><b>GIPSY-CLASS</b><small>Equilibrado · Mark III</small><div class="unit-bars"><label>ARMADURA <i><b style="width:74%"></b></i></label><label>ENERGÍA <i><b style="width:72%"></b></i></label><label>AGILIDAD <i><b style="width:64%"></b></i></label></div></article>
            <article data-id="striker"><img class="roster-art" src="./assets/jaeger-striker.svg" alt="Jaeger Striker-Class"><span class="unit-icon">02</span><b>STRIKER-CLASS</b><small>Rápido · Mark V (2 misiones)</small><div class="unit-bars"><label>ARMADURA <i><b style="width:68%"></b></i></label><label>ENERGÍA <i><b style="width:88%"></b></i></label><label>AGILIDAD <i><b style="width:94%"></b></i></label></div></article>
            <article data-id="sentinel"><img class="roster-art" src="./assets/jaeger-sentinel.svg" alt="Jaeger Centinela-IV"><span class="unit-icon">03</span><b>CENTINELA-IV</b><small>Bastión · Mark IV (3 misiones)</small><div class="unit-bars"><label>ARMADURA <i><b style="width:86%"></b></i></label><label>ENERGÍA <i><b style="width:84%"></b></i></label><label>AGILIDAD <i><b style="width:62%"></b></i></label></div></article>
            <article data-id="cherno"><img class="roster-art" src="./assets/jaeger-cherno.svg" alt="Jaeger Cherno-Class"><span class="unit-icon">04</span><b>CHERNO-CLASS</b><small>Pesado · Mark I (4 misiones)</small><div class="unit-bars"><label>ARMADURA <i><b style="width:96%"></b></i></label><label>ENERGÍA <i><b style="width:78%"></b></i></label><label>AGILIDAD <i><b style="width:48%"></b></i></label></div></article>
          </div>
          <button id="tm-select">CONFIRMAR Y VER EN HANGAR</button>
        </div>
      </aside>`;
    document.body.appendChild(menu);

    menu.querySelector('#tm-google-btn')?.addEventListener('click', () => {
      void this.handleGoogleAuthClick();
    });
    this.updateGoogleUi();

    const musicBtn = menu.querySelector('#tm-music');
    const volSlider = menu.querySelector('#tm-vol') as HTMLInputElement | null;
    musicEngine.subscribe(st => {
      if (musicBtn) {
        musicBtn.textContent = st.playing && !st.muted
          ? (st.track === 'custom' && st.customTrackName ? `♪ SONANDO: ${st.customTrackName.slice(0, 14)}` : '♪ MÚSICA ACTIVA')
          : '♪ BANDA SONORA';
      }
      if (volSlider) {
        volSlider.value = String(Math.round(st.volume * 100));
      }
    });

    musicBtn?.addEventListener('click', () => {
      musicEngine.togglePlay();
    });
    volSlider?.addEventListener('input', () => {
      musicEngine.setVolume(Number(volSlider.value) / 100);
    });

    menu.querySelector('#tm-mp3-input')?.addEventListener('change', async (ev) => {
      const input = ev.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      await musicEngine.loadCustomFile(file);
      const notice = menu.querySelector('#tm-system-notice');
      if (notice) notice.textContent = `PISTA PERSONALIZADA ACTIVA: ${file.name}`;
    });

    const installBtn = menu.querySelector('#tm-pwa-install') as HTMLButtonElement | null;
    platformController.subscribe((pwa) => {
      if (!installBtn) return;
      if (pwa.updateReady) {
        installBtn.hidden = false;
        installBtn.textContent = '↻ ACTUALIZAR APP';
      } else if (pwa.isInstalled) {
        installBtn.hidden = true;
      } else {
        installBtn.hidden = false;
        installBtn.textContent = pwa.isIOS ? '⬇ INSTALAR EN IOS' : '⬇ INSTALAR APP';
      }
    });
    installBtn?.addEventListener('click', async () => {
      const st = platformController.getState();
      if (st.updateReady) {
        await platformController.applyUpdate();
        return;
      }
      const res = await platformController.triggerInstall();
      const notice = menu.querySelector('#tm-system-notice');
      if (notice && res === 'installed') {
        notice.textContent = 'TITANES DEL ABISMO INSTALADO COMO APLICACIÓN INDEPENDIENTE';
      }
    });

    const refreshMenuState = () => {
      const s = this.systems.snapshot();
      const prog = this.systems.campaignProgress();
      const mInfo = getMissionDefinition(s.unlockedMissions);
      const scen = getMissionScenario(mInfo.id);

      const sec = menu.querySelector('#tm-mission-sector');
      const tit = menu.querySelector('#tm-mission-title');
      const desc = menu.querySelector('#tm-mission-desc');
      const tier = menu.querySelector('#tm-mission-tier');
      if (sec) sec.textContent = `▰ ${mInfo.sector} · NIVEL ${mInfo.id} (1→∞)`;
      if (tit) tit.textContent = mInfo.name;
      if (desc) desc.textContent = `${mInfo.description} (${scen.waveCount}x ${scen.kaijuName})`;
      if (tier) tier.textContent = `CLASE ${scen.tier}${scen.isBoss ? ' · JEFE' : ''}`;

      const res = menu.querySelector('#tm-resources');
      if (res) {
        res.innerHTML = `<span>▰ ALEACIÓN <b>${s.resources.alloy}</b></span><span>◈ ENERGÍA <b>${s.resources.energy}</b></span><span>⌖ DATOS <b>${s.resources.research}</b></span>`;
      }

      const mechLabel = menu.querySelector('#tm-mech-label');
      if (mechLabel) {
        const j = JAEGERS[s.selectedJaeger];
        mechLabel.innerHTML = `JAEGER // ${j.label}<small>${j.role}</small>`;
      }

      menu.querySelectorAll('.roster-cards article').forEach(card => {
        const id = card.getAttribute('data-id') as JaegerId;
        const unlocked = prog.unlockedJaegers.includes(id);
        card.classList.toggle('locked', !unlocked);
        card.classList.toggle('selected', s.selectedJaeger === id);
      });
    };

    refreshMenuState();

    const enterExperience = (exploreMode: boolean) => {
      sfx.playDeploy();
      if (!musicEngine.getState().hasCustomTrack) {
        musicEngine.setTrack(exploreMode ? 'explore' : 'combat');
      }
      if (!musicEngine.getState().playing) musicEngine.play();
      menu.classList.add('started');
      document.body.dataset.state = 'playing';
      this.setHudVisible(true);
      if (this.hudOverlayEl) this.hudOverlayEl.style.display = '';
      this.mountTacticalOverlay();
      this.panelHandle = mountGamePanels(this.systems, {
        onJaegerSelected: id => {
          this.rebuildJaeger(id);
          refreshMenuState();
        },
        onJaegerFinishChanged: (finish: JaegerFinishId) => {
          this.jaegerRig?.setFinish(finish);
          this.setStatusBanner(`ACABADO DE BLINDAJE EQUIPADO: ${finish.toUpperCase()}`);
        },
        onBuildingUpgraded: () => {
          this.refreshBaseWorld();
          this.rebuildJaeger(this.systems.snapshot().selectedJaeger);
        },
        onMissionDeploy: missionId => this.deployMission(missionId),
        onUseItem: item => this.useInventoryItem(item),
        onCameraPreset: mode => this.setCameraPreset(mode, true),
        onToggleHangarSpin: () => {
          this.hangarSpin = !this.hangarSpin;
          return this.hangarSpin;
        },
        onQualityChange: q => {
          this.setQuality(q);
          this.setStatusBanner(`CALIDAD GRÁFICA AJUSTADA: ${q.toUpperCase()}`);
        },
        onSpawnCustomKaiju: blueprint => this.spawnCustomKaijuEncounter(blueprint),
        onPreviewModularJaeger: (modular) => {
          this.setCameraPreset('hangar', true);
          this.rebuildJaeger(this.systems.snapshot().selectedJaeger, undefined, modular);
          this.setStatusBanner(`VISTA PREVIA 3D: CHASIS ${modular.chassis.toUpperCase()} (${modular.headStyle}/${modular.torsoStyle})`, 4);
        },
        onDeployCustomMission: mission => this.deployCustomMission(mission),
        onDeployWaveDefense: () => this.deployWaveDefense(),
        onDirectorUpdated: (healNow = false) => {
          this.refreshBaseWorld();
          this.rebuildJaeger(this.systems.snapshot().selectedJaeger);
          if (healNow) {
            this.hp = this.maxHp;
            this.energy = this.maxEnergy;
          }
          this.refreshHudCounts();
        },
        onBuildRecommendedStructure: (kind) => {
          const res = this.systems.placeRecommendedEarthWarsStructure(kind);
          this.setStatusBanner(res.msg, 5);
          if (res.ok) {
            sfx.playRadioChime();
            this.ewSelectedId = res.item?.id || null;
            this.syncEarthWarsVisuals();
            this.scheduleCloudSync();
            this.renderEwInspector();
          }
        }
      });

      this.deployMission(this.systems.snapshot().unlockedMissions);
      if (exploreMode) {
        this.commanderRig.root.position.set(-6.5, 0, 2.5);
        this.commanderRig.root.rotation.y = -Math.PI * 0.58;
        this.setCameraPreset('explore', true);
        const offlineNote = this.systems.offlineReport ? `${this.systems.offlineReport} · ` : '';
        this.setStatusBanner(`${offlineNote}EXPLORACIÓN LIBRE DEL SHATTERDOME · ACÉRCATE A NPCs, BOTS O LA TIENDA MILITAR 3D`, 7);
      } else if (this.systems.offlineReport) {
        this.setStatusBanner(this.systems.offlineReport, 7);
      }
    };

    menu.querySelector('#tm-start')?.addEventListener('click', () => enterExperience(false));
    menu.querySelector('#tm-explore-start')?.addEventListener('click', () => enterExperience(true));

    if (new URLSearchParams(window.location.search).get('autostart') === '1') {
      queueMicrotask(() => enterExperience(false));
    }

    menu.querySelector('#tm-hangar')?.addEventListener('click', () => {
      refreshMenuState();
      menu.querySelector('#tm-roster')?.classList.add('open');
    });
    menu.querySelector('#tm-close')?.addEventListener('click', () => menu.querySelector('#tm-roster')?.classList.remove('open'));
    menu.querySelector('#tm-select')?.addEventListener('click', () => menu.querySelector('#tm-roster')?.classList.remove('open'));

    menu.querySelector('#tm-upgrade')?.addEventListener('click', () => {
      const result = this.systems.upgrade('defense');
      const notice = menu.querySelector('#tm-system-notice');
      if (notice) notice.textContent = result.ok ? `BLINDAJE MEJORADO · NIVEL ${result.level}` : 'RECURSOS INSUFICIENTES';
      if (result.ok) this.rebuildJaeger(this.systems.snapshot().selectedJaeger);
      refreshMenuState();
    });

    menu.querySelectorAll('.roster-cards article').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-id') as JaegerId;
        if (!id) return;
        const notice = menu.querySelector('#tm-system-notice');
        if (!this.systems.setJaeger(id)) {
          if (notice) notice.textContent = 'UNIDAD BLOQUEADA · COMPLETA MÁS MISIONES DE CAMPAÑA';
          return;
        }
        this.rebuildJaeger(id);
        refreshMenuState();
        if (notice) notice.textContent = `${JAEGERS[id].label} LISTO EN PLATAFORMA DE DESPLIEGUE`;
      });
    });
  }

  private mountTacticalOverlay() {
    if (document.getElementById('titan-hud')) return;
    const hud = document.createElement('div');
    hud.id = 'titan-hud';
    hud.innerHTML = `
      <div class="th-cam-bar">
        <button data-cam="combat" class="active">1 · COMBATE</button>
        <button data-cam="hangar">2 · HANGAR</button>
        <button data-cam="explore">3 · BASE</button>
        <button data-cam="coast">4 · COSTA</button>
        <button data-cam="heli">5 · HELI</button>
        <button data-cam="build" class="th-build-toggle">6 · CONSTRUIR</button>
        <button id="th-ai-btn" class="th-ai-toggle">IA CENTRAL</button>
        <button id="th-chat-btn" class="th-chat-toggle">CHAT [T]</button>
        <button id="th-google-btn" class="th-google-pill">G GOOGLE</button>
        <button id="th-sky">☀ DÍA</button>
        <button id="th-dive">⬇ SUMERGIR</button>
        <button id="th-keys-btn">⌨ TECLAS</button>
        <button id="th-comms">COMMS</button>
        <button id="th-redeploy">↻ REDESPLEGAR</button>
        <button id="th-cinema">CINE (H)</button>
        <button id="th-music">♪ MÚSICA</button>
        <button id="th-mute">🔊</button>
        <button id="th-pause-btn" title="Pausa y ajustes [ESC]">⏸</button>
      </div>
      <div id="th-dmg-layer" class="th-dmg-layer" aria-hidden="true"></div>
      <div id="th-pause-modal" class="th-keys-modal" hidden>
        <div class="th-keys-card th-pause-card">
          <div class="th-keys-head">
            <span>⏸ PAUSA TÁCTICA Y AJUSTES</span>
            <button id="th-pause-close" type="button">REANUDAR [ESC]</button>
          </div>
          <div class="th-pause-body">
            <label class="th-slider-row"><span>Música</span><input id="th-pause-music-vol" type="range" min="0" max="100" value="${Math.round(this.systems.snapshot().audioSettings.musicVolume * 100)}"><b id="th-pause-music-val">${Math.round(this.systems.snapshot().audioSettings.musicVolume * 100)}%</b></label>
            <label class="th-slider-row"><span>Efectos (SFX)</span><input id="th-pause-sfx-vol" type="range" min="0" max="100" value="${Math.round(this.systems.snapshot().audioSettings.sfxVolume * 100)}"><b id="th-pause-sfx-val">${Math.round(this.systems.snapshot().audioSettings.sfxVolume * 100)}%</b></label>
            <div class="th-pause-qual">
              <span>Gráficos:</span>
              <button type="button" data-pq="auto">AUTO</button>
              <button type="button" data-pq="high">ALTO</button>
              <button type="button" data-pq="medium">MEDIO</button>
              <button type="button" data-pq="eco">ECO</button>
            </div>
            <div class="th-pause-actions">
              <button type="button" id="th-pause-resume" class="primary">▶ CONTINUAR</button>
              <button type="button" id="th-pause-keys">⌨ CONTROLES</button>
              <button type="button" id="th-pause-wave">∞ OLEADA INFINITA</button>
              <button type="button" id="th-pause-hangar">⌂ VOLVER AL HANGAR</button>
            </div>
          </div>
        </div>
      </div>
      <div id="th-heli-hud" class="th-heli-hud" aria-label="Visión táctica del helicóptero VTOL-01">
        <div class="th-hh-corner tl"></div>
        <div class="th-hh-corner tr"></div>
        <div class="th-hh-corner bl"></div>
        <div class="th-hh-corner br"></div>
        <div class="th-hh-reticle"><i></i></div>
        <div class="th-hh-top">
          <span>CAM // VTOL-01 APOYO AÉREO</span>
          <b id="th-hh-status">ORBITA DE PATRULLA</b>
        </div>
        <div class="th-hh-bottom">
          <span id="th-hh-alt">ALT: 13m</span>
          <span id="th-hh-dist">OBJ: --</span>
          <button id="th-hh-fire" type="button">FUEGO [U]</button>
          <button id="th-hh-strike" type="button">AÉREO [K]</button>
          <button id="th-hh-exit" type="button">JAEGER [1]</button>
        </div>
      </div>
      <div id="th-keys-modal" class="th-keys-modal" hidden>
        <div class="th-keys-card">
          <div class="th-keys-head">
            <span>CONTROLES · PC Y TELÉFONO</span>
            <button id="th-keys-close" type="button">CERRAR [P]</button>
          </div>
          <div class="th-keys-grid">
            <div><small>MOVIMIENTO (PC)</small><p><b>WASD / Flechas</b> Caminar</p><p><b>B</b> Correr · <b>R</b> Impulso</p><p><b>X / J</b> Saltar · <b>C</b> Sumergir</p><p><b>Ratón</b> Girar · Rueda Zoom</p></div>
            <div><small>COMBATE Y APOYO (PC)</small><p><b>ESPACIO</b> Espada · <b>G</b> Plasma</p><p><b>F / Clic der.</b> Pulso · <b>SHIFT</b> Parry</p><p><b>U</b> Helicópteros · <b>K</b> Ataque Aéreo</p><p><b>L / Tab</b> Fijar · <b>Q</b> Kit · <b>E</b> Usar</p></div>
            <div><small>CÁMARAS Y SISTEMA (PC)</small><p><b>1</b> Combate · <b>2</b> Hangar · <b>3</b> Base · <b>4</b> Costa</p><p><b>5 / N</b> Visión Heli · <b>6 / Y</b> Construir 3D</p><p><b>M</b> Clima · <b>H</b> Cine · <b>T</b> Chat en vivo</p><p><b>O</b> IA Central · <b>P</b> Esta guía</p></div>
            <div><small>TÁCTIL (TELÉFONO / TABLET)</small><p><b>Joystick izq.</b> Mover 360°</p><p><b>Arrastrar pantalla</b> Girar cámara</p><p><b>Pellizcar 2 dedos</b> Acercar / Alejar</p><p><b>Botones der.</b> Espada, Heli y Visión</p></div>
          </div>
        </div>
      </div>
      <div id="th-compass" class="th-compass" aria-label="Brújula táctica">
        <div class="th-compass-track">
          <span>NO</span><span>N</span><span>NE</span><span>E</span><span>SE</span><span>S</span><span>SO</span><span>O</span>
        </div>
        <div id="th-compass-blip" class="th-compass-blip"></div>
        <div id="th-compass-deg" class="th-compass-deg">000°</div>
      </div>
      <div id="th-objectives" class="th-objectives">
        <div class="th-obj-head">OBJETIVOS</div>
        <div class="th-obj-row"><span id="th-obj-main">Neutralizar Kaiju</span><b id="th-obj-count">0/0</b></div>
        <div class="th-obj-bar"><i id="th-obj-bar-fill" style="width:100%"></i></div>
        <div class="th-obj-meta"><span id="th-obj-squad">ESCUADRA: 1 ALIADO</span><span id="th-obj-vtol">VTOL: EN ÓRBITA</span></div>
      </div>
      <div id="th-target-pill" class="th-target-pill" aria-live="polite">
        <div class="th-tgt-head"><span id="th-tgt-tag">OBJETIVO FIJADO</span><span id="th-tgt-dist">0m</span></div>
        <div class="th-tgt-name" id="th-tgt-name">KAIJU</div>
        <div class="th-tgt-bar"><i id="th-tgt-hp" style="width:100%"></i></div>
        <div class="th-tgt-meta"><span id="th-tgt-hp-txt">100%</span><span id="th-tgt-state">PERSECUCIÓN</span></div>
      </div>
      <div id="th-paperdoll" class="th-paperdoll" aria-label="Estado del Jaeger">
        <svg viewBox="0 0 64 96" class="th-doll-svg">
          <rect id="pd-head" x="25" y="4" width="14" height="12" rx="2"/>
          <polygon id="pd-torso" points="18,18 46,18 42,48 22,48"/>
          <circle id="pd-core" cx="32" cy="31" r="5"/>
          <rect id="pd-larm" x="8" y="20" width="9" height="28" rx="2"/>
          <rect id="pd-rarm" x="47" y="20" width="9" height="28" rx="2"/>
          <rect id="pd-lleg" x="20" y="50" width="10" height="38" rx="2"/>
          <rect id="pd-rleg" x="34" y="50" width="10" height="38" rx="2"/>
        </svg>
        <div class="th-pd-stats">
          <div class="th-pd-name" id="th-pd-name">JAEGER</div>
          <label>BLINDAJE <b id="th-pd-hp-txt">100%</b></label>
          <div class="th-pd-bar hp"><i id="th-pd-hp-bar" style="width:100%"></i></div>
          <label>ENERGÍA <b id="th-pd-en-txt">100%</b></label>
          <div class="th-pd-bar en"><i id="th-pd-en-bar" style="width:100%"></i></div>
          <label>FURIA [V] <b id="th-pd-od-txt">0%</b></label>
          <div class="th-pd-bar od"><i id="th-pd-od-bar" style="width:0%"></i></div>
        </div>
      </div>
      <div id="th-interact-pill" class="th-interact-pill" role="button" tabindex="0"></div>
      <div class="th-action-bar">
        <button id="th-punch" class="primary">ESPADA [SPC]</button>
        <button id="th-plasma" class="amber">PLASMA [G]</button>
        <button id="th-pulse">PULSO [F]</button>
        <button id="th-overdrive" class="od">FURIA [V] <span id="th-od-pct">0%</span></button>
        <button id="th-jump">SALTO [X]</button>
        <button id="th-strafing" class="air">AÉREO [K]</button>
        <button id="th-heli" class="air">HELI [U]</button>
        <button id="th-heli-cam" class="cam">VISIÓN [5]</button>
        <button id="th-dash">IMPULSO [R]</button>
        <button id="th-sprint">CORRER [B]</button>
        <button id="th-guard">PARRY [SHF]</button>
        <button id="th-lock">FIJAR [L]</button>
        <button id="th-collect">USAR [E]</button>
        <button id="th-kit">KIT [Q] (<span id="th-kit-count">0</span>)</button>
      </div>
      <div id="th-joystick" class="th-joy-wrap" aria-label="Joystick analógico táctil 360">
        <div class="th-joy-base">
          <div class="th-joy-ring"></div>
          <div id="th-joy-knob" class="th-joy-knob"></div>
        </div>
      </div>
      <div id="th-build-bar" class="th-build-bar" hidden aria-label="Constructor de Base Earth Wars"></div>
      <div id="th-build-inspector" class="th-build-inspector" hidden aria-label="Inspector de estructura"></div>
      <aside id="th-chat-drawer" class="th-chat-drawer" hidden aria-label="Chat en vivo y TITAN CORE">
        <div class="th-chat-head">
          <span>COMUNICACIONES PPDC // LIVE</span>
          <button type="button" id="th-chat-close">×</button>
        </div>
        <div class="th-chat-tabs">
          <button type="button" data-ch="global" class="active">GLOBAL</button>
          <button type="button" data-ch="alliance">ALIANZA</button>
          <button type="button" data-ch="titan">TÁCTICO / @TITAN</button>
        </div>
        <div id="th-chat-auth-bar" class="th-chat-auth-bar" hidden>
          <span>Inicia sesión con Google para chatear en vivo</span>
          <button type="button" id="th-chat-google" class="th-google-pill">G ENTRAR</button>
        </div>
        <div id="th-chat-log" class="th-chat-log"></div>
        <form id="th-chat-form" class="th-chat-form">
          <input id="th-chat-input" type="text" maxlength="280" placeholder="Mensaje o @titan pregunta...">
          <button type="submit">ENVIAR</button>
        </form>
      </aside>`;
    document.body.appendChild(hud);
    this.hudOverlayEl = hud;
    this.heliHudEl = hud.querySelector('#th-heli-hud');
    this.keysModalEl = hud.querySelector('#th-keys-modal');
    this.pauseModalEl = hud.querySelector('#th-pause-modal');
    this.dmgLayerEl = hud.querySelector('#th-dmg-layer');
    this.ewBuildBarEl = hud.querySelector('#th-build-bar');
    this.ewInspectorEl = hud.querySelector('#th-build-inspector');
    this.chatDrawerEl = hud.querySelector('#th-chat-drawer');
    this.interactPillEl = hud.querySelector('#th-interact-pill');
    this.targetPillEl = hud.querySelector('#th-target-pill');
    this.compassEl = hud.querySelector('#th-compass');
    this.paperDollEl = hud.querySelector('#th-paperdoll');
    this.objectivesEl = hud.querySelector('#th-objectives');

    // Sync real server Gemini status for TITAN CORE autonomous supervision
    void fetchWithTimeout('/api/titan-core/status', {}, 4500)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { geminiConfigured?: boolean } | null) => {
        if (d && typeof d.geminiConfigured === 'boolean') this.geminiAvailable = d.geminiConfigured;
      })
      .catch(() => {});

    this.renderEwBuildBar();
    this.renderEwInspector();
    this.updateGoogleUi();
    this.chatLocalMessages = [
      {
        author: 'TITAN CORE IA',
        tag: 'IA',
        text: 'En línea. Escribe @titan seguido de tu orden o usa /estado, /jaeger, /base, /mision, /ayuda.'
      }
    ];
    this.renderChatMessages();

    this.interactPillEl?.addEventListener('click', () => {
      this.activeInteract?.onTrigger();
    });

    hud.querySelectorAll('.th-cam-bar button[data-cam]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-cam') as CameraPreset;
        this.setCameraPreset(mode, true);
      });
    });

    hud.querySelector('#th-sky')?.addEventListener('click', () => this.cycleSkyMood());
    hud.querySelector('#th-dive')?.addEventListener('click', () => this.toggleDive());
    hud.querySelector('#th-keys-btn')?.addEventListener('click', () => this.toggleKeysModal());
    hud.querySelector('#th-keys-close')?.addEventListener('click', () => this.toggleKeysModal(false));
    hud.querySelector('#th-keys-modal')?.addEventListener('click', (ev) => {
      if (ev.target === hud.querySelector('#th-keys-modal')) this.toggleKeysModal(false);
    });
    hud.querySelector('#th-hh-fire')?.addEventListener('click', () => this.callHeliSupport());
    hud.querySelector('#th-hh-strike')?.addEventListener('click', () => this.callStrafingRun());
    hud.querySelector('#th-hh-exit')?.addEventListener('click', () => this.setCameraPreset('combat', true));
    hud.querySelector('#th-comms')?.addEventListener('click', () => {
      this.panelHandle?.openPanel('alliance', 'tactical');
    });
    hud.querySelector('#th-ai-btn')?.addEventListener('click', () => {
      this.panelHandle?.openPanel('admin');
    });
    hud.querySelector('#th-chat-btn')?.addEventListener('click', () => {
      this.toggleChatDrawer();
    });
    hud.querySelector('#th-chat-close')?.addEventListener('click', () => {
      this.toggleChatDrawer(false);
    });
    hud.querySelector('#th-google-btn')?.addEventListener('click', () => {
      void this.handleGoogleAuthClick();
    });
    hud.querySelector('#th-chat-google')?.addEventListener('click', () => {
      void this.handleGoogleAuthClick();
    });
    hud.querySelectorAll('#th-chat-drawer [data-ch]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ch = btn.getAttribute('data-ch') as LiveChatChannel;
        if (!ch) return;
        this.chatChannel = ch;
        hud.querySelectorAll('#th-chat-drawer [data-ch]').forEach(b => b.classList.toggle('active', b === btn));
        this.restartChatSubscription();
        this.renderChatMessages();
      });
    });
    hud.querySelector('#th-chat-form')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      void this.handleChatSubmit();
    });

    hud.querySelector('#th-cinema')?.addEventListener('click', () => {
      this.cinemaMode = !this.cinemaMode;
      document.body.classList.toggle('cinema-mode', this.cinemaMode);
      hud.querySelector('#th-cinema')?.classList.toggle('active', this.cinemaMode);
    });

    hud.querySelector('#th-redeploy')?.addEventListener('click', () => {
      this.deployMission(this.currentMissionId);
    });

    const musicToggleBtn = hud.querySelector('#th-music');
    musicEngine.subscribe(st => {
      if (musicToggleBtn) {
        musicToggleBtn.classList.toggle('active', st.playing && !st.muted);
        musicToggleBtn.textContent = st.playing && !st.muted ? '♪ ON' : '♪ OFF';
      }
    });
    musicToggleBtn?.addEventListener('click', () => {
      musicEngine.togglePlay();
    });

    const muteBtn = hud.querySelector('#th-mute');
    muteBtn?.addEventListener('click', () => {
      sfx.muted = !sfx.muted;
      musicEngine.setMuted(sfx.muted);
      if (muteBtn) muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
    });

    hud.querySelector('#th-pause-btn')?.addEventListener('click', () => this.togglePauseModal());
    hud.querySelector('#th-pause-close')?.addEventListener('click', () => this.togglePauseModal(false));
    hud.querySelector('#th-pause-resume')?.addEventListener('click', () => this.togglePauseModal(false));
    hud.querySelector('#th-pause-keys')?.addEventListener('click', () => {
      this.togglePauseModal(false);
      this.toggleKeysModal(true);
    });
    hud.querySelector('#th-pause-wave')?.addEventListener('click', () => {
      this.togglePauseModal(false);
      this.deployWaveDefense();
    });
    hud.querySelector('#th-pause-hangar')?.addEventListener('click', () => {
      this.togglePauseModal(false);
      this.missionActive = false;
      this.waveModeActive = false;
      this.setCameraPreset('hangar', true);
      this.panelHandle?.openPanel('hangar');
    });
    this.pauseModalEl?.addEventListener('click', (ev) => {
      if (ev.target === this.pauseModalEl) this.togglePauseModal(false);
    });
    const mVol = hud.querySelector('#th-pause-music-vol') as HTMLInputElement | null;
    const mVal = hud.querySelector('#th-pause-music-val');
    mVol?.addEventListener('input', () => {
      const v = Number(mVol.value) / 100;
      musicEngine.setVolume(v);
      this.systems.updateAudioSettings({ musicVolume: v });
      if (mVal) mVal.textContent = `${mVol.value}%`;
    });
    const sVol = hud.querySelector('#th-pause-sfx-vol') as HTMLInputElement | null;
    const sVal = hud.querySelector('#th-pause-sfx-val');
    sVol?.addEventListener('input', () => {
      const v = Number(sVol.value) / 100;
      sfx.setVolume(v);
      this.systems.updateAudioSettings({ sfxVolume: v });
      if (sVal) sVal.textContent = `${sVol.value}%`;
    });
    hud.querySelectorAll('[data-pq]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = b.getAttribute('data-pq') as QualityMode;
        if (!q) return;
        this.setQuality(q);
        this.systems.updateAudioSettings({ quality: q });
        hud.querySelectorAll('[data-pq]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });

    hud.querySelector('#th-punch')?.addEventListener('click', () => this.performPunch());
    hud.querySelector('#th-plasma')?.addEventListener('click', () => this.performPlasmaCannon());
    hud.querySelector('#th-pulse')?.addEventListener('click', () => this.performPulse());
    hud.querySelector('#th-overdrive')?.addEventListener('click', () => this.activateOverdrive());
    hud.querySelector('#th-jump')?.addEventListener('click', () => this.performJump());
    hud.querySelector('#th-strafing')?.addEventListener('click', () => this.callStrafingRun());
    hud.querySelector('#th-heli')?.addEventListener('click', () => this.callHeliSupport());
    hud.querySelector('#th-heli-cam')?.addEventListener('click', () => {
      this.setCameraPreset(this.cameraPreset === 'heli' ? 'combat' : 'heli', true);
    });
    hud.querySelector('#th-dash')?.addEventListener('click', () => this.performDash());
    hud.querySelector('#th-sprint')?.addEventListener('click', () => this.toggleSprint());
    hud.querySelector('#th-lock')?.addEventListener('click', () => this.toggleLockTarget());
    hud.querySelector('#th-collect')?.addEventListener('click', () => this.triggerInteractOrCollect());
    hud.querySelector('#th-kit')?.addEventListener('click', () => {
      this.setStatusBanner(this.useInventoryItem('repairKit'));
    });

    const guardBtn = hud.querySelector('#th-guard') as HTMLElement | null;
    if (guardBtn) {
      let guardPointerId: number | null = null;
      const startGuard = (ev: PointerEvent) => {
        if (guardPointerId !== null || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
        ev.preventDefault();
        guardPointerId = ev.pointerId;
        try { guardBtn.setPointerCapture(ev.pointerId); } catch { /* capture may be unavailable */ }
        if (!this.guarding) this.guardWindowTimer = 0.42;
        this.guarding = true;
        guardBtn.classList.add('active');
      };
      const endGuard = (ev?: PointerEvent) => {
        if (ev && guardPointerId !== ev.pointerId) return;
        guardPointerId = null;
        this.guarding = false;
        guardBtn.classList.remove('active');
      };
      guardBtn.addEventListener('pointerdown', startGuard);
      guardBtn.addEventListener('pointerup', endGuard);
      guardBtn.addEventListener('pointercancel', endGuard);
      guardBtn.addEventListener('lostpointercapture', endGuard);
      window.addEventListener('blur', () => endGuard());
      document.addEventListener('visibilitychange', () => { if (document.hidden) endGuard(); });
    }

    // 360-degree Virtual Analog Joystick (pointerId isolated for simultaneous touch camera orbit)
    const joyWrap = hud.querySelector('#th-joystick') as HTMLElement | null;
    const joyKnob = hud.querySelector('#th-joy-knob') as HTMLElement | null;
    if (joyWrap && joyKnob) {
      let activeJoyPtr: number | null = null;
      const maxRadius = 40;
      const updateStick = (clientX: number, clientY: number) => {
        const rect = joyWrap.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxRadius, dist);
        const angle = Math.atan2(dy, dx);
        const kx = Math.cos(angle) * clamped;
        const ky = Math.sin(angle) * clamped;
        joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
        const norm = clamped / maxRadius;
        if (norm < 0.14) {
          this.touchMoveX = 0;
          this.touchMoveZ = 0;
        } else {
          this.touchMoveX = Math.cos(angle) * norm;
          this.touchMoveZ = Math.sin(angle) * norm;
        }
      };
      const resetStick = (ev?: PointerEvent) => {
        if (ev && activeJoyPtr !== ev.pointerId) return;
        activeJoyPtr = null;
        this.touchMoveX = 0;
        this.touchMoveZ = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
        joyWrap.classList.remove('active');
      };
      const onPtrDown = (ev: PointerEvent) => {
        if (activeJoyPtr !== null) return;
        activeJoyPtr = ev.pointerId;
        ev.preventDefault();
        joyWrap.classList.add('active');
        try {
          joyWrap.setPointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
        updateStick(ev.clientX, ev.clientY);
      };
      const onPtrMove = (ev: PointerEvent) => {
        if (activeJoyPtr !== ev.pointerId) return;
        updateStick(ev.clientX, ev.clientY);
      };
      const onPtrUp = (ev: PointerEvent) => resetStick(ev);
      const onLostCapture = (ev: PointerEvent) => resetStick(ev);
      const onWindowBlur = () => resetStick();
      joyWrap.addEventListener('pointerdown', onPtrDown, { passive: false });
      joyWrap.addEventListener('lostpointercapture', onLostCapture);
      window.addEventListener('pointermove', onPtrMove, { passive: false });
      window.addEventListener('pointerup', onPtrUp);
      window.addEventListener('pointercancel', onPtrUp);
      window.addEventListener('blur', onWindowBlur);
      this.joyCleanup?.();
      this.joyCleanup = () => {
        joyWrap.removeEventListener('pointerdown', onPtrDown);
        joyWrap.removeEventListener('lostpointercapture', onLostCapture);
        window.removeEventListener('pointermove', onPtrMove);
        window.removeEventListener('pointerup', onPtrUp);
        window.removeEventListener('pointercancel', onPtrUp);
        window.removeEventListener('blur', onWindowBlur);
        resetStick();
      };
    }

    this.refreshHudCounts();
  }

  private triggerInteractOrCollect() {
    if (this.cameraPreset !== 'explore' && this.jaegerRig) {
      const jPos = this.jaegerRig.root.position;
      const hasCloseDrop = this.pickups.some(p => jPos.distanceTo(p.mesh.position) <= 7.5);
      if (hasCloseDrop) {
        this.collectNearbyPickups(true);
        return;
      }
    }
    if (this.activeInteract) {
      this.activeInteract.onTrigger();
      return;
    }
    this.collectNearbyPickups(true);
  }

  private refreshHudCounts() {
    const el = this.hudOverlayEl?.querySelector('#th-kit-count');
    if (el) el.textContent = String(this.systems.snapshot().inventory.repairKit || 0);
  }

  private clearCombatEntities() {
    for (const k of this.kaijus) {
      this.world.remove(k.rig.root);
      k.rig.dispose();
    }
    this.kaijus = [];
    for (const a of this.allies) {
      this.world.remove(a.rig.root);
      a.rig.dispose();
    }
    this.allies = [];
    for (const b of this.beams) {
      this.world.remove(b.mesh);
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
    }
    this.beams = [];
    for (const p of this.pickups) {
      this.world.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.pickups = [];
    this.shatterdome?.oceanSystem.setArenaRing(false);
  }

  private spawnAllySquadmates(selectedId: JaegerId) {
    const candidates: JaegerId[] = (['striker', 'sentinel', 'cherno', 'gipsy'] as JaegerId[]).filter(id => id !== selectedId);
    const chosen = candidates.slice(0, 1);
    const spots: Array<[number, number]> = [[-13.5, -10], [14.5, -12]];
    chosen.forEach((id, idx) => {
      const rig = buildArticulatedJaeger(id, this.matLib, false, 'standard');
      const [ax, az] = spots[idx % spots.length];
      rig.root.position.set(ax, getGroundHeightAt(ax, az), az);
      rig.root.rotation.y = Math.PI;
      this.world.add(rig.root);
      this.allies.push({ id, rig, attackCooldown: 1.2 + idx * 0.6, attackAnim: 0 });
    });
  }

  private spawnBeam(from: THREE.Vector3, to: THREE.Vector3, colorHex: number, radius = 0.42, duration = 0.34) {
    const dist = Math.max(0.5, from.distanceTo(to));
    const geo = new THREE.CylinderGeometry(radius, radius * 0.72, dist, 10);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    this.world.add(mesh);
    this.beams.push({ mesh, life: duration, maxLife: duration });
  }

  private spawnBurstParticles(x: number, y: number, z: number, colorHex: number, count: number, speed = 8.5, gravity = 16, size = 0.48) {
    const cap = this.isSoftwareGl ? 32 : 84;
    const toSpawn = Math.min(count, Math.max(0, cap - this.burstParticles.length));
    const geo = new THREE.BoxGeometry(size, size, size);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    for (let i = 0; i < toSpawn; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x + (Math.random() - 0.5) * 1.4, y + (Math.random() - 0.5) * 1.4, z + (Math.random() - 0.5) * 1.4);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      this.world.add(m);
      this.burstParticles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: (0.4 + Math.random() * 0.95) * speed,
        vz: Math.sin(ang) * spd,
        rotSpeed: (Math.random() - 0.5) * 8,
        life: 0.72 + Math.random() * 0.45,
        maxLife: 1.15,
        gravity
      });
    }
  }

  private performPlasmaCannon() {
    if (this.cameraPreset === 'explore') return;
    if (!this.missionActive || this.missionEnded || this.plasmaCooldown > 0 || !this.jaegerRig) return;
    const dirCfg = this.systems.getDirectorConfig();
    const freeEnergy = dirCfg.infiniteEnergy || this.overdriveTimer > 0;
    if (!freeEnergy && this.energy < 22) {
      this.setStatusBanner('CAÑÓN DE PLASMA REQUIERE 22 DE ENERGÍA');
      return;
    }
    const target = this.getLockedKaiju() || this.kaijus.find(k => !k.defeated);
    if (!target) {
      this.setStatusBanner('NO HAY OBJETIVO KAIJU PARA EL CAÑÓN DE PLASMA');
      return;
    }
    if (!freeEnergy) this.energy -= 22;
    this.plasmaCooldown = this.overdriveTimer > 0 ? 1.4 : 2.4;
    this.attackAnim = 0.85;
    const jPos = this.jaegerRig.root.position;
    const start = new THREE.Vector3(jPos.x, jPos.y + 5.2, jPos.z);
    const kPos = target.rig.root.position;
    const end = new THREE.Vector3(kPos.x, kPos.y + 4.8, kPos.z);
    this.jaegerRig.root.rotation.y = Math.atan2(kPos.x - jPos.x, kPos.z - jPos.z);
    this.spawnBeam(start, end, this.overdriveTimer > 0 ? 0xffb340 : 0x52f2ff, 0.58, 0.36);
    this.spawnBeam(start, end, 0xffffff, 0.24, 0.26);
    this.spawnShockwave(end.x, kPos.y, end.z, 0x4beeff, 7.6);
    this.spawnBurstParticles(end.x, end.y, end.z, 0x20e4ff, 14, 11, 16, 0.55);
    const { mult } = this.getComboRank(this.comboCount);
    const sonarBonus = 1 + this.systems.combatStats().sonarArmorShred;
    const odMult = this.overdriveTimer > 0 ? 1.65 : 1.0;
    const isCrit = Math.random() < (this.overdriveTimer > 0 ? 0.45 : 0.18);
    const dmg = Math.round(this.attackPower * 1.65 * mult * sonarBonus * odMult * (isCrit ? 1.45 : 1.0));
    this.damageKaiju(target, dmg, jPos, 2.2, false, isCrit);
    this.bumpCombo(1);
    this.chargeOverdrive(12);
    this.trauma = Math.min(1, this.trauma + 0.45);
    sfx.playPulse();
    this.setStatusBanner(`${isCrit ? '¡CRÍTICO! ' : ''}CAÑÓN DE PLASMA CONECTADO (-${dmg})`);
  }

  private callStrafingRun() {
    if (this.cameraPreset === 'explore') return;
    if (!this.missionActive || this.missionEnded || this.strafingCooldown > 0) return;
    const alive = this.kaijus.some(k => !k.defeated);
    if (!alive) {
      this.setStatusBanner('NO HAY AMENAZAS ACTIVAS PARA ATAQUE AÉREO');
      return;
    }
    this.strafingCooldown = 14.0;
    this.strafingTimer = 2.8;
    this.strafingTick = 0;
    sfx.playBreachAlarm();
    this.setStatusBanner('¡ATAQUE AÉREO ENTRANTE! ESCUADRÓN STRYKER EN PASADA DE AMETRALLAMIENTO');
  }

  private toggleKeysModal(force?: boolean) {
    if (!this.keysModalEl) return;
    const next = typeof force === 'boolean' ? force : this.keysModalEl.hidden;
    this.keysModalEl.hidden = !next;
  }

  private togglePauseModal(force?: boolean) {
    if (!this.pauseModalEl) return;
    const next = typeof force === 'boolean' ? force : this.pauseModalEl.hidden;
    this.pauseModalEl.hidden = !next;
    this.gamePaused = next;
    if (next) {
      const q = this.systems.snapshot().audioSettings.quality || 'auto';
      this.pauseModalEl.querySelectorAll('[data-pq]').forEach((x) => {
        x.classList.toggle('active', x.getAttribute('data-pq') === q);
      });
    }
  }

  private chargeOverdrive(amount: number) {
    if (this.overdriveTimer > 0) return;
    const prev = this.overdriveCharge;
    this.overdriveCharge = Math.min(100, this.overdriveCharge + amount);
    if (prev < 100 && this.overdriveCharge >= 100) {
      sfx.playRadioChime();
      this.setStatusBanner('¡FURIA DE REACTOR LISTA [V]! +65% DAÑO · ENERGÍA ILIMITADA', 5);
    }
  }

  private activateOverdrive() {
    if (!this.missionActive || this.missionEnded || !this.jaegerRig) return;
    if (this.overdriveTimer > 0) {
      this.setStatusBanner('FURIA DE REACTOR YA ACTIVA', 2);
      return;
    }
    if (this.overdriveCharge < 100) {
      this.setStatusBanner(`FURIA DE REACTOR: ${Math.round(this.overdriveCharge)}% (CONECTA GOLPES O PARRY)`, 2.5);
      return;
    }
    this.overdriveCharge = 0;
    this.overdriveTimer = 8.0;
    this.energy = this.maxEnergy;
    const healAmt = Math.round(this.maxHp * 0.25);
    this.hp = Math.min(this.maxHp, this.hp + healAmt);
    const jPos = this.jaegerRig.root.position;
    this.spawnShockwave(jPos.x, jPos.y, jPos.z, 0xffaa22, 16.0);
    this.spawnShockwave(jPos.x, jPos.y + 0.6, jPos.z, 0x3ef0ff, 12.0);
    this.spawnBurstParticles(jPos.x, jPos.y + 4.5, jPos.z, 0xffc13b, 20, 12, 10, 0.7);
    this.spawnFloatingText(new THREE.Vector3(jPos.x, jPos.y + 8.5, jPos.z), `FURIA +${healAmt} HP`, '#ffd24d', 1.35);
    this.trauma = Math.min(1, this.trauma + 0.7);
    sfx.playPulse();
    sfx.playBreachAlarm();
    this.systems.recordOverdrive();
    this.setStatusBanner('¡MODO FURIA DE REACTOR (8s)! +65% DAÑO · +35% VELOCIDAD · ENERGÍA INFINITA', 5);
  }

  private spawnFloatingText(worldPos: THREE.Vector3, text: string, color = '#6ef2ff', scale = 1.0) {
    if (!this.dmgLayerEl || this.floatingTexts.length > 28) return;
    const el = document.createElement('div');
    el.className = 'th-dmg-pop';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${Math.round(16 * scale)}px`;
    this.dmgLayerEl.appendChild(el);
    this.floatingTexts.push({
      el,
      worldPos: worldPos.clone(),
      age: 0,
      ttl: 0.95,
      rise: 3.4
    });
  }

  private updateFloatingTexts(dt: number) {
    if (!this.floatingTexts.length) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const v = new THREE.Vector3();
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.age += dt;
      if (f.age >= f.ttl) {
        f.el.remove();
        this.floatingTexts.splice(i, 1);
        continue;
      }
      const p = f.age / f.ttl;
      v.copy(f.worldPos);
      v.y += p * f.rise;
      v.project(this.camera3d);
      if (v.z > 1 || v.z < -1) {
        f.el.style.opacity = '0';
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      f.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) scale(${(1.12 - p * 0.28).toFixed(2)})`;
      f.el.style.opacity = String(Math.max(0, 1 - p * p));
    }
  }

  private deployWaveDefense() {
    document.getElementById('titan-outcome-modal')?.remove();
    document.body.dataset.state = 'playing';
    this.clearCombatEntities();
    this.activeCustomMissionId = null;
    this.waveModeActive = true;
    this.waveNumber = 1;
    this.waveKillsRun = 0;
    this.waveTransitionTimer = 0;
    this.missionActive = true;
    this.missionEnded = false;
    this.submerged = false;
    this.jaegerVelY = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxComboRun = 0;
    this.overdriveCharge = 25;
    this.overdriveTimer = 0;
    this.dashCooldown = 0;
    this.plasmaCooldown = 0;
    this.strafingCooldown = 0;
    this.heliCooldown = 0;
    this.heliSupportTimer = 0;
    this.guardWindowTimer = 0;
    this.trauma = 0;
    this.updateEnvironmentAtmosphere(false);

    const stats = this.systems.combatStats();
    this.maxHp = stats.maxArmor;
    this.hp = this.maxHp;
    this.maxEnergy = stats.maxEnergy;
    this.energy = this.maxEnergy;
    this.attackPower = stats.attackDamage;
    this.pulsePower = stats.pulseDamage;
    this.moveSpeed = stats.moveSpeed;
    this.energyRegen = stats.energyRegen;

    if (this.jaegerRig) {
      this.jaegerRig.root.position.set(0, 0, -6);
      this.jaegerRig.root.rotation.y = Math.PI;
    }
    this.spawnAllySquadmates(this.systems.snapshot().selectedJaeger);
    this.setCameraPreset('combat', true);
    this.spawnNextWave();
  }

  private spawnNextWave() {
    const w = this.waveNumber;
    const isBoss = w % 3 === 0;
    const archList: Array<'armored' | 'serpent' | 'colossus'> = ['armored', 'serpent', 'colossus'];
    const count = isBoss ? 2 + Math.min(2, Math.floor(w / 6)) : 1 + Math.min(3, Math.floor((w + 1) / 2));
    const baseHp = 95 + w * 42;
    const baseDmg = 9 + Math.floor(w * 2.4);
    const spawnOffsets: Array<[number, number]> = [[-6, -34], [12, -38], [-16, -46], [4, -52]];

    for (let i = 0; i < count; i++) {
      const arch = isBoss && i === 0 ? 'colossus' : archList[(w + i) % archList.length];
      const [sx, sz] = spawnOffsets[i % spawnOffsets.length];
      const scale = isBoss && i === 0 ? 1.7 : 1.18 + i * 0.08;
      const rig = buildArticulatedKaiju(arch, scale, this.matLib);
      const sy = getGroundHeightAt(sx, sz);
      rig.root.position.set(sx, sy, sz);
      rig.root.rotation.y = 0;
      this.world.add(rig.root);
      this.shatterdome.oceanSystem.spawnSplash(sx, SEA_LEVEL + 0.2, sz, 1.5);
      const hp = isBoss && i === 0 ? Math.round(baseHp * 1.6) : baseHp;
      this.kaijus.push({
        rig,
        hp,
        maxHp: hp,
        damage: isBoss && i === 0 ? Math.round(baseDmg * 1.25) : baseDmg,
        speed: (arch === 'serpent' ? 4.4 : 3.4) + Math.min(1.6, w * 0.1),
        attackCooldown: 1.4 + i * 0.5,
        telegraphTimer: 0,
        defeated: false,
        wakeTimer: 0.2 * i
      });
    }
    this.lockedKaijuIndex = 0;
    sfx.playKaijuRoar();
    if (isBoss) sfx.playBreachAlarm();
    this.titleText.setText(`OLEADA INFINITA · OLEADA ${w}${isBoss ? ' (JEFE APEX)' : ''}`);
    this.subText.setText(`DEFENSA DEL SHATTERDOME · RÉCORD: OLEADA ${this.systems.snapshot().bestWave || 0}`);
    this.setStatusBanner(`¡OLEADA ${w} ENTRANTE! ${count} KAIJU${count === 1 ? '' : 'S'} · TUS TORRETAS APOYAN LA DEFENSA`, 5);
    this.refreshHudCounts();
  }

  private callHeliSupport() {
    if (!this.missionActive || this.missionEnded || this.heliCooldown > 0) return;
    this.heliCooldown = 14.0;
    this.heliSupportTimer = 9.0;
    sfx.playRadioChime();
    this.setStatusBanner('ESCUADRÓN DE 3 HELICÓPTEROS VTOL EN FUEGO DE SUPRESIÓN (9s) · PULSA [5] PARA VISIÓN');
  }

  private updateCombatFx(dt: number, elapsed: number) {
    this.plasmaCooldown = Math.max(0, this.plasmaCooldown - dt);
    this.strafingCooldown = Math.max(0, this.strafingCooldown - dt);
    this.heliCooldown = Math.max(0, this.heliCooldown - dt);
    this.kaijuBeamCooldown = Math.max(0, this.kaijuBeamCooldown - dt);

    // Orbiting patrol helicopters / VTOL gunship squadron (3 ships w/ spotlights & tail rotors)
    const activeTarget = this.getLockedKaiju() || this.kaijus.find(k => !k.defeated) || null;
    const orbitCenter = activeTarget
      ? activeTarget.rig.root.position
      : this.jaegerRig
        ? this.jaegerRig.root.position
        : new THREE.Vector3(0, 0, -18);
    if (this.heliSupportTimer > 0) this.heliSupportTimer = Math.max(0, this.heliSupportTimer - dt);
    const supportActive = this.heliSupportTimer > 0;

    for (let i = 0; i < this.vtols.length; i++) {
      const v = this.vtols[i];
      v.angle += v.speed * (supportActive ? 1.28 : 1.0) * dt;
      v.rotor.rotation.y = elapsed * (supportActive ? 34 : 26);
      v.tailRotor.rotation.x = elapsed * 38;
      const curRadius = supportActive ? v.radius * 0.82 : v.radius;
      const vx = orbitCenter.x + Math.cos(v.angle) * curRadius;
      const vz = orbitCenter.z + Math.sin(v.angle) * curRadius;
      const vy = v.height + Math.sin(elapsed * 2.1 + i * 2.0) * 0.7;
      v.group.position.set(vx, vy, vz);
      v.group.lookAt(orbitCenter.x, Math.max(0, orbitCenter.y + 3.2), orbitCenter.z);
      v.group.rotation.z += Math.sin(elapsed * 1.4 + i) * 0.04;
      v.strobe.visible = Math.sin(elapsed * 9 + i * 1.7) > 0.25;
      const spotMat = v.spotlight.material as THREE.MeshBasicMaterial;
      spotMat.color.setHex(supportActive ? 0xffb340 : 0x9ef5ff);
      spotMat.opacity = supportActive ? 0.2 : 0.08;

      if (supportActive && activeTarget && !activeTarget.defeated && this.missionActive && !this.missionEnded) {
        v.fireCooldown -= dt;
        if (v.fireCooldown <= 0) {
          v.fireCooldown = 0.48 + i * 0.08;
          const tPos = activeTarget.rig.root.position;
          const hitSpot = new THREE.Vector3(
            tPos.x + (Math.random() - 0.5) * 1.8,
            tPos.y + 4.2 + (Math.random() - 0.5) * 1.6,
            tPos.z + (Math.random() - 0.5) * 1.8
          );
          this.spawnBeam(v.group.position.clone().add(new THREE.Vector3(0, -0.4, 0)), hitSpot, 0xffd24a, 0.24, 0.16);
          this.spawnBurstParticles(hitSpot.x, hitSpot.y, hitSpot.z, 0x20e4ff, 4, 7.5, 15, 0.42);
          this.damageKaiju(activeTarget, Math.max(6, Math.round(this.attackPower * 0.34)), v.group.position, 0.25, true);
        }
      }
    }

    // Active Strafing Run golden tracer rain + explosions
    if (this.strafingTimer > 0 && activeTarget && !activeTarget.defeated && this.missionActive && !this.missionEnded) {
      this.strafingTimer = Math.max(0, this.strafingTimer - dt);
      this.strafingTick -= dt;
      if (this.strafingTick <= 0) {
        this.strafingTick = 0.26;
        const tPos = activeTarget.rig.root.position;
        const rx = tPos.x + (Math.random() - 0.5) * 9;
        const rz = tPos.z + (Math.random() - 0.5) * 9;
        const skyStart = new THREE.Vector3(rx + 18, 42, rz - 18);
        const hitEnd = new THREE.Vector3(rx, tPos.y + 2.5, rz);
        this.spawnBeam(skyStart, hitEnd, 0xffd24a, 0.36, 0.22);
        this.spawnShockwave(rx, Math.max(SEA_LEVEL + 0.3, tPos.y), rz, 0xff9b28, 7.2);
        this.spawnBurstParticles(rx, tPos.y + 3.2, rz, 0xff7b24, 10, 11, 14, 0.68);
        this.trauma = Math.min(1, this.trauma + 0.22);
        sfx.playImpact(true);
        this.damageKaiju(activeTarget, Math.round(this.attackPower * 0.72), skyStart, 0.5, true);
      }
    }

    // Active Ally Jaeger squadmate autonomous combat AI
    for (const a of this.allies) {
      a.attackCooldown = Math.max(0, a.attackCooldown - dt);
      a.attackAnim = Math.max(0, a.attackAnim - dt * 2.4);
      let allyMoving = 0;
      if (activeTarget && !activeTarget.defeated && this.missionActive && !this.missionEnded) {
        const aPos = a.rig.root.position;
        const kPos = activeTarget.rig.root.position;
        const dx = kPos.x - aPos.x;
        const dz = kPos.z - aPos.z;
        const dist = Math.hypot(dx, dz) || 1;
        a.rig.root.rotation.y = Math.atan2(dx, dz);
        if (dist > 8.2) {
          allyMoving = 0.9;
          aPos.x = THREE.MathUtils.clamp(aPos.x + (dx / dist) * dt * 6.4, -64, 64);
          aPos.z = THREE.MathUtils.clamp(aPos.z + (dz / dist) * dt * 6.4, -84, 24);
          aPos.y = THREE.MathUtils.lerp(aPos.y, getGroundHeightAt(aPos.x, aPos.z), Math.min(1, dt * 6));
        } else if (a.attackCooldown <= 0) {
          a.attackCooldown = 2.1;
          a.attackAnim = 1.0;
          this.spawnBurstParticles(kPos.x, kPos.y + 4.4, kPos.z, 0x26e8ff, 6, 8, 16, 0.44);
          this.damageKaiju(activeTarget, Math.max(8, Math.round(this.attackPower * 0.45)), aPos, 0.6, true);
        }
      }
      animateJaegerRig(a.rig, elapsed, allyMoving, a.attackAnim, 0, false, { hangarIdle: !this.missionActive });
    }

    // Update energy beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.world.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      } else {
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = (b.life / b.maxLife) * 0.95;
      }
    }

    // Update debris & Kaiju neon-blue blood bursts
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.world.remove(p.mesh);
        this.burstParticles.splice(i, 1);
      } else {
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rotSpeed * dt;
        p.mesh.rotation.y += p.rotSpeed * dt;
        const sc = Math.max(0.15, p.life / p.maxLife);
        p.mesh.scale.setScalar(sc);
      }
    }
  }

  private deployMission(missionId: number) {
    document.getElementById('titan-outcome-modal')?.remove();
    document.body.dataset.state = 'playing';
    this.clearCombatEntities();
    this.activeCustomMissionId = null;
    this.waveModeActive = false;
    this.waveTransitionTimer = 0;
    this.currentMissionId = missionId;
    this.missionActive = true;
    this.missionEnded = false;
    this.submerged = false;
    this.jaegerVelY = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxComboRun = 0;
    this.overdriveCharge = 0;
    this.overdriveTimer = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.plasmaCooldown = 0;
    this.strafingCooldown = 0;
    this.heliCooldown = 0;
    this.heliSupportTimer = 0;
    this.strafingTimer = 0;
    this.kaijuBeamCooldown = 3.8;
    this.guardWindowTimer = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.updateEnvironmentAtmosphere(false);

    const stats = this.systems.combatStats();
    this.maxHp = stats.maxArmor;
    this.hp = this.maxHp;
    this.maxEnergy = stats.maxEnergy;
    this.energy = this.maxEnergy;
    this.attackPower = stats.attackDamage;
    this.pulsePower = stats.pulseDamage;
    this.moveSpeed = stats.moveSpeed;
    this.energyRegen = stats.energyRegen;

    if (this.jaegerRig) {
      this.jaegerRig.root.position.set(0, 0, -6);
      this.jaegerRig.root.rotation.y = Math.PI;
    }

    this.spawnAllySquadmates(this.systems.snapshot().selectedJaeger);
    this.setCameraPreset('combat', true);
    const scen = getMissionScenario(missionId);
    const mMeta = getMissionDefinition(missionId);

    // Spawn Kaijus emerging from the surf & deep Pacific breach channel
    const spawnOffsets: Array<[number, number]> =
      missionId >= 7
        ? [[0, -48], [-16, -54], [16, -52]]
        : [[-3, -29], [11, -35], [-14, -40]];

    const snapNow = this.systems.snapshot();
    const kaijuEvo = Math.max(0, (snapNow.evolution?.kaijuTier || 1) - 1);
    const evoHpMult = 1 + kaijuEvo * 0.28;
    const evoDmgMult = 1 + kaijuEvo * 0.16;

    for (let i = 0; i < scen.waveCount; i++) {
      const [sx, sz] = spawnOffsets[i % spawnOffsets.length];
      // Towering Category-V scale matching reference video Kaiju presence
      const scale = (scen.isBoss && i === 0 ? 1.65 : 1.24 + i * 0.08) * (1 + Math.min(0.28, kaijuEvo * 0.04));
      const rig = buildArticulatedKaiju(scen.archetype, scale, this.matLib);
      const sy = getGroundHeightAt(sx, sz);
      rig.root.position.set(sx, sy, sz);
      rig.root.rotation.y = 0;
      this.world.add(rig.root);
      this.shatterdome.oceanSystem.spawnSplash(sx, SEA_LEVEL + 0.2, sz, 1.5);
      const scaledHp = Math.round(scen.kaijuHp * evoHpMult);
      this.kaijus.push({
        rig,
        hp: scaledHp,
        maxHp: scaledHp,
        damage: Math.round(scen.kaijuDamage * evoDmgMult),
        speed: (scen.archetype === 'serpent' ? 4.4 : scen.archetype === 'colossus' ? 3.5 : 3.1) + Math.min(1.8, Math.max(0, missionId - 12) * 0.08 + kaijuEvo * 0.15),
        attackCooldown: 1.5 + i * 0.6,
        telegraphTimer: 0,
        defeated: false,
        wakeTimer: 0.2 * i
      });
    }

    if (this.kaijus.length > 0) {
      const fp = this.kaijus[0].rig.root.position;
      this.shatterdome.oceanSystem.setArenaRing(true, fp.x, fp.z, 22);
    }

    const dropSpots: Array<[number, number]> = [[-10, 2], [11, -3], [0, -14]];
    for (const [dx, dz] of dropSpots) {
      this.spawnPickup(dx, dz, 45, 30);
    }

    this.lockedKaijuIndex = this.kaijus.length > 0 ? 0 : -1;
    sfx.playKaijuRoar();
    if (missionId >= 6) sfx.playBreachAlarm();
    this.titleText.setText(`NIVEL ${missionId}: ${mMeta.name}`);
    this.subText.setText(`${mMeta.sector} · AMENAZA: ${scen.kaijuName.toUpperCase()} (CLASE ${scen.tier})${kaijuEvo > 0 ? ` · MUTACIÓN +${kaijuEvo}` : ''}`);
    this.setStatusBanner(`DESPLIEGUE ACTIVO · [ESPACIO] ESPADA · [G] PLASMA · [F] PULSO · ATAQUE AÉREO LISTO`);
    this.refreshHudCounts();
  }

  private deployCustomMission(mission: CustomMissionRecord) {
    document.getElementById('titan-outcome-modal')?.remove();
    document.body.dataset.state = 'playing';
    this.clearCombatEntities();
    this.activeCustomMissionId = mission.id;
    this.currentMissionId = mission.numericId;
    this.missionActive = true;
    this.missionEnded = false;
    this.submerged = false;
    this.jaegerVelY = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxComboRun = 0;
    this.updateEnvironmentAtmosphere(false);
    this.rebuildJaeger(this.systems.snapshot().selectedJaeger);
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;

    if (this.jaegerRig) {
      this.jaegerRig.root.position.set(0, 0, -6);
      this.jaegerRig.root.rotation.y = Math.PI;
    }
    this.setCameraPreset('combat', true);

    const offsets: Array<[number, number]> = [[-3, -30], [11, -35], [-14, -40], [16, -46]];
    for (let i = 0; i < mission.waveCount; i++) {
      const [sx, sz] = offsets[i % offsets.length];
      const rig = buildArticulatedKaiju(mission.archetype, 1.15, this.matLib);
      const sy = getGroundHeightAt(sx, sz);
      rig.root.position.set(sx, sy, sz);
      rig.root.rotation.y = 0;
      this.world.add(rig.root);
      this.shatterdome.oceanSystem.spawnSplash(sx, SEA_LEVEL + 0.2, sz, 1.5);
      this.kaijus.push({
        rig,
        hp: mission.kaijuHp,
        maxHp: mission.kaijuHp,
        damage: mission.kaijuDamage,
        speed: mission.archetype === 'serpent' ? 4.4 : 3.4,
        attackCooldown: 1.5 + i * 0.5,
        telegraphTimer: 0,
        defeated: false,
        wakeTimer: 0.2 * i
      });
    }

    this.lockedKaijuIndex = this.kaijus.length > 0 ? 0 : -1;
    sfx.playKaijuRoar();
    sfx.playBreachAlarm();
    this.titleText.setText(`CAMPAÑA IA: ${mission.name.toUpperCase()}`);
    this.subText.setText(`${mission.sector} · ${mission.waveCount}x ${mission.kaijuName} · RECOMPENSA +${mission.rewardCredits} CR`);
    this.setStatusBanner(`CAMPAÑA AUTÓNOMA ACTIVA: NEUTRALIZA A ${mission.kaijuName.toUpperCase()}`, 7);
    this.refreshHudCounts();
  }

  private spawnCustomKaijuEncounter(blueprint: CustomKaijuBlueprint) {
    document.getElementById('titan-outcome-modal')?.remove();
    document.body.dataset.state = 'playing';
    this.clearCombatEntities();
    this.activeCustomMissionId = null;
    this.missionActive = true;
    this.missionEnded = false;
    this.submerged = false;
    this.jaegerVelY = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxComboRun = 0;
    this.updateEnvironmentAtmosphere(false);
    this.rebuildJaeger(this.systems.snapshot().selectedJaeger);
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;

    if (this.jaegerRig) {
      this.jaegerRig.root.position.set(0, 0, -6);
      this.jaegerRig.root.rotation.y = Math.PI;
    }
    this.setCameraPreset('combat', true);

    const offsets: Array<[number, number]> = [[-2, -30], [10, -34], [-13, -36], [16, -42], [-18, -44]];
    for (let i = 0; i < blueprint.waveCount; i++) {
      const [sx, sz] = offsets[i % offsets.length];
      const rig = buildArticulatedKaiju(blueprint.archetype, blueprint.scale, this.matLib, {
        colorHex: blueprint.colorHex,
        armorHex: blueprint.armorHex,
        dorsalSpines: blueprint.dorsalSpines
      });
      const sy = getGroundHeightAt(sx, sz);
      rig.root.position.set(sx, sy, sz);
      rig.root.rotation.y = 0;
      this.world.add(rig.root);
      this.shatterdome.oceanSystem.spawnSplash(sx, SEA_LEVEL + 0.2, sz, 1.7);
      this.kaijus.push({
        rig,
        hp: blueprint.hp,
        maxHp: blueprint.hp,
        damage: blueprint.damage,
        speed: blueprint.archetype === 'serpent' ? 4.7 : blueprint.archetype === 'colossus' ? 3.7 : 3.4,
        attackCooldown: 1.4 + i * 0.5,
        telegraphTimer: 0,
        defeated: false,
        wakeTimer: 0.2 * i
      });
    }

    this.lockedKaijuIndex = this.kaijus.length > 0 ? 0 : -1;
    sfx.playKaijuRoar();
    sfx.playBreachAlarm();
    this.titleText.setText(`ENCUENTRO CUSTOM: ${blueprint.name.toUpperCase()}`);
    this.subText.setText(`BIOFORJA GEN ${blueprint.evolutionLevel} · CLASE ${blueprint.tier} · ${blueprint.waveCount}x (${blueprint.hp} HP)`);
    this.setStatusBanner(`DESPLIEGUE CUSTOM ACTIVO: NEUTRALIZA A ${blueprint.name.toUpperCase()}`, 6);
    this.refreshHudCounts();
  }

  private spawnPickup(x: number, z: number, alloy: number, energy: number) {
    const geo = new THREE.OctahedronGeometry(0.65, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x52ebff,
      emissive: 0x26cfff,
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.6
    });
    const mesh = new THREE.Mesh(geo, mat);
    const groundY = getGroundHeightAt(x, z);
    mesh.position.set(x, groundY + 1.0, z);
    this.world.add(mesh);
    this.pickups.push({ mesh, alloy, energy });
  }

  private spawnShockwave(x: number, y: number, z: number, color: number, maxScale: number) {
    const geo = new THREE.RingGeometry(0.7, 1.3, 28);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.25, z);
    this.world.add(mesh);
    this.shockwaves.push({ mesh, life: 0.42, maxLife: 0.42, maxScale });
  }

  private updateShockwaves(dt: number) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const fx = this.shockwaves[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.world.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        (fx.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const p = 1 - fx.life / fx.maxLife;
        fx.mesh.scale.setScalar(1 + p * fx.maxScale);
        (fx.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - p);
      }
    }
  }

  private useInventoryItem(item: 'repairKit' | 'armorParts' | 'researchData'): string {
    if (!this.systems.consumeItem(item)) {
      return 'No tienes unidades disponibles en el inventario.';
    }
    this.refreshHudCounts();
    if (item === 'repairKit') {
      const heal = Math.round(this.maxHp * 0.45);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      sfx.playDeploy();
      return `KIT APLICADO · +${heal} INTEGRIDAD RESTAURADA`;
    }
    if (item === 'armorParts') {
      this.maxHp += 25;
      this.hp = Math.min(this.maxHp, this.hp + 20);
      sfx.playDeploy();
      return 'PLACAS DE ARMADURA INSTALADAS · +25 BLINDAJE MÁXIMO';
    }
    return 'DATOS PROCESADOS · +45 XP Y +4 INTEL';
  }

  private getComboRank(combo: number): { rank: string; mult: number } {
    if (combo >= 10) return { rank: 'S', mult: 1.5 };
    if (combo >= 7) return { rank: 'A', mult: 1.35 };
    if (combo >= 4) return { rank: 'B', mult: 1.2 };
    if (combo >= 2) return { rank: 'C', mult: 1.1 };
    return { rank: 'D', mult: 1.0 };
  }

  private bumpCombo(points = 1) {
    this.comboCount += points;
    this.comboTimer = 4.6;
    if (this.comboCount > this.maxComboRun) this.maxComboRun = this.comboCount;
  }

  private performJump() {
    if (this.cameraPreset === 'explore') {
      const cPos = this.commanderRig.root.position;
      const gY = getGroundHeightAt(cPos.x, cPos.z);
      if (cPos.y <= gY + 0.18 && this.commanderVelY <= 0.1) {
        this.commanderVelY = 8.4;
        sfx.playDeploy();
      }
      return;
    }
    if (!this.missionActive || this.missionEnded || !this.jaegerRig || this.submerged) return;
    const jPos = this.jaegerRig.root.position;
    const gY = getGroundHeightAt(jPos.x, jPos.z);
    if (jPos.y > gY + 0.35 || this.jaegerVelY > 0.2) return;
    const dirCfg = this.systems.getDirectorConfig();
    if (!dirCfg.infiniteEnergy && this.energy < 10) {
      this.setStatusBanner('SALTO PROPULSADO REQUIERE 10 DE ENERGÍA');
      return;
    }
    if (!dirCfg.infiniteEnergy) this.energy = Math.max(0, this.energy - 10);
    this.jaegerVelY = 14.8;
    sfx.playDeploy();
    this.spawnShockwave(jPos.x, gY, jPos.z, 0xffaa42, 5.2);
    this.setStatusBanner('SALTO CON PROPULSORES ACTIVO');
  }

  private toggleSprint() {
    this.sprintActive = !this.sprintActive;
    const btn = this.hudOverlayEl?.querySelector('#th-sprint');
    btn?.classList.toggle('active', this.sprintActive);
    this.setStatusBanner(this.sprintActive ? 'MODO SPRINT 1.45x ACTIVADO' : 'MARCHA ESTÁNDAR RESTAURADA', 2.5);
  }

  private getLockedKaiju(): ActiveKaiju | null {
    if (this.lockedKaijuIndex < 0 || this.lockedKaijuIndex >= this.kaijus.length) return null;
    const cand = this.kaijus[this.lockedKaijuIndex];
    if (!cand || cand.defeated) return null;
    return cand;
  }

  private toggleLockTarget() {
    const aliveIndices = this.kaijus.map((k, idx) => (k.defeated ? -1 : idx)).filter(idx => idx >= 0);
    if (!aliveIndices.length) {
      this.lockedKaijuIndex = -1;
      this.updateTargetLockVisuals(0);
      this.setStatusBanner('NO HAY OBJETIVOS KAIJU ACTIVOS EN EL SECTOR', 2.5);
      return;
    }
    if (this.lockedKaijuIndex < 0) {
      this.lockedKaijuIndex = aliveIndices[0];
    } else {
      const posInAlive = aliveIndices.indexOf(this.lockedKaijuIndex);
      if (posInAlive < 0) this.lockedKaijuIndex = aliveIndices[0];
      else if (posInAlive + 1 < aliveIndices.length) this.lockedKaijuIndex = aliveIndices[posInAlive + 1];
      else this.lockedKaijuIndex = -1;
    }
    this.updateTargetLockVisuals(0);
    this.setStatusBanner(this.lockedKaijuIndex >= 0 ? 'OBJETIVO KAIJU FIJADO EN RADAR' : 'FIJACIÓN DE OBJETIVO DESACTIVADA', 2.5);
  }

  private updateTargetLockVisuals(tSec: number) {
    const lockBtn = this.hudOverlayEl?.querySelector('#th-lock');
    let k = this.getLockedKaiju();
    if (!k && this.lockedKaijuIndex >= 0) {
      const firstAlive = this.kaijus.findIndex(item => !item.defeated);
      this.lockedKaijuIndex = firstAlive;
      k = firstAlive >= 0 ? this.kaijus[firstAlive] : null;
    }
    lockBtn?.classList.toggle('active', Boolean(k));

    if (!k || !this.missionActive || this.missionEnded || this.cameraPreset === 'explore') {
      if (this.lockRingMesh) this.lockRingMesh.visible = false;
      this.targetPillEl?.classList.remove('visible');
      return;
    }

    if (this.lockRingMesh) {
      this.lockRingMesh.visible = true;
      const gY = getGroundHeightAt(k.rig.root.position.x, k.rig.root.position.z);
      this.lockRingMesh.position.set(k.rig.root.position.x, Math.max(SEA_LEVEL + 0.12, gY + 0.18), k.rig.root.position.z);
      const pulse = 1.0 + Math.sin(tSec * 7.5) * 0.12;
      this.lockRingMesh.scale.setScalar(pulse);
    }

    if (this.targetPillEl) {
      this.targetPillEl.classList.add('visible');
      const jPos = this.jaegerRig?.root.position;
      const dist = jPos ? Math.round(jPos.distanceTo(k.rig.root.position)) : 0;
      const hpPct = Math.max(0, Math.round((k.hp / Math.max(1, k.maxHp)) * 100));
      const scen = getMissionScenario(this.currentMissionId);
      const nameEl = this.targetPillEl.querySelector('#th-tgt-name');
      const distEl = this.targetPillEl.querySelector('#th-tgt-dist');
      const hpEl = this.targetPillEl.querySelector('#th-tgt-hp') as HTMLElement | null;
      const hpTxt = this.targetPillEl.querySelector('#th-tgt-hp-txt');
      const stateEl = this.targetPillEl.querySelector('#th-tgt-state');
      if (nameEl) nameEl.textContent = `${scen.kaijuName.toUpperCase()} (${k.rig.archetype.toUpperCase()})`;
      if (distEl) distEl.textContent = `${dist}m`;
      if (hpEl) hpEl.style.width = `${hpPct}%`;
      if (hpTxt) hpTxt.textContent = `${k.hp}/${k.maxHp} HP (${hpPct}%)`;
      if (stateEl) stateEl.textContent = k.telegraphTimer > 0 ? '⚠ ATAQUE INMINENTE' : dist < 8 ? 'EN RANGO MELEE' : 'EN ACERCAMIENTO';
    }
  }

  private performDash() {
    if (this.cameraPreset === 'explore') return;
    if (!this.missionActive || this.missionEnded || this.dashCooldown > 0 || !this.jaegerRig) return;
    const dirCfg = this.systems.getDirectorConfig();
    if (!dirCfg.infiniteEnergy && this.energy < 14) {
      this.setStatusBanner('ENERGÍA INSUFICIENTE PARA IMPULSO VECTORIAL');
      return;
    }
    if (!dirCfg.infiniteEnergy) this.energy = Math.max(0, this.energy - 14);
    this.dashCooldown = 1.65;
    this.dashTimer = 0.26;
    const rawX = (this.keys.A.isDown || this.keys.LEFT.isDown ? -1 : 0) + (this.keys.D.isDown || this.keys.RIGHT.isDown ? 1 : 0) + this.touchMoveX;
    const rawZ = (this.keys.W.isDown || this.keys.UP.isDown ? -1 : 0) + (this.keys.S.isDown || this.keys.DOWN.isDown ? 1 : 0) + this.touchMoveZ;
    if (Math.abs(rawX) > 0.05 || Math.abs(rawZ) > 0.05) {
      this.camera3d.getWorldDirection(_camForward);
      _camForward.y = 0;
      if (_camForward.lengthSq() < 0.001) _camForward.set(0, 0, -1);
      _camForward.normalize();
      _camRight.set(-_camForward.z, 0, _camForward.x);
      this.dashDir.set(0, 0, 0).addScaledVector(_camRight, rawX).addScaledVector(_camForward, -rawZ).normalize();
    } else {
      const yaw = this.jaegerRig.root.rotation.y;
      this.dashDir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    }
    sfx.playDeploy();
    const jPos = this.jaegerRig.root.position;
    this.spawnShockwave(jPos.x, jPos.y, jPos.z, 0x5fe8ff, 4.6);
    this.setStatusBanner('IMPULSO VECTORIAL ACTIVO · EVASIÓN TÁCTICA');
  }

  private performPunch() {
    if (this.cameraPreset === 'explore') {
      this.activeInteract?.onTrigger();
      return;
    }
    if (!this.missionActive || this.missionEnded || this.attackCooldown > 0 || !this.jaegerRig) return;
    const freeEn = this.systems.getDirectorConfig().infiniteEnergy || this.overdriveTimer > 0;
    if (!freeEn && this.energy < 8) {
      this.setStatusBanner('ENERGÍA BAJA PARA IMPACTO');
      return;
    }
    this.attackCooldown = this.overdriveTimer > 0 ? 0.36 : 0.56;
    this.attackAnim = 1.0;
    if (!freeEn) this.energy = Math.max(0, this.energy - 8);
    const jPos = this.jaegerRig.root.position;
    const { mult } = this.getComboRank(this.comboCount);
    const sonarBonus = 1 + this.systems.combatStats().sonarArmorShred;
    const odMult = this.overdriveTimer > 0 ? 1.65 : 1.0;
    const isCrit = Math.random() < (this.overdriveTimer > 0 ? 0.38 : 0.14);
    const dealtDmg = Math.round(this.attackPower * mult * sonarBonus * odMult * (isCrit ? 1.45 : 1.0));
    let hits = 0;

    for (const k of this.kaijus) {
      if (k.defeated) continue;
      const dist = jPos.distanceTo(k.rig.root.position);
      if (dist <= 9.6) {
        hits += 1;
        this.damageKaiju(k, dealtDmg, jPos, 2.5, false, isCrit);
      }
    }

    if (hits > 0) {
      this.bumpCombo(hits);
      this.chargeOverdrive(8 * hits);
      this.hitstopTimer = 0.04;
      this.trauma = Math.min(1, this.trauma + 0.42);
      sfx.playImpact(true);
      this.spawnShockwave(jPos.x, jPos.y, jPos.z, this.overdriveTimer > 0 ? 0xffc13b : 0xff9438, 6.8);
      if (jPos.y < SEA_LEVEL) {
        this.shatterdome.oceanSystem.spawnSplash(jPos.x, SEA_LEVEL + 0.2, jPos.z, 1.3);
      }
    } else {
      sfx.playImpact(false);
      this.setStatusBanner('ACÉRCATE AL KAIJU PARA CONECTAR EL GOLPE');
    }
  }

  private performPulse() {
    if (this.cameraPreset === 'explore') return;
    if (!this.missionActive || this.missionEnded || this.pulseCooldown > 0 || !this.jaegerRig) return;
    const freeEn = this.systems.getDirectorConfig().infiniteEnergy || this.overdriveTimer > 0;
    if (!freeEn && this.energy < 30) {
      this.setStatusBanner('PULSO DE REACTOR REQUIERE 30 DE ENERGÍA');
      return;
    }
    this.pulseCooldown = this.overdriveTimer > 0 ? 1.8 : 3.2;
    this.pulseAnim = 1.0;
    if (!freeEn) this.energy -= 30;
    const jPos = this.jaegerRig.root.position;
    const { mult } = this.getComboRank(this.comboCount);
    const sonarBonus = 1 + this.systems.combatStats().sonarArmorShred;
    const odMult = this.overdriveTimer > 0 ? 1.65 : 1.0;
    const pulseDmg = Math.round(this.pulsePower * mult * sonarBonus * odMult);
    sfx.playPulse();
    this.spawnShockwave(jPos.x, jPos.y, jPos.z, this.overdriveTimer > 0 ? 0xffb340 : 0x45ebff, 13.0);
    if (jPos.y < SEA_LEVEL + 0.5) {
      this.shatterdome.oceanSystem.spawnSplash(jPos.x, SEA_LEVEL + 0.2, jPos.z, 1.8);
    }

    let hits = 0;
    for (const k of this.kaijus) {
      if (k.defeated) continue;
      if (jPos.distanceTo(k.rig.root.position) <= 14.0) {
        hits += 1;
        k.telegraphTimer = 0;
        k.attackCooldown = Math.max(k.attackCooldown, 1.6);
        this.damageKaiju(k, pulseDmg, jPos, 4.0, false, true);
      }
    }
    if (hits > 0) {
      this.bumpCombo(hits);
      this.chargeOverdrive(14 * hits);
      this.hitstopTimer = 0.055;
      this.trauma = Math.min(1, this.trauma + 0.65);
    } else {
      this.setStatusBanner('PULSO DE REACTOR DESCARGADO');
    }
  }

  private damageKaiju(
    k: ActiveKaiju,
    dmg: number,
    sourcePos: THREE.Vector3,
    knockback: number,
    fromTurret = false,
    isCrit = false
  ) {
    k.hp = Math.max(0, k.hp - dmg);
    k.rig.hitFlashTimer = 0.09;
    k.rig.armorMat.color.setHex(0x2e6478);
    k.rig.armorMat.emissive.setHex(0x002d42);

    const kPos = k.rig.root.position;
    // Iconic Pacific Rim neon-blue bioluminescent Kaiju blood splatter on impact!
    this.spawnBurstParticles(kPos.x, kPos.y + 4.4, kPos.z, 0x22e8ff, fromTurret ? 3 : 8, 9.5, 17, 0.42);
    this.spawnFloatingText(
      new THREE.Vector3(kPos.x + (Math.random() - 0.5) * 2.2, kPos.y + 6.5, kPos.z),
      isCrit ? `CRÍTICO -${dmg}` : `-${dmg}`,
      fromTurret ? '#8de9ff' : isCrit ? '#ffd24d' : '#ff9848',
      isCrit ? 1.28 : fromTurret ? 0.85 : 1.0
    );
    if (fromTurret) this.chargeOverdrive(1);

    const dx = kPos.x - sourcePos.x;
    const dz = kPos.z - sourcePos.z;
    const len = Math.hypot(dx, dz) || 1;
    kPos.x = THREE.MathUtils.clamp(kPos.x + (dx / len) * knockback, -54, 54);
    kPos.z = THREE.MathUtils.clamp(kPos.z + (dz / len) * knockback, -82, 24);
    kPos.y = getGroundHeightAt(kPos.x, kPos.z);

    if (k.hp <= 0) {
      k.defeated = true;
      k.rig.root.visible = false;
      if (this.waveModeActive) this.waveKillsRun += 1;
      this.chargeOverdrive(22);
      this.trauma = Math.min(1, this.trauma + 0.65);
      this.spawnShockwave(kPos.x, kPos.y, kPos.z, 0xff9a28, 12.5);
      this.spawnShockwave(kPos.x, kPos.y + 0.5, kPos.z, 0x3aefff, 10.5);
      this.spawnBurstParticles(kPos.x, kPos.y + 4.8, kPos.z, 0xff7b24, 16, 13, 12, 0.78);
      this.spawnBurstParticles(kPos.x, kPos.y + 5.2, kPos.z, 0x22e8ff, 14, 12, 16, 0.55);
      if (kPos.y < SEA_LEVEL) {
        this.shatterdome.oceanSystem.spawnSplash(kPos.x, SEA_LEVEL + 0.2, kPos.z, 2.2);
      }
      this.spawnPickup(kPos.x, kPos.z, 65, 40);
      this.checkMissionCompletion();
    } else {
      const alive = this.kaijus.filter(item => !item.defeated);
      const totalHp = alive.reduce((acc, item) => acc + item.hp, 0);
      const totalMax = alive.reduce((acc, item) => acc + item.maxHp, 0) || 1;
      const prefix = fromTurret ? 'APOYO TÁCTICO' : isCrit ? 'IMPACTO CRÍTICO' : 'IMPACTO CONFIRMADO';
      this.setStatusBanner(`${prefix} (-${dmg}) · AMENAZA RESTANTE ${Math.round((totalHp / totalMax) * 100)}%`);
    }
  }

  private showOutcomeModal(victory: boolean, summaryLine: string, unlocks: string[]) {
    document.getElementById('titan-outcome-modal')?.remove();
    document.body.dataset.state = 'gameover';
    const nextLvl = this.currentMissionId + 1;
    const mMeta = getMissionDefinition(this.currentMissionId);
    const { rank } = this.getComboRank(this.maxComboRun);
    const modal = document.createElement('div');
    modal.id = 'titan-outcome-modal';
    modal.className = 'tp-outcome-modal';
    const snap = this.systems.snapshot();
    const altJaegers: JaegerId[] = getUnlockedJaegers(snap.completedMissions).filter((id: JaegerId) => id !== snap.selectedJaeger);
    const swapBtns = !victory && altJaegers.length
      ? `<div class="tp-swap-row"><small>DESPLEGAR REFUERZO JAEGER:</small>${altJaegers.map((id: JaegerId) => `<button data-swap="${id}">⚡ ${JAEGERS[id].name}</button>`).join('')}</div>`
      : '';
    modal.innerHTML = `
      <div class="tp-outcome-card ${victory ? 'victory' : 'defeat'}">
        <small>${mMeta.sector} · NIVEL ${this.currentMissionId}</small>
        <h2>${victory ? 'AMENAZA NEUTRALIZADA' : 'JAEGER INCAPACITADO'}</h2>
        <p>${summaryLine}</p>
        ${unlocks.length ? `<div class="tp-badge-row"><span class="tp-badge ok">DESBLOQUEO: ${unlocks.join(' / ')}</span></div>` : ''}
        <div class="tp-outcome-stats">
          <div><small>NIVEL</small><b>${this.currentMissionId}</b></div>
          <div><small>COMBO MÁX.</small><b>${this.maxComboRun}x (${rank})</b></div>
          <div><small>JAEGER</small><b>${JAEGERS[snap.selectedJaeger].name}</b></div>
        </div>
        ${swapBtns}
        <div class="tp-actions">
          ${victory ? `<button id="to-next" class="primary" data-start="true">▶ SIGUIENTE NIVEL (${nextLvl})</button>` : ''}
          <button id="to-retry" class="${victory ? '' : 'primary'}" data-start="true">↻ REINTENTAR NIVEL ${this.currentMissionId}</button>
          <button id="to-hangar">▣ IR AL HANGAR</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelectorAll('button[data-swap]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextId = btn.getAttribute('data-swap') as JaegerId;
        if (!nextId) return;
        this.systems.setJaeger(nextId);
        this.rebuildJaeger(nextId);
        modal.remove();
        document.body.dataset.state = 'playing';
        this.hp = this.maxHp;
        this.energy = this.maxEnergy;
        this.missionEnded = false;
        this.setStatusBanner(`REFUERZO DESPLEGADO: ${JAEGERS[nextId].name} EN LÍNEA DE COMBATE`);
      });
    });
    modal.querySelector('#to-next')?.addEventListener('click', () => {
      modal.remove();
      this.deployMission(nextLvl);
    });
    modal.querySelector('#to-retry')?.addEventListener('click', () => {
      modal.remove();
      if (this.waveModeActive) this.deployWaveDefense();
      else this.deployMission(this.currentMissionId);
    });
    modal.querySelector('#to-hangar')?.addEventListener('click', () => {
      modal.remove();
      document.body.dataset.state = 'playing';
      this.setCameraPreset('hangar', true);
      this.panelHandle?.openPanel('hangar');
    });
  }

  private checkMissionCompletion() {
    if (this.missionEnded || this.kaijus.some(k => !k.defeated)) return;
    if (this.waveModeActive) {
      const cleared = this.waveNumber;
      const rewardAlloy = 100 + cleared * 45;
      const rewardEnergy = 70 + cleared * 30;
      const rewardCredits = 90 + cleared * 40;
      this.systems.addResources({ alloy: rewardAlloy, energy: rewardEnergy, credits: rewardCredits });
      this.systems.recordWaveSurvival(cleared, this.waveKillsRun, this.maxComboRun);
      this.waveKillsRun = 0;
      const healAmt = Math.round(this.maxHp * 0.22);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.energy = Math.min(this.maxEnergy, this.energy + Math.round(this.maxEnergy * 0.35));
      this.waveNumber += 1;
      this.waveTransitionTimer = 2.6;
      sfx.playRadioChime();
      sfx.playShopPurchase();
      this.refreshHudCounts();
      this.panelHandle?.refreshIfOpen();
      this.setStatusBanner(`¡OLEADA ${cleared} SUPERADA! +${rewardAlloy} AL · +${rewardCredits} CR · +${healAmt} HP · PRÓXIMA OLEADA EN 2.6s`, 5);
      return;
    }
    this.missionEnded = true;
    this.updateTargetLockVisuals(0);

    if (this.activeCustomMissionId) {
      const cmRes = this.systems.completeCustomMission(this.activeCustomMissionId);
      const rewardLine = cmRes.reward
        ? `Campaña TITAN CORE completada · +${cmRes.reward.alloy} Aleación · +${cmRes.reward.energy} Energía · +${cmRes.reward.credits} CR · +2 ADN`
        : cmRes.msg;
      this.refreshHudCounts();
      this.panelHandle?.refreshIfOpen();
      this.setStatusBanner(rewardLine.toUpperCase(), 8);
      this.showOutcomeModal(true, rewardLine, ['+2 ADN de Evolución TITAN CORE']);
      return;
    }

    const scen = getMissionScenario(this.currentMissionId);
    const result = this.systems.completeMission(this.currentMissionId, this.maxComboRun);
    const rescue = this.systems.rescueCivilians(scen.civilians);

    this.refreshHudCounts();
    this.panelHandle?.refreshIfOpen();
    const rewardMsg = result.ok
      ? `Nivel ${this.currentMissionId} completado · +${result.reward.alloy} Aleación · +${result.reward.energy} Energía · +${result.reward.credits} CR · +${rescue.rescued} Civiles`
      : 'Amenaza neutralizada';
    const unlockMsg = result.unlocks.length ? ` · Desbloqueo: ${result.unlocks.join(' / ')}` : '';
    this.setStatusBanner(rewardMsg.toUpperCase() + unlockMsg.toUpperCase(), 8);
    this.showOutcomeModal(true, rewardMsg, result.unlocks);
  }

  private collectNearbyPickups(manual = false) {
    if (!this.jaegerRig) return;
    const jPos = this.jaegerRig.root.position;
    let collected = 0;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (jPos.distanceTo(p.mesh.position) <= (manual ? 7.8 : 4.4)) {
        this.systems.addResources({ alloy: p.alloy, energy: p.energy });
        this.energy = Math.min(this.maxEnergy, this.energy + 18);
        this.world.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.pickups.splice(i, 1);
        collected += 1;
        sfx.playDeploy();
      }
    }
    if (collected > 0) {
      this.panelHandle?.refreshIfOpen();
      this.setStatusBanner(`SUMINISTRO RECUPERADO · +${collected * 45} ALEACIÓN · +${collected * 30} ENERGÍA`);
    } else if (manual) {
      this.setStatusBanner('ACÉRCATE A UN NÚCLEO LUMINOSO PARA RECOGERLO');
    }
  }

  private updateProximityPrompt() {
    if (!this.interactPillEl || !this.hudOverlayEl) {
      this.activeInteract = null;
      return;
    }

    const refPos =
      this.cameraPreset === 'explore'
        ? this.commanderRig.root.position
        : this.jaegerRig?.root.position;
    if (!refPos) return;

    let best: ActiveProximityAction | null = null;
    let bestDist = Infinity;

    if (this.cameraPreset === 'explore') {
      const npcHit = this.npcBots.getNearestInteractable(refPos, 4.8);
      if (npcHit) {
        bestDist = refPos.distanceTo(npcHit.position);
        best = {
          key: `${npcHit.kind}:${npcHit.id}`,
          label: `[E] <em>${npcHit.name}</em> · ${npcHit.role}`,
          onTrigger: () => {
            sfx.playRadioChime();
            this.setStatusBanner(`${npcHit.name}: "${npcHit.dialogue}"`);
            if (npcHit.kind === 'shopVendor') this.panelHandle?.openPanel('shop', 'store3d');
            else if (npcHit.kind === 'bot') this.panelHandle?.openPanel('build');
            else this.panelHandle?.openPanel('base');
          }
        };
      }
    }

    for (const z of this.shatterdome.interactables) {
      const d = refPos.distanceTo(z.position);
      const maxR = this.cameraPreset === 'explore' ? z.radius : z.radius + 3.0;
      if (d <= maxR && d < bestDist) {
        bestDist = d;
        best = {
          key: `zone:${z.id}`,
          label: `[E] <em>${z.label}</em> · ${z.prompt}`,
          onTrigger: () => {
            sfx.playRadioChime();
            this.panelHandle?.openPanel(z.panel, z.subTab);
          }
        };
      }
    }

    this.activeInteract = best;
    const key = best ? best.key : '';
    if (key !== this.lastInteractKey) {
      this.lastInteractKey = key;
      if (best) {
        this.interactPillEl.innerHTML = best.label;
        this.interactPillEl.classList.add('visible');
      } else {
        this.interactPillEl.classList.remove('visible');
      }
    }
  }

  private hudObjects: Array<{ setVisible(visible: boolean): unknown }> = [];

  private setHudVisible(visible: boolean) {
    for (const obj of this.hudObjects) {
      obj.setVisible(visible);
    }
  }

  private buildPhaserHud() {
    this.hudPanelBg = this.add.rectangle(10, 10, 234, 198, 0x0a1218, 0.88)
      .setOrigin(0, 0)
      .setStrokeStyle(1.5, 0x445a68)
      .setScrollFactor(0)
      .setDepth(-1);

    this.titleText = this.add.text(22, 16, 'SHATTERDOME // BAHÍA 01', {
      fontFamily: 'Rajdhani, Arial, sans-serif',
      fontSize: '18px',
      color: '#7fefff',
      fontStyle: 'bold'
    }).setScrollFactor(0);
    this.subText = this.add.text(22, 38, 'MODO INSPECCIÓN · ARRASTRA PARA ORBITAR', {
      fontFamily: 'Rajdhani, Arial, sans-serif',
      fontSize: '11px',
      color: '#cde2ee'
    }).setScrollFactor(0);

    this.hpLabel = this.add.text(22, 62, 'INTEGRIDAD JAEGER', { fontSize: '10px', color: '#bfe2ee' }).setScrollFactor(0);
    this.hpBg = this.add.rectangle(22, 80, 196, 10, 0x162b38).setOrigin(0, 0.5).setScrollFactor(0);
    this.hpBar = this.add.rectangle(22, 80, 196, 10, 0x37e7a4).setOrigin(0, 0.5).setScrollFactor(0);

    this.energyLabel = this.add.text(22, 94, 'REACTOR DE ENERGÍA', { fontSize: '10px', color: '#bfe2ee' }).setScrollFactor(0);
    this.eBg = this.add.rectangle(22, 110, 196, 8, 0x162b38).setOrigin(0, 0.5).setScrollFactor(0);
    this.energyBar = this.add.rectangle(22, 110, 196, 8, 0x45d8ff).setOrigin(0, 0.5).setScrollFactor(0);

    this.kaijuLabel = this.add.text(22, 125, 'INTEGRIDAD KAIJU', { fontSize: '10px', color: '#ffb59e' }).setScrollFactor(0);
    this.kBg = this.add.rectangle(22, 141, 196, 8, 0x162b38).setOrigin(0, 0.5).setScrollFactor(0);
    this.kaijuBar = this.add.rectangle(22, 141, 196, 8, 0xff5a3d).setOrigin(0, 0.5).setScrollFactor(0);

    this.comboText = this.add.text(22, 152, '', {
      fontFamily: 'Rajdhani, Arial, sans-serif',
      fontSize: '13px',
      color: '#f2b705',
      fontStyle: 'bold'
    }).setScrollFactor(0);

    this.statusText = this.add.text(22, 170, '', {
      fontFamily: 'Rajdhani, Arial, sans-serif',
      fontSize: '11px',
      color: '#ffd096',
      wordWrap: { width: 210 }
    }).setScrollFactor(0);

    this.radarGfx = this.add.graphics().setScrollFactor(0);
    this.hudObjects = [
      this.hudPanelBg,
      this.titleText, this.subText,
      this.hpLabel, this.hpBg, this.hpBar,
      this.energyLabel, this.eBg, this.energyBar,
      this.kaijuLabel, this.kBg, this.kaijuBar,
      this.comboText, this.statusText, this.radarGfx
    ];
    this.layoutPhaserHud(this.scale.width, this.scale.height);
  }

  private layoutPhaserHud(w: number, h: number) {
    if (!this.radarGfx) return;
    const isLandscapeCompact = h < 500 && w <= 960;
    const compact = w < 880 || isLandscapeCompact;
    const x = compact ? 10 : 22;
    const r = compact ? 34 : 56;
    this.hudBarWidth = isLandscapeCompact ? 124 : compact ? 142 : 196;

    this.radarGfx.setPosition(w - (r + 10), compact ? 42 : r + 14);

    if (compact) {
      const panelW = isLandscapeCompact ? 186 : Math.max(196, w - 92);
      const panelH = isLandscapeCompact ? 132 : 134;
      this.hudPanelBg?.setPosition(6, 5).setSize(panelW, panelH);
      this.titleText?.setPosition(x + 2, 8).setFontSize(isLandscapeCompact ? '11px' : '12.5px').setWordWrapWidth(panelW - 14);
      this.subText?.setPosition(x + 2, isLandscapeCompact ? 22 : 24).setFontSize(isLandscapeCompact ? '8.5px' : '9px').setWordWrapWidth(panelW - 14);
      this.hpLabel?.setPosition(x + 2, 39).setFontSize('9px');
      this.hpBg?.setPosition(x + 2, 53).setSize(this.hudBarWidth, 7);
      this.hpBar?.setPosition(x + 2, 53).setSize(this.hudBarWidth, 7);
      this.energyLabel?.setPosition(x + 2, 63).setFontSize('9px');
      this.eBg?.setPosition(x + 2, 76).setSize(this.hudBarWidth, 6);
      this.energyBar?.setPosition(x + 2, 76).setSize(this.hudBarWidth, 6);
      this.kaijuLabel?.setPosition(x + 2, 85).setFontSize('9px');
      this.kBg?.setPosition(x + 2, 98).setSize(this.hudBarWidth, 6);
      this.kaijuBar?.setPosition(x + 2, 98).setSize(this.hudBarWidth, 6);
      this.comboText?.setPosition(x + 2, 105).setFontSize('9.5px');
      this.statusText?.setPosition(x + 2, 117).setFontSize(isLandscapeCompact ? '9px' : '9px').setWordWrapWidth(panelW - 14);
    } else {
      const panelW = 246;
      const panelH = 200;
      this.hudPanelBg?.setPosition(12, 10).setSize(panelW, panelH);
      this.titleText?.setPosition(x, 16).setFontSize('16px').setWordWrapWidth(panelW - 22);
      this.subText?.setPosition(x, 38).setFontSize('10px').setWordWrapWidth(panelW - 22);
      this.hpLabel?.setPosition(x, 62).setFontSize('10px');
      this.hpBg?.setPosition(x, 79).setSize(this.hudBarWidth, 9);
      this.hpBar?.setPosition(x, 79).setSize(this.hudBarWidth, 9);
      this.energyLabel?.setPosition(x, 93).setFontSize('10px');
      this.eBg?.setPosition(x, 109).setSize(this.hudBarWidth, 7);
      this.energyBar?.setPosition(x, 109).setSize(this.hudBarWidth, 7);
      this.kaijuLabel?.setPosition(x, 123).setFontSize('10px');
      this.kBg?.setPosition(x, 139).setSize(this.hudBarWidth, 7);
      this.kaijuBar?.setPosition(x, 139).setSize(this.hudBarWidth, 7);
      this.comboText?.setPosition(x, 150).setFontSize('12px');
      this.statusText?.setPosition(x, 168).setFontSize('10.5px').setWordWrapWidth(panelW - 22);
    }
  }

  private drawRadar(tSec: number) {
    if (!this.radarGfx.visible) return;
    this.radarGfx.clear();
    const compact = this.scale.width < 880 || this.scale.height < 500;
    const radius = compact ? 34 : 56;

    this.radarGfx.fillStyle(0x071824, 0.86);
    this.radarGfx.fillCircle(0, 0, radius);
    this.radarGfx.lineStyle(1.5, 0x42d9f2, 0.78);
    this.radarGfx.strokeCircle(0, 0, radius);
    this.radarGfx.lineStyle(1, 0x2a697c, 0.45);
    this.radarGfx.strokeCircle(0, 0, radius * 0.58);
    this.radarGfx.lineBetween(-radius, 0, radius, 0);
    this.radarGfx.lineBetween(0, -radius, 0, radius);

    const sweep = tSec * 2.2;
    this.radarGfx.lineStyle(1.5, 0x67f2ff, 0.65);
    this.radarGfx.lineBetween(0, 0, Math.cos(sweep) * (radius - 2), Math.sin(sweep) * (radius - 2));

    const refPos = this.cameraPreset === 'explore' ? this.commanderRig.root.position : this.jaegerRig?.root.position;
    if (!refPos) return;
    const scale = compact ? 0.52 : 0.82;

    this.radarGfx.fillStyle(0x4ef2ff, 1);
    for (const p of this.pickups) {
      const rx = THREE.MathUtils.clamp((p.mesh.position.x - refPos.x) * scale, -(radius - 7), radius - 7);
      const rz = THREE.MathUtils.clamp((p.mesh.position.z - refPos.z) * scale, -(radius - 7), radius - 7);
      this.radarGfx.fillCircle(rx, rz, 2.8);
    }

    this.radarGfx.fillStyle(0xff4d36, 1);
    for (const k of this.kaijus) {
      if (k.defeated) continue;
      const rx = THREE.MathUtils.clamp((k.rig.root.position.x - refPos.x) * scale, -(radius - 5), radius - 5);
      const rz = THREE.MathUtils.clamp((k.rig.root.position.z - refPos.z) * scale, -(radius - 5), radius - 5);
      this.radarGfx.fillCircle(rx, rz, 3.8);
    }

    this.radarGfx.fillStyle(0x70ffba, 1);
    this.radarGfx.fillCircle(0, 0, 3.5);
  }

  update(time: number, delta: number) {
    if (this.gamePaused) return;
    const rawDt = Math.min(delta / 1000, 0.05);
    const tSec = time * 0.001;

    this.updateFloatingTexts(rawDt);

    // Hitstop pauses simulation briefly on heavy hits/parries for crisp impact feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      return;
    }
    const dirCfg = this.systems.getDirectorConfig();
    const dt = rawDt * Math.max(1, Math.min(4, dirCfg.timeScale || 1));

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.guardWindowTimer = Math.max(0, this.guardWindowTimer - dt);
    this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.waveModeActive && this.waveTransitionTimer > 0 && !this.missionEnded) {
      this.waveTransitionTimer = Math.max(0, this.waveTransitionTimer - dt);
      if (this.waveTransitionTimer <= 0) this.spawnNextWave();
    }
    this.attackAnim = Math.max(0, this.attackAnim - dt * 2.8);
    this.pulseAnim = Math.max(0, this.pulseAnim - dt * 2.1);
    this.hitStun = Math.max(0, this.hitStun - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.statusTimeout > 0) this.statusTimeout -= dt;

    // Periodic Builder Bots, Jaeger Modules & Port Shipments check (every 1s)
    this.systemsTickTimer += dt;
    if (this.systemsTickTimer >= 1.0) {
      this.systemsTickTimer = 0;
      const botMsgs = this.systems.tickBuilderTasks();
      const modMsgs = this.systems.tickJaegerModuleTasks();
      const shipMsgs = this.systems.tickShipments();
      if (botMsgs.length || modMsgs.length || shipMsgs.length) {
        const snapNow = this.systems.snapshot();
        this.refreshBaseWorld();
        this.jaegerRig?.applyModules(snapNow.jaegerModules[snapNow.selectedJaeger]);
        this.refreshHudCounts();
        this.panelHandle?.refreshIfOpen();
        const notice = [...botMsgs, ...modMsgs, ...shipMsgs][0];
        if (notice) this.setStatusBanner(notice, 6);
      }
    }

    // Periodic TITAN CORE autonomous supervision cycle (every 45s, non-destructive)
    this.titanCoreCycleTimer += dt;
    if (this.titanCoreCycleTimer >= 45.0) {
      this.titanCoreCycleTimer = 0;
      const cycle = this.systems.runTitanCoreCycle({
        supabaseConfigured: onlineClient.isConfigured(),
        supabaseAuthenticated: onlineClient.isAuthenticated(),
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        geminiConfigured: this.geminiAvailable
      });
      if (cycle.ran) {
        this.panelHandle?.refreshIfOpen();
      }
    }

    const activeElTag = (document.activeElement as HTMLElement | null)?.tagName;
    const isTypingInForm = activeElTag === 'INPUT' || activeElTag === 'TEXTAREA' || activeElTag === 'SELECT';

    if (this.hudOverlayEl && !isTypingInForm) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.setCameraPreset('combat', true);
      if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.setCameraPreset('hangar');
      if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.setCameraPreset('explore', true);
      if (Phaser.Input.Keyboard.JustDown(this.keys.FOUR)) this.setCameraPreset('coast', true);
      if (Phaser.Input.Keyboard.JustDown(this.keys.FIVE) || Phaser.Input.Keyboard.JustDown(this.keys.N)) {
        this.setCameraPreset(this.cameraPreset === 'heli' ? 'combat' : 'heli', true);
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.SIX) || Phaser.Input.Keyboard.JustDown(this.keys.Y)) {
        this.setCameraPreset(this.cameraPreset === 'build' ? 'combat' : 'build', true);
      }
      if (this.cameraPreset === 'build' && Phaser.Input.Keyboard.JustDown(this.keys.R)) {
        this.ewGhostRot = (this.ewGhostRot + 1) % 4;
        if (this.ewHoverCell && this.ewActiveKind) {
          const occupied = this.systems.getEarthWarsBase().some(it => it.gx === this.ewHoverCell![0] && it.gz === this.ewHoverCell![1]);
          this.earthWars.setGhost(this.ewActiveKind, this.ewHoverCell[0], this.ewHoverCell[1], this.ewGhostRot, !occupied);
        }
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.V)) {
        this.setCameraPreset(this.cameraPreset === 'explore' ? 'combat' : 'explore', true);
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.C)) this.toggleDive();
      if (Phaser.Input.Keyboard.JustDown(this.keys.B)) this.toggleSprint();
      if (Phaser.Input.Keyboard.JustDown(this.keys.M)) this.cycleSkyMood();
      if (Phaser.Input.Keyboard.JustDown(this.keys.U)) this.callHeliSupport();
      if (Phaser.Input.Keyboard.JustDown(this.keys.K)) this.callStrafingRun();
      if (Phaser.Input.Keyboard.JustDown(this.keys.L) || Phaser.Input.Keyboard.JustDown(this.keys.TAB)) {
        this.toggleLockTarget();
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.X) || Phaser.Input.Keyboard.JustDown(this.keys.J)) {
        this.performJump();
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.T)) {
        this.toggleChatDrawer();
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.O)) {
        this.panelHandle?.openPanel('admin');
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.H)) {
        this.cinemaMode = !this.cinemaMode;
        document.body.classList.toggle('cinema-mode', this.cinemaMode);
        this.hudOverlayEl.querySelector('#th-cinema')?.classList.toggle('active', this.cinemaMode);
      }
    }

    const rawX = isTypingInForm
      ? 0
      : (this.keys.A.isDown || this.keys.LEFT.isDown ? -1 : 0) + (this.keys.D.isDown || this.keys.RIGHT.isDown ? 1 : 0) + this.touchMoveX;
    const rawZ = isTypingInForm
      ? 0
      : (this.keys.W.isDown || this.keys.UP.isDown ? -1 : 0) + (this.keys.S.isDown || this.keys.DOWN.isDown ? 1 : 0) + this.touchMoveZ;
    const hasMoveInput = Math.abs(rawX) > 0.05 || Math.abs(rawZ) > 0.05;

    let moveRatio = 0;

    if (this.cameraPreset === 'explore') {
      // 3rd-person Commander exploration across the whole Shatterdome & physical 3D Shop
      if (!isTypingInForm && Phaser.Input.Keyboard.JustDown(this.keys.E)) this.triggerInteractOrCollect();

      let walking = false;
      const cPos = this.commanderRig.root.position;
      if (hasMoveInput) {
        this.camera3d.getWorldDirection(_camForward);
        _camForward.y = 0;
        if (_camForward.lengthSq() < 0.001) _camForward.set(0, 0, -1);
        _camForward.normalize();
        _camRight.set(-_camForward.z, 0, _camForward.x);
        _moveDir.set(0, 0, 0).addScaledVector(_camRight, rawX).addScaledVector(_camForward, -rawZ);
        if (_moveDir.lengthSq() > 0.001) {
          _moveDir.normalize();
          const cmdSpeed = this.sprintActive ? 11.8 : 8.4;
          const nextX = THREE.MathUtils.clamp(cPos.x + _moveDir.x * dt * cmdSpeed, -64, 64);
          const nextZ = THREE.MathUtils.clamp(cPos.z + _moveDir.z * dt * cmdSpeed, -18.0, 43.0);
          const [rx, rz] = resolveObstacles(nextX, nextZ, 0.72, this.shatterdome.obstacles);
          cPos.x = rx;
          cPos.z = rz;

          const targetAngle = Math.atan2(_moveDir.x, _moveDir.z);
          const curY = this.commanderRig.root.rotation.y;
          const diff = Math.atan2(Math.sin(targetAngle - curY), Math.cos(targetAngle - curY));
          this.commanderRig.root.rotation.y = curY + diff * Math.min(1, dt * 10);
          walking = true;
        }
      }
      const cGround = getGroundHeightAt(cPos.x, cPos.z);
      if (this.commanderVelY !== 0 || cPos.y > cGround + 0.05) {
        this.commanderVelY -= 24 * dt;
        cPos.y += this.commanderVelY * dt;
        if (cPos.y <= cGround) {
          cPos.y = cGround;
          this.commanderVelY = 0;
        }
      } else {
        cPos.y = cGround;
      }

      const swing = walking ? Math.sin(tSec * (this.sprintActive ? 13.5 : 9.5)) * 0.55 : 0;
      this.commanderRig.leftLeg.rotation.x = swing;
      this.commanderRig.rightLeg.rotation.x = -swing;
      this.commanderRig.leftArm.rotation.x = -swing * 0.7;
      this.commanderRig.rightArm.rotation.x = swing * 0.7;
      this.commanderRig.head.rotation.y = walking ? 0 : Math.sin(tSec * 0.9) * 0.16;

      if (this.jaegerRig) {
        animateJaegerRig(this.jaegerRig, tSec, 0, 0, 0, false, { hangarIdle: true });
      }
    } else if (this.jaegerRig && this.missionActive && !this.missionEnded && this.hp > 0) {
      if (!isTypingInForm) {
        if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.performPunch();
        if (Phaser.Input.Keyboard.JustDown(this.keys.G)) this.performPlasmaCannon();
        if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.performPulse();
        if (Phaser.Input.Keyboard.JustDown(this.keys.V)) this.activateOverdrive();
        if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.performDash();
        if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.triggerInteractOrCollect();
        if (Phaser.Input.Keyboard.JustDown(this.keys.Q)) {
          this.setStatusBanner(this.useInventoryItem('repairKit'));
        }
      }

      const keyGuard = !isTypingInForm && this.keys.SHIFT.isDown;
      if (keyGuard && !this.prevGuardDown) {
        this.guardWindowTimer = 0.42;
      }
      this.prevGuardDown = keyGuard;
      const isGuarding = this.guarding || keyGuard;
      const jPos = this.jaegerRig.root.position;

      if (this.dashTimer > 0) {
        const dashSpeed = this.moveSpeed * 3.1;
        let nextX = THREE.MathUtils.clamp(jPos.x + this.dashDir.x * dt * dashSpeed, -76, 76);
        let nextZ = THREE.MathUtils.clamp(jPos.z + this.dashDir.z * dt * dashSpeed, -92, 42);
        if (nextZ > -17.5) {
          [nextX, nextZ] = resolveObstacles(nextX, nextZ, 2.35, this.shatterdome.obstacles);
        }
        jPos.x = nextX;
        jPos.z = nextZ;
        moveRatio = 1.6;
      } else if (hasMoveInput) {
        this.camera3d.getWorldDirection(_camForward);
        _camForward.y = 0;
        if (_camForward.lengthSq() < 0.001) _camForward.set(0, 0, -1);
        _camForward.normalize();
        _camRight.set(-_camForward.z, 0, _camForward.x);

        _moveDir.set(0, 0, 0).addScaledVector(_camRight, rawX).addScaledVector(_camForward, -rawZ);
        if (_moveDir.lengthSq() > 0.001) {
          _moveDir.normalize();
          const underwaterMult = this.submerged ? this.systems.combatStats().underwaterSpeedBonus * 1.15 : 1.0;
          const sprintMult = this.sprintActive && !isGuarding ? 1.45 : 1.0;
          const odSpeedMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
          const speedMult = (isGuarding ? 0.5 : underwaterMult) * sprintMult * odSpeedMult;
          let nextX = THREE.MathUtils.clamp(jPos.x + _moveDir.x * dt * this.moveSpeed * speedMult, -76, 76);
          let nextZ = THREE.MathUtils.clamp(jPos.z + _moveDir.z * dt * this.moveSpeed * speedMult, -92, 42);

          if (nextZ > -17.5) {
            [nextX, nextZ] = resolveObstacles(nextX, nextZ, 2.35, this.shatterdome.obstacles);
          }

          jPos.x = nextX;
          jPos.z = nextZ;

          const targetAngle = Math.atan2(_moveDir.x, _moveDir.z);
          const curY = this.jaegerRig.root.rotation.y;
          const diff = Math.atan2(Math.sin(targetAngle - curY), Math.cos(targetAngle - curY));
          this.jaegerRig.root.rotation.y = curY + diff * Math.min(1, dt * 8.5);
          moveRatio = speedMult;
        }
      }

      const groundY = getGroundHeightAt(jPos.x, jPos.z);
      const waveY = getWaveHeightAt(jPos.x, jPos.z, tSec);
      const waterDepth = Math.max(0, waveY - groundY);
      let airborne = false;

      if (this.submerged) {
        this.jaegerVelY = 0;
        if (groundY >= SEA_LEVEL - 1.2) {
          this.submerged = false;
          this.updateEnvironmentAtmosphere(false);
          this.updateDiveButtonUi();
          jPos.y = groundY;
        } else {
          const diveY = Math.max(groundY + 0.4, Math.min(SEA_LEVEL - 3.6, groundY + 2.2));
          jPos.y = THREE.MathUtils.lerp(jPos.y, diveY, Math.min(1, dt * 4.5));
        }
      } else if (this.jaegerVelY !== 0 || jPos.y > groundY + 0.15) {
        airborne = true;
        this.jaegerVelY -= 30 * dt;
        jPos.y += this.jaegerVelY * dt;
        if (jPos.y <= groundY) {
          const hardImpact = this.jaegerVelY < -8;
          jPos.y = groundY;
          this.jaegerVelY = 0;
          airborne = false;
          if (hardImpact) {
            sfx.playFootstep(waterDepth > 0.25 && jPos.z < -18);
            this.trauma = Math.min(1, this.trauma + 0.35);
            this.spawnShockwave(jPos.x, groundY, jPos.z, 0xffaa42, 7.2);
            if (waterDepth > 0.25 && jPos.z < -18) {
              this.shatterdome.oceanSystem.spawnSplash(jPos.x, waveY + 0.2, jPos.z, 1.8);
            }
            const slamDmg = Math.round(this.attackPower * 0.45);
            for (const k of this.kaijus) {
              if (!k.defeated && jPos.distanceTo(k.rig.root.position) <= 8.5) {
                this.damageKaiju(k, slamDmg, jPos, 2.2);
              }
            }
          }
        }
      } else {
        jPos.y = THREE.MathUtils.lerp(jPos.y, groundY, Math.min(1, dt * 7.5));
      }

      this.energy = dirCfg.infiniteEnergy
        ? this.maxEnergy
        : Math.min(this.maxEnergy, this.energy + dt * this.energyRegen);
      animateJaegerRig(this.jaegerRig, tSec, moveRatio, this.attackAnim, this.pulseAnim, isGuarding, {
        inWaterDepth: waterDepth,
        submerged: this.submerged,
        airborne,
        hangarIdle: this.cameraPreset === 'hangar',
        onStepImpact: () => {
          const inSurf = waterDepth > 0.25 && jPos.z < -18;
          sfx.playFootstep(inSurf);
          if (inSurf) {
            this.shatterdome.oceanSystem.spawnSplash(jPos.x, waveY + 0.1, jPos.z, 1.05);
            this.shatterdome.oceanSystem.spawnWake(jPos.x, jPos.z, 1.45);
          }
        }
      });
      this.collectNearbyPickups(false);

      // Update Kaiju AI (Ocean emergence, surf splashes, Parry window & underwater pursuit)
      for (const k of this.kaijus) {
        if (k.defeated) continue;
        k.attackCooldown = Math.max(0, k.attackCooldown - dt);
        const kPos = k.rig.root.position;
        const dx = jPos.x - kPos.x;
        const dz = jPos.z - kPos.z;
        const dist = Math.hypot(dx, dz) || 0.001;

        const targetYaw = Math.atan2(dx, dz);
        const curYaw = k.rig.root.rotation.y;
        const yawDiff = Math.atan2(Math.sin(targetYaw - curYaw), Math.cos(targetYaw - curYaw));
        k.rig.root.rotation.y = curYaw + yawDiff * Math.min(1, dt * 5.0);

        let moving = false;
        if (k.telegraphTimer > 0) {
          k.telegraphTimer -= dt;
          if (k.telegraphTimer <= 0) {
            k.attackCooldown = 2.0;
            if (dist <= 7.5 && jPos.y < kPos.y + 4.0) {
              if (this.dashTimer > 0) {
                this.spawnFloatingText(new THREE.Vector3(jPos.x, jPos.y + 7.2, jPos.z), 'EVASIÓN!', '#6ef2ff', 1.1);
                this.setStatusBanner('EVASIÓN PERFECTA POR IMPULSO · 0 DAÑO');
              } else if (isGuarding && this.guardWindowTimer > 0) {
                k.attackCooldown = 3.2;
                this.energy = Math.min(this.maxEnergy, this.energy + 20);
                this.bumpCombo(2);
                this.chargeOverdrive(20);
                this.systems.recordParry();
                this.hitstopTimer = 0.05;
                this.trauma = Math.min(1, this.trauma + 0.38);
                sfx.playPulse();
                this.spawnShockwave(jPos.x, jPos.y, jPos.z, 0x5fe8ff, 7.6);
                this.spawnFloatingText(new THREE.Vector3(jPos.x, jPos.y + 7.8, jPos.z), '¡PARRY PERFECTO!', '#4ef7ff', 1.25);
                this.setStatusBanner('¡BLOQUEO PERFECTO! +20 ENERGÍA · +20% FURIA · KAIJU ATURDIDO');
              } else if (dirCfg.godMode) {
                this.hp = this.maxHp;
                this.spawnShockwave(jPos.x, jPos.y, jPos.z, 0x5fe8ff, 5.4);
                this.setStatusBanner('BLINDAJE INMORTAL DIRECTOR · 0 DAÑO');
              } else {
                const shieldPct = this.systems.getEarthWarsBonuses().shieldPct;
                const baseIncoming = isGuarding ? Math.max(2, Math.round(k.damage * 0.35)) : k.damage;
                const incoming = Math.max(1, Math.round(baseIncoming * (1 - shieldPct / 100)));
                this.hp = Math.max(0, this.hp - incoming);
                this.trauma = Math.min(1, this.trauma + (isGuarding ? 0.25 : 0.62));
                if (!isGuarding) this.comboCount = 0;
                sfx.playImpact(!isGuarding);
                this.spawnShockwave(jPos.x, jPos.y, jPos.z, isGuarding ? 0x45e8ff : 0xff3f24, 5.4);
                if (this.hp <= 0) {
                  this.missionEnded = true;
                  if (this.waveModeActive) this.systems.recordWaveSurvival(Math.max(1, this.waveNumber - 1), this.waveKillsRun, this.maxComboRun);
                  else this.systems.recordCombatStats(0, this.maxComboRun);
                  this.setStatusBanner(
                    this.waveModeActive
                      ? `CAÍSTE EN LA OLEADA ${this.waveNumber} · RÉCORD: OLEADA ${this.systems.snapshot().bestWave}`
                      : 'JAEGER INCAPACITADO · PULSA REINTENTAR O VUELVE AL HANGAR',
                    8
                  );
                  this.showOutcomeModal(
                    false,
                    this.waveModeActive
                      ? `Defensa terminada en la Oleada ${this.waveNumber}. Récord actual: Oleada ${this.systems.snapshot().bestWave}.`
                      : `Tu Jaeger fue superado en el Nivel ${this.currentMissionId}. Mejora blindaje, módulos o intenta un bloqueo perfecto.`,
                    []
                  );
                } else {
                  this.setStatusBanner(
                    isGuarding
                      ? `ESCUDO BLOQUEÓ EL GOLPE (-${incoming}) · INTEGRIDAD ${Math.round((this.hp / this.maxHp) * 100)}%`
                      : `IMPACTO KAIJU (-${incoming}) · INTEGRIDAD ${Math.round((this.hp / this.maxHp) * 100)}%`
                  );
                }
              }
            }
          }
        } else if (dist > 6.0) {
          moving = true;
          const step = Math.min(dist - 5.8, k.speed * dt);
          kPos.x = THREE.MathUtils.clamp(kPos.x + (dx / dist) * step, -68, 68);
          kPos.z = THREE.MathUtils.clamp(kPos.z + (dz / dist) * step, -88, 28);
          // Medium-range Category-V Kaiju energy beam attack (purple/cyan crackling ray from video!)
          if (k.rig.archetype === 'colossus' && dist > 10 && dist < 34 && this.kaijuBeamCooldown <= 0) {
            this.kaijuBeamCooldown = 7.5;
            const bStart = new THREE.Vector3(kPos.x, kPos.y + 6.4, kPos.z);
            const bEnd = new THREE.Vector3(jPos.x, jPos.y + 4.4, jPos.z);
            this.spawnBeam(bStart, bEnd, 0xbb4bff, 0.72, 0.44);
            this.spawnBeam(bStart, bEnd, 0x70f6ff, 0.3, 0.36);
            this.spawnShockwave(bEnd.x, jPos.y, bEnd.z, 0xb852ff, 6.2);
            sfx.playKaijuRoar();
            if (isGuarding && this.guardWindowTimer > 0) {
              this.energy = Math.min(this.maxEnergy, this.energy + 20);
              this.chargeOverdrive(18);
              this.systems.recordParry();
              this.spawnFloatingText(new THREE.Vector3(jPos.x, jPos.y + 7.8, jPos.z), 'RAYO DESVIADO!', '#4ef7ff', 1.2);
              this.setStatusBanner('¡RAYO KAIJU DESVIADO CON PARRY! +20 ENERGÍA · +18% FURIA');
            } else if (!dirCfg.godMode && this.dashTimer <= 0) {
              const shieldPct = this.systems.getEarthWarsBonuses().shieldPct;
              const rawBeam = isGuarding ? Math.max(3, Math.round(k.damage * 0.3)) : Math.round(k.damage * 0.65);
              const beamDmg = Math.max(1, Math.round(rawBeam * (1 - shieldPct / 100)));
              this.hp = Math.max(0, this.hp - beamDmg);
              this.trauma = Math.min(1, this.trauma + 0.45);
              this.spawnFloatingText(new THREE.Vector3(jPos.x, jPos.y + 7.2, jPos.z), `-${beamDmg}`, '#ff5c44', 1.05);
              this.setStatusBanner(`¡RAYO BIOLUMINISCENTE KAIJU! (-${beamDmg})`);
              if (this.hp <= 0) {
                this.missionEnded = true;
                if (this.waveModeActive) this.systems.recordWaveSurvival(Math.max(1, this.waveNumber - 1), this.waveKillsRun, this.maxComboRun);
                else this.systems.recordCombatStats(0, this.maxComboRun);
                this.showOutcomeModal(
                  false,
                  this.waveModeActive
                    ? `Caíste en la Oleada ${this.waveNumber}. Récord: Oleada ${this.systems.snapshot().bestWave}.`
                    : `El rayo atómico del Kaiju incapacitó tu Jaeger en el Nivel ${this.currentMissionId}.`,
                  []
                );
              }
            } else {
              this.spawnFloatingText(new THREE.Vector3(jPos.x, jPos.y + 7.2, jPos.z), 'EVASIÓN!', '#6ef2ff', 1.05);
              this.setStatusBanner('EVASIÓN DEL RAYO KAIJU');
            }
          }
        } else if (k.attackCooldown <= 0) {
          k.telegraphTimer = 0.78;
        }

        const kGroundY = getGroundHeightAt(kPos.x, kPos.z);
        const inOcean = kGroundY < SEA_LEVEL - 0.5;
        if (inOcean && this.submerged) {
          kPos.y = THREE.MathUtils.lerp(kPos.y, Math.max(kGroundY + 0.2, jPos.y), Math.min(1, dt * 3));
        } else {
          kPos.y = THREE.MathUtils.lerp(kPos.y, kGroundY, Math.min(1, dt * 5));
        }

        if (this.submerged && moveRatio > 0.1 && Math.random() < dt * 7.5) {
          this.shatterdome.oceanSystem.spawnUnderwaterBubbles(jPos.x, jPos.y + 1.8, jPos.z, 0.7);
        }

        if (moving && inOcean) {
          k.wakeTimer -= dt;
          if (k.wakeTimer <= 0) {
            k.wakeTimer = 0.45;
            if (this.submerged) {
              this.shatterdome.oceanSystem.spawnUnderwaterBubbles(kPos.x, kPos.y + 2.2, kPos.z, 1.1);
            } else {
              this.shatterdome.oceanSystem.spawnWake(kPos.x, kPos.z, 1.8);
            }
          }
        }

        const teleRatio = k.telegraphTimer > 0 ? 1 - k.telegraphTimer / 0.78 : 0;
        animateKaijuRig(k.rig, tSec, dt, moving, teleRatio, inOcean);
      }
    } else if (this.jaegerRig) {
      animateJaegerRig(this.jaegerRig, tSec, 0, 0, 0, false, { hangarIdle: this.cameraPreset === 'hangar' });
    }

    // Rotate floating supply pickups
    for (const p of this.pickups) {
      p.mesh.rotation.y = tSec * 1.8;
      p.mesh.position.y = getGroundHeightAt(p.mesh.position.x, p.mesh.position.z) + 1.0 + Math.sin(tSec * 2.6) * 0.25;
    }

    this.updateProximityPrompt();
    this.updateTargetLockVisuals(tSec);
    if (this.hudOverlayEl) {
      this.hudOverlayEl.querySelector('#th-punch')?.classList.toggle('cooling', this.attackCooldown > 0);
      this.hudOverlayEl.querySelector('#th-plasma')?.classList.toggle('cooling', this.plasmaCooldown > 0);
      this.hudOverlayEl.querySelector('#th-pulse')?.classList.toggle('cooling', this.pulseCooldown > 0);
      this.hudOverlayEl.querySelector('#th-dash')?.classList.toggle('cooling', this.dashCooldown > 0);
      this.hudOverlayEl.querySelector('#th-strafing')?.classList.toggle('cooling', this.strafingCooldown > 0);
      this.hudOverlayEl.querySelector('#th-heli')?.classList.toggle('cooling', this.heliCooldown > 0);
      this.hudOverlayEl.querySelector('#th-heli')?.classList.toggle('active', this.heliSupportTimer > 0);
    }

    // Update Pacific Rim Tactical Compass, SVG Limb-Integrity Paper-Doll & Objectives (throttled ~12Hz)
    if (tSec - this.lastHudTick > 0.08) {
      this.lastHudTick = tSec;
      const hpPct = Math.round(Math.max(0, this.hp / Math.max(1, this.maxHp)) * 100);
      const enPct = Math.round(Math.max(0, this.energy / Math.max(1, this.maxEnergy)) * 100);
      const limbCol = (thr: number) => (hpPct <= thr * 0.45 ? '#ff4036' : hpPct <= thr ? '#f2b705' : '#dff6ff');

      if (this.paperDollEl) {
        const pdName = this.paperDollEl.querySelector('#th-pd-name');
        const pdHpTxt = this.paperDollEl.querySelector('#th-pd-hp-txt');
        const pdHpBar = this.paperDollEl.querySelector('#th-pd-hp-bar') as HTMLElement | null;
        const pdEnTxt = this.paperDollEl.querySelector('#th-pd-en-txt');
        const pdEnBar = this.paperDollEl.querySelector('#th-pd-en-bar') as HTMLElement | null;
        if (pdName) pdName.textContent = JAEGERS[this.systems.snapshot().selectedJaeger].name;
        if (pdHpTxt) pdHpTxt.textContent = `${hpPct}%`;
        if (pdHpBar) {
          pdHpBar.style.width = `${hpPct}%`;
          pdHpBar.style.background = hpPct <= 30 ? '#ff4036' : hpPct <= 60 ? '#f2b705' : '#3ee6a8';
        }
        if (pdEnTxt) pdEnTxt.textContent = `${enPct}%`;
        if (pdEnBar) pdEnBar.style.width = `${enPct}%`;
        const odPct = this.overdriveTimer > 0 ? Math.round((this.overdriveTimer / 8.0) * 100) : Math.round(this.overdriveCharge);
        const pdOdTxt = this.paperDollEl.querySelector('#th-pd-od-txt');
        const pdOdBar = this.paperDollEl.querySelector('#th-pd-od-bar') as HTMLElement | null;
        if (pdOdTxt) pdOdTxt.textContent = this.overdriveTimer > 0 ? `ACTIVA ${this.overdriveTimer.toFixed(1)}s` : `${odPct}%`;
        if (pdOdBar) pdOdBar.style.width = `${odPct}%`;
        const odBtn = this.hudOverlayEl?.querySelector('#th-overdrive');
        const odBtnPct = this.hudOverlayEl?.querySelector('#th-od-pct');
        if (odBtnPct) odBtnPct.textContent = this.overdriveTimer > 0 ? `${this.overdriveTimer.toFixed(0)}s` : `${odPct}%`;
        odBtn?.classList.toggle('ready', this.overdriveCharge >= 100 || this.overdriveTimer > 0);
        this.paperDollEl.querySelector('#pd-head')?.setAttribute('fill', limbCol(70));
        this.paperDollEl.querySelector('#pd-torso')?.setAttribute('fill', limbCol(65));
        this.paperDollEl.querySelector('#pd-larm')?.setAttribute('fill', limbCol(55));
        this.paperDollEl.querySelector('#pd-rarm')?.setAttribute('fill', limbCol(50));
        this.paperDollEl.querySelector('#pd-lleg')?.setAttribute('fill', limbCol(45));
        this.paperDollEl.querySelector('#pd-rleg')?.setAttribute('fill', limbCol(45));
        this.paperDollEl.querySelector('#pd-core')?.setAttribute('fill', this.overdriveTimer > 0 ? '#ffd24d' : enPct > 25 ? '#48f2ff' : '#ff6b42');
      }

      if (this.compassEl) {
        this.camera3d.getWorldDirection(_camForward);
        const headingDeg = ((Math.atan2(_camForward.x, -_camForward.z) * 180) / Math.PI + 360) % 360;
        const degEl = this.compassEl.querySelector('#th-compass-deg');
        if (degEl) degEl.textContent = `${Math.round(headingDeg).toString().padStart(3, '0')}°`;
        const blip = this.compassEl.querySelector('#th-compass-blip') as HTMLElement | null;
        const tgt = this.getLockedKaiju() || this.kaijus.find(k => !k.defeated);
        if (blip && tgt && this.jaegerRig) {
          const dx = tgt.rig.root.position.x - this.camera3d.position.x;
          const dz = tgt.rig.root.position.z - this.camera3d.position.z;
          const tDeg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
          let rel = ((tDeg - headingDeg + 540) % 360) - 180;
          rel = THREE.MathUtils.clamp(rel, -80, 80);
          blip.style.left = `${50 + (rel / 80) * 44}%`;
          blip.style.opacity = '1';
        } else if (blip) {
          blip.style.opacity = '0';
        }
      }

      if (this.objectivesEl) {
        const total = this.kaijus.length;
        const defeated = this.kaijus.filter(k => k.defeated).length;
        const objCnt = this.objectivesEl.querySelector('#th-obj-count');
        const objFill = this.objectivesEl.querySelector('#th-obj-bar-fill') as HTMLElement | null;
        const objSq = this.objectivesEl.querySelector('#th-obj-squad');
        const objVt = this.objectivesEl.querySelector('#th-obj-vtol');
        if (objCnt) objCnt.textContent = `${defeated}/${total}`;
        if (objFill) objFill.style.width = `${total ? Math.round(((total - defeated) / total) * 100) : 0}%`;
        if (objSq) objSq.textContent = `ESCUADRA: ${this.allies.length} ALIADO`;
        if (objVt) objVt.textContent = this.heliSupportTimer > 0 ? `VTOL x3: FUEGO (${Math.ceil(this.heliSupportTimer)}s)` : `VTOL x${this.vtols.length}: ÓRBITA`;
      }

      if (this.heliHudEl && this.cameraPreset === 'heli') {
        const hhStatus = this.heliHudEl.querySelector('#th-hh-status');
        const hhAlt = this.heliHudEl.querySelector('#th-hh-alt');
        const hhDist = this.heliHudEl.querySelector('#th-hh-dist');
        const lead = this.vtols[0];
        const tgt = this.getLockedKaiju() || this.kaijus.find(k => !k.defeated);
        if (hhStatus) {
          hhStatus.textContent = this.heliSupportTimer > 0 ? `FUEGO DE APOYO (${Math.ceil(this.heliSupportTimer)}s)` : 'ÓRBITA DE PATRULLA';
          hhStatus.classList.toggle('firing', this.heliSupportTimer > 0);
        }
        if (hhAlt && lead) hhAlt.textContent = `ALT: ${Math.round(lead.group.position.y)}m`;
        if (hhDist) {
          hhDist.textContent = tgt && lead ? `OBJ: ${Math.round(lead.group.position.distanceTo(tgt.rig.root.position))}m` : 'OBJ: SIN AMENAZA';
        }
        this.heliHudEl.querySelector('#th-hh-fire')?.classList.toggle('cooling', this.heliCooldown > 0);
        this.heliHudEl.querySelector('#th-hh-strike')?.classList.toggle('cooling', this.strafingCooldown > 0);
      }
    }

    // Update HUD bars, Combo Rank & radar
    this.hpBar.width = this.hudBarWidth * Math.max(0, this.hp) / Math.max(1, this.maxHp);
    this.energyBar.width = this.hudBarWidth * Math.max(0, this.energy) / Math.max(1, this.maxEnergy);
    const totalKaijuHp = this.kaijus.reduce((acc, k) => acc + (k.defeated ? 0 : k.hp), 0);
    const totalKaijuMax = this.kaijus.reduce((acc, k) => acc + k.maxHp, 0) || 1;
    this.kaijuBar.width = this.kaijus.length ? this.hudBarWidth * Math.max(0, totalKaijuHp) / totalKaijuMax : 0;

    if (this.comboText) {
      if (this.comboCount >= 2) {
        const { rank, mult } = this.getComboRank(this.comboCount);
        this.comboText.setText(`COMBO ${this.comboCount}x · RANGO ${rank} (+${Math.round((mult - 1) * 100)}% DAÑO)`);
      } else {
        this.comboText.setText('');
      }
    }

    this.drawRadar(tSec);
  }

  private syncEarthWarsVisuals() {
    this.earthWars?.syncItems(this.systems.getEarthWarsBase(), this.ewSelectedId);
  }

  private scheduleCloudSync() {
    if (!this.googleUser || !this.googleUser.emailVerified) return;
    if (this.cloudSaveTimer !== null) {
      window.clearTimeout(this.cloudSaveTimer);
    }
    this.cloudSaveTimer = window.setTimeout(() => {
      this.cloudSaveTimer = null;
      const snap = this.systems.snapshot();
      const items = this.systems.getEarthWarsBase();
      const baseLvl = this.systems.getBaseLevel();
      void saveCloudBaseLayout(items, baseLvl).catch(err => {
        console.warn('No se pudo sincronizar la base en la nube:', err);
      });
      void saveCloudSave({
        selectedJaeger: snap.selectedJaeger,
        completedMissions: snap.completedMissions.length,
        baseLevel: baseLvl,
        alloy: snap.resources.alloy,
        energy: snap.resources.energy,
        credits: snap.resources.credits,
        allianceTag: snap.alliance.tag || 'PPDC',
        totalKills: snap.totalKaijusDefeated
      }).catch(err => {
        console.warn('No se pudo sincronizar el guardado en la nube:', err);
      });
    }, 1800);
  }

  private async handleGoogleAuthClick() {
    try {
      if (this.googleUser) {
        await signOutGoogle();
        this.setStatusBanner('Sesión de Google cerrada.', 3.5);
      } else {
        const user = await signInWithGoogle();
        this.setStatusBanner(`Bienvenido, ${user.displayName || user.email || 'Piloto'}. Progreso y chat en vivo activos.`, 5);
        this.scheduleCloudSync();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      this.setStatusBanner(`Error Google Auth: ${msg}`, 5);
    }
  }

  private updateGoogleUi() {
    const user = this.googleUser;
    const shortName = user
      ? (user.displayName || user.email?.split('@')[0] || 'Piloto').slice(0, 14)
      : '';
    const menuBtn = document.getElementById('tm-google-btn');
    if (menuBtn) {
      menuBtn.textContent = user ? `✓ ${shortName}` : 'G ENTRAR CON GOOGLE';
      menuBtn.classList.toggle('signed-in', Boolean(user));
    }
    const hudBtn = document.getElementById('th-google-btn');
    if (hudBtn) {
      hudBtn.textContent = user ? `✓ ${shortName}` : 'G GOOGLE';
      hudBtn.classList.toggle('signed-in', Boolean(user));
    }
    const authBar = document.getElementById('th-chat-auth-bar');
    if (authBar) {
      const needsAuth = !user && (this.chatChannel === 'global' || this.chatChannel === 'alliance');
      authBar.hidden = !needsAuth;
    }
  }

  private renderEwBuildBar() {
    if (!this.ewBuildBarEl) return;
    const snap = this.systems.snapshot();
    const ewB = this.systems.getEarthWarsBonuses();
    const cards = EARTH_WARS_CATALOG.map((c) => {
      const cost = getEarthWarsCost(c.kind, 1);
      const affordable = snap.director?.freeSandbox || (snap.resources.alloy >= cost.alloy && snap.resources.energy >= cost.energy);
      const active = this.ewActiveKind === c.kind;
      return `<button type="button" class="th-ew-card ${active ? 'active' : ''} ${affordable ? '' : 'locked'}" data-ew-kind="${c.kind}" title="${c.desc}">
        <span class="th-ew-dot" style="background:${c.accentHex}"></span>
        <b>${c.shortName}</b>
        <small>${cost.alloy} AL · ${cost.energy} EN</small>
      </button>`;
    }).join('');
    this.ewBuildBarEl.innerHTML = `
      <div class="th-ew-meta">
        <span><b>CONSTRUCTOR 3D</b> · ${this.systems.getEarthWarsBase().length}/60 · +${ewB.alloyPerMin} AL/m · +${ewB.energyPerMin} EN/m · ESCUDO ${ewB.shieldPct}% · CURA +${ewB.healPerSec}/s</span>
        <div class="th-ew-actions">
          <button type="button" id="th-ew-rot">↻ ROTAR [R]</button>
          <button type="button" id="th-ew-clear">${this.ewActiveKind || this.ewMovingId ? 'SELECCIONAR' : 'MODO SELECCIÓN'}</button>
          <button type="button" id="th-ew-exit" class="primary">LISTO [Y]</button>
        </div>
      </div>
      <div class="th-ew-strip">${cards}</div>`;

    this.ewBuildBarEl.querySelectorAll('[data-ew-kind]').forEach(btn => {
      btn.addEventListener('click', () => {
        const kind = btn.getAttribute('data-ew-kind') as EarthWarsStructureKind;
        this.ewMovingId = null;
        this.ewActiveKind = this.ewActiveKind === kind ? null : kind;
        this.earthWars.setGhost(null, 0, 0, 0, false);
        this.renderEwBuildBar();
      });
    });
    this.ewBuildBarEl.querySelector('#th-ew-rot')?.addEventListener('click', () => {
      this.ewGhostRot = (this.ewGhostRot + 1) % 4;
      if (this.ewHoverCell && this.ewActiveKind) {
        const occupied = this.systems.getEarthWarsBase().some(it => it.gx === this.ewHoverCell![0] && it.gz === this.ewHoverCell![1]);
        this.earthWars.setGhost(this.ewActiveKind, this.ewHoverCell[0], this.ewHoverCell[1], this.ewGhostRot, !occupied);
      }
      this.setStatusBanner(`Rotación de plano: ${this.ewGhostRot * 90}°`, 2);
    });
    this.ewBuildBarEl.querySelector('#th-ew-clear')?.addEventListener('click', () => {
      this.ewActiveKind = null;
      this.ewMovingId = null;
      this.earthWars.setGhost(null, 0, 0, 0, false);
      this.renderEwBuildBar();
    });
    this.ewBuildBarEl.querySelector('#th-ew-exit')?.addEventListener('click', () => {
      this.setCameraPreset('combat', true);
    });
  }

  private renderEwInspector() {
    if (!this.ewInspectorEl) return;
    if (this.cameraPreset !== 'build' || !this.ewSelectedId) {
      this.ewInspectorEl.hidden = true;
      return;
    }
    const item = this.systems.getEarthWarsBase().find(i => i.id === this.ewSelectedId);
    if (!item) {
      this.ewSelectedId = null;
      this.ewInspectorEl.hidden = true;
      return;
    }
    const entry = EARTH_WARS_CATALOG_MAP[item.kind as EarthWarsStructureKind];
    if (!entry) {
      this.ewInspectorEl.hidden = true;
      return;
    }
    const nextCost = getEarthWarsCost(item.kind as EarthWarsStructureKind, item.level + 1);
    const refund = getEarthWarsCost(item.kind as EarthWarsStructureKind, item.level);
    this.ewInspectorEl.hidden = false;
    this.ewInspectorEl.innerHTML = `
      <div class="th-ewi-head">
        <div>
          <small>NV.${item.level} · CELDA [${item.gx},${item.gz}]</small>
          <b>${entry.name}</b>
        </div>
        <button type="button" id="th-ewi-close">×</button>
      </div>
      <p>${entry.desc}</p>
      <div class="th-ewi-btns">
        <button type="button" id="th-ewi-upg" class="primary">⬆ MEJORAR (${nextCost.alloy} AL · ${nextCost.energy} EN)</button>
        <button type="button" id="th-ewi-rot">↻ ROTAR 90°</button>
        <button type="button" id="th-ewi-move">${this.ewMovingId === item.id ? 'CANCELAR MOVER' : '⇄ MOVER'}</button>
        <button type="button" id="th-ewi-del" class="danger">✕ DEMOLER (+${Math.round(refund.alloy * 0.6)} AL)</button>
      </div>`;

    this.ewInspectorEl.querySelector('#th-ewi-close')?.addEventListener('click', () => {
      this.ewSelectedId = null;
      this.ewMovingId = null;
      this.syncEarthWarsVisuals();
      this.renderEwInspector();
    });
    this.ewInspectorEl.querySelector('#th-ewi-upg')?.addEventListener('click', () => {
      const res = this.systems.upgradeEarthWarsStructure(item.id);
      this.setStatusBanner(res.msg, 3.5);
      if (res.ok) {
        sfx.playRadioChime();
        this.syncEarthWarsVisuals();
        this.scheduleCloudSync();
        this.renderEwInspector();
        this.renderEwBuildBar();
      }
    });
    this.ewInspectorEl.querySelector('#th-ewi-rot')?.addEventListener('click', () => {
      const res = this.systems.rotateEarthWarsStructure(item.id);
      this.setStatusBanner(res.msg, 2.5);
      if (res.ok) {
        this.syncEarthWarsVisuals();
        this.scheduleCloudSync();
      }
    });
    this.ewInspectorEl.querySelector('#th-ewi-move')?.addEventListener('click', () => {
      this.ewActiveKind = null;
      this.ewMovingId = this.ewMovingId === item.id ? null : item.id;
      this.earthWars.setGhost(null, 0, 0, 0, false);
      this.renderEwInspector();
      this.renderEwBuildBar();
      if (this.ewMovingId) {
        this.setStatusBanner('Haz clic en una casilla verde libre para mover la estructura.', 4);
      }
    });
    this.ewInspectorEl.querySelector('#th-ewi-del')?.addEventListener('click', () => {
      const res = this.systems.demolishEarthWarsStructure(item.id);
      this.setStatusBanner(res.msg, 3.5);
      if (res.ok) {
        this.ewSelectedId = null;
        this.ewMovingId = null;
        this.syncEarthWarsVisuals();
        this.scheduleCloudSync();
        this.renderEwInspector();
        this.renderEwBuildBar();
      }
    });
  }

  private toggleChatDrawer(force?: boolean) {
    this.chatOpen = force !== undefined ? force : !this.chatOpen;
    if (this.chatDrawerEl) this.chatDrawerEl.hidden = !this.chatOpen;
    this.hudOverlayEl?.querySelector('#th-chat-btn')?.classList.toggle('active', this.chatOpen);
    this.updateGoogleUi();
    if (this.chatOpen) {
      this.restartChatSubscription();
      this.renderChatMessages();
    } else {
      this.chatUnsub?.();
      this.chatUnsub = null;
    }
  }

  private restartChatSubscription() {
    this.chatUnsub?.();
    this.chatUnsub = null;
    this.updateGoogleUi();
    if (this.chatChannel === 'titan' || !this.googleUser) return;
    try {
      this.chatUnsub = subscribeChatChannel(this.chatChannel, (msgs) => {
        this.chatMessages = msgs;
        this.renderChatMessages();
      });
    } catch (err) {
      console.warn('Chat subscription error:', err);
    }
  }

  private renderChatMessages() {
    const log = document.getElementById('th-chat-log');
    if (!log) return;
    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (this.chatChannel === 'titan') {
      log.innerHTML = this.chatLocalMessages
        .map(m => `<div class="th-chat-msg ${m.tag === 'IA' ? 'ai' : ''}"><b>${escapeHtml(m.author)}</b> <span>[${escapeHtml(m.tag)}]</span><p>${escapeHtml(m.text)}</p></div>`)
        .join('');
    } else if (!this.googleUser) {
      log.innerHTML = `<div class="th-chat-empty">El canal ${this.chatChannel.toUpperCase()} está sincronizado en tiempo real con Firestore. Pulsa <b>G ENTRAR</b> arriba para conectarte con tu cuenta de Google.</div>`;
    } else if (this.chatMessages.length === 0) {
      log.innerHTML = `<div class="th-chat-empty">Sin mensajes aún en ${this.chatChannel.toUpperCase()}. ¡Envía el primero!</div>`;
    } else {
      log.innerHTML = this.chatMessages
        .map(m => `<div class="th-chat-msg ${m.uid === this.googleUser?.uid ? 'mine' : ''}"><b>${escapeHtml(m.authorName)}</b> <span>[${escapeHtml(m.authorTag)}]</span><p>${escapeHtml(m.text)}</p></div>`)
        .join('');
    }
    log.scrollTop = log.scrollHeight;
  }

  private async handleChatSubmit() {
    const input = document.getElementById('th-chat-input') as HTMLInputElement | null;
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';

    // Handle @titan AI queries from any channel
    if (text.toLowerCase().startsWith('@titan')) {
      const prompt = text.slice(6).trim() || 'Diagnostica mi base y sugiere mejoras';
      this.chatLocalMessages.push({
        author: this.googleUser?.displayName || 'Comandante',
        tag: 'CMD',
        text
      });
      this.chatChannel = 'titan';
      this.chatDrawerEl?.querySelectorAll('[data-ch]').forEach(b => b.classList.toggle('active', b.getAttribute('data-ch') === 'titan'));
      this.updateGoogleUi();
      this.renderChatMessages();
      try {
        const resp = await fetchWithTimeout('/api/titan-core/interpret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: prompt,
            role: this.systems.getTitanCoreState().activeRole,
            worldContext: {
              baseLevel: this.systems.getBaseLevel(),
              unlockedMission: this.systems.snapshot().unlockedMissions
            }
          })
        });
        const data = await resp.json();
        this.chatLocalMessages.push({
          author: 'TITAN CORE IA',
          tag: 'IA',
          text: String(data.summary || data.message || 'Orden procesada.')
        });
      } catch {
        this.chatLocalMessages.push({
          author: 'TITAN CORE IA',
          tag: 'IA',
          text: 'Sin conexión al servidor IA. Usa /estado, /base, /jaeger o abre IA CENTRAL.'
        });
      }
      if (this.chatLocalMessages.length > 40) this.chatLocalMessages = this.chatLocalMessages.slice(-40);
      this.renderChatMessages();
      return;
    }

    if (this.chatChannel === 'titan') {
      const res = this.systems.postTacticalMessage(text);
      this.chatLocalMessages.push({
        author: res.entry?.author || 'Comandante',
        tag: text.startsWith('/') ? 'SYS' : 'CMD',
        text: res.entry?.body || res.msg
      });
      if (this.chatLocalMessages.length > 40) this.chatLocalMessages = this.chatLocalMessages.slice(-40);
      this.renderChatMessages();
      return;
    }

    if (!this.googleUser) {
      this.setStatusBanner('Inicia sesión con Google para enviar mensajes en vivo.', 4);
      return;
    }
    try {
      const tag = this.systems.snapshot().alliance.tag || 'PPDC';
      await sendChatMessage(this.chatChannel, text, tag);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al enviar mensaje.';
      this.setStatusBanner(msg, 4.5);
    }
  }
}

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'game-root',
  width: innerWidth,
  height: innerHeight,
  transparent: true,
  scene: [TitanesScene],
  scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, pixelArt: false }
});
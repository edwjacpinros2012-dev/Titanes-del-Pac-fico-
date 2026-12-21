import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { handleFirestoreError, OperationType } from './firebaseErrors';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type LiveChatChannel = 'global' | 'alliance' | 'titan';

export interface LiveChatMessage {
  id: string;
  uid: string;
  authorName: string;
  authorTag: string;
  channel: LiveChatChannel;
  text: string;
  createdAtMs: number;
}

export interface CloudBaseItem {
  id: string;
  kind: string;
  gx: number;
  gz: number;
  level: number;
  rotSteps: number;
}

export interface CloudSavePayload {
  selectedJaeger: string;
  completedMissions: number;
  baseLevel: number;
  alloy: number;
  energy: number;
  credits: number;
  allianceTag?: string;
  totalKills?: number;
}

let connectionTested = false;
async function testConnection() {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function subscribeAuth(cb: (user: User | null, ready: boolean) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    cb(user, true);
  });
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  await ensureUserProfiles(user);
  return user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfiles(user: User): Promise<void> {
  const uid = user.uid;
  const safeName = (user.displayName || user.email?.split('@')[0] || 'Piloto PPDC').trim().slice(0, 80);
  const safeCallsign = safeName.slice(0, 40);
  const safePhoto = (user.photoURL || '').slice(0, 500);
  const safeEmail = (user.email || '').slice(0, 200);

  if (!safeEmail || !user.emailVerified) return;

  const privPath = `users/${uid}/private/profile`;
  try {
    const privRef = doc(db, 'users', uid, 'private', 'profile');
    const existing = await getDoc(privRef);
    if (!existing.exists()) {
      await setDoc(privRef, {
        uid,
        email: safeEmail,
        displayName: safeName,
        photoURL: safePhoto,
        role: 'player',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        privRef,
        {
          uid,
          email: safeEmail,
          displayName: safeName,
          photoURL: safePhoto,
          role: 'player',
          createdAt: existing.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privPath);
  }

  const pubPath = `users/${uid}/public/card`;
  try {
    const pubRef = doc(db, 'users', uid, 'public', 'card');
    const pubExisting = await getDoc(pubRef);
    if (!pubExisting.exists()) {
      await setDoc(pubRef, {
        uid,
        callsign: safeCallsign,
        baseLevel: 1,
        totalKills: 0,
        allianceTag: 'PPDC',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pubPath);
  }
}

export async function saveCloudSave(payload: CloudSavePayload): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const path = `users/${uid}/saves/main`;
  try {
    await setDoc(doc(db, 'users', uid, 'saves', 'main'), {
      uid,
      selectedJaeger: String(payload.selectedJaeger || 'gipsy').slice(0, 40),
      completedMissions: Math.max(0, Math.floor(payload.completedMissions || 0)),
      baseLevel: Math.max(1, Math.floor(payload.baseLevel || 1)),
      alloy: Math.max(0, Math.floor(payload.alloy || 0)),
      energy: Math.max(0, Math.floor(payload.energy || 0)),
      credits: Math.max(0, Math.floor(payload.credits || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  const pubPath = `users/${uid}/public/card`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'public', 'card'),
      {
        uid,
        callsign: (user.displayName || user.email?.split('@')[0] || 'Piloto PPDC').slice(0, 40),
        baseLevel: Math.max(1, Math.floor(payload.baseLevel || 1)),
        totalKills: Math.max(0, Math.floor(payload.totalKills || 0)),
        allianceTag: String(payload.allianceTag || 'PPDC').slice(0, 8),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pubPath);
  }
}

export async function saveCloudBaseLayout(items: CloudBaseItem[], baseLevel: number): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const safeItems = items.slice(0, 60).map((it) => ({
    id: String(it.id).slice(0, 48),
    kind: String(it.kind).slice(0, 32),
    gx: Math.max(-12, Math.min(12, Math.floor(it.gx))),
    gz: Math.max(-8, Math.min(12, Math.floor(it.gz))),
    level: Math.max(1, Math.min(20, Math.floor(it.level))),
    rotSteps: Math.max(0, Math.min(3, Math.floor(it.rotSteps) % 4)),
  }));
  const path = `users/${uid}/base/layout`;
  try {
    await setDoc(doc(db, 'users', uid, 'base', 'layout'), {
      uid,
      items: safeItems,
      baseLevel: Math.max(1, Math.floor(baseLevel || 1)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudBaseLayout(): Promise<CloudBaseItem[] | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const uid = user.uid;
  const path = `users/${uid}/base/layout`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'base', 'layout'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return Array.isArray(data.items) ? (data.items as CloudBaseItem[]) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeChatChannel(
  channel: LiveChatChannel,
  onMessages: (messages: LiveChatMessage[]) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user) {
    onMessages([]);
    return () => {};
  }
  const path = 'chat_messages';
  const q = query(
    collection(db, path),
    where('channel', '==', channel),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: LiveChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | null | undefined;
          return {
            id: d.id,
            uid: String(data.uid || ''),
            authorName: String(data.authorName || 'Piloto'),
            authorTag: String(data.authorTag || 'PPDC'),
            channel: (data.channel || channel) as LiveChatChannel,
            text: String(data.text || ''),
            createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendChatMessage(
  channel: LiveChatChannel,
  text: string,
  authorTag = 'PPDC'
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Inicia sesión con Google para enviar mensajes en el chat en vivo.');
  }
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 280);
  if (!clean) return;
  const path = 'chat_messages';
  try {
    await addDoc(collection(db, path), {
      uid: user.uid,
      authorName: (user.displayName || user.email?.split('@')[0] || 'Piloto').trim().slice(0, 60),
      authorTag: authorTag.trim().slice(0, 16) || 'PPDC',
      channel,
      text: clean,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

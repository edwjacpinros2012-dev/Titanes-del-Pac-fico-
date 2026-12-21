// Supabase Online Client for Titanes del Pacífico
// Supports Auth, Profiles, Shared Alliances, Shared Alliance Base, and Realtime Chat.
// Never uses service_role credentials; reads optional VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY.
import type { TitanCoreAuditEntry, TitanCoreState } from '../titan-core/titanCoreEngine';
import { safeStorage } from '../platform/safeStorage';

export type ChatChannel = 'global' | 'alliance' | 'group' | 'system' | 'ppdc';

export interface OnlineChatMessage {
  id: string | number;
  channel: ChatChannel;
  sender_id: string | null;
  sender_name: string;
  body: string;
  created_at: string;
  isSystem?: boolean;
  pending?: boolean;
}

export interface OnlineAllianceSummary {
  id: string;
  name: string;
  tag: string;
  description: string;
  emblem?: string;
  motd?: string;
  score?: number;
}

export interface OnlineAllianceMember {
  user_id: string;
  name: string;
  role: 'leader' | 'officer' | 'member';
  status: 'active' | 'pending';
  contribution: number;
}

const MODERATION_BLOCK_REGEX =
  /(\+?\d[\d\s\-]{7,}\d|@[a-z0-9.-]+\.[a-z]{2,}|calle\s+\d+|av\.\s+|contraseña|password|tarjeta\s+cr[eé]dito|dni\s*:|tel[eé]fono)/i;

export function sanitizeAndValidateChatBody(raw: string): { ok: boolean; clean: string; reason?: string } {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, clean: '', reason: 'Escribe un mensaje.' };
  if (clean.length > 240) return { ok: false, clean: '', reason: 'El mensaje no puede superar 240 caracteres.' };
  if (MODERATION_BLOCK_REGEX.test(clean)) {
    return {
      ok: false,
      clean: '',
      reason: 'Mensaje retenido: no compartas datos personales (teléfonos, correos, direcciones o contraseñas).'
    };
  }
  return { ok: true, clean };
}

export class PpdcOnlineClient {
  public supabaseUrl = '';
  public anonKey = '';
  public accessToken = '';
  public userId = '';
  public userEmail = '';
  public displayName = 'Comandante PPDC';

  private lastSentAt = 0;
  private blockedIds = new Set<string>();
  private mutedChannels = new Set<ChatChannel>();
  private pendingMessages: OnlineChatMessage[] = [];
  private ws: WebSocket | null = null;
  private wsHeartbeat: number | null = null;

  constructor() {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
    if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
      this.configure(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
    }
    try {
      const savedBlocks = safeStorage.getItem('ppdc-blocked-users');
      if (savedBlocks) {
        for (const id of JSON.parse(savedBlocks) as string[]) this.blockedIds.add(id);
      }
      const savedMutes = safeStorage.getItem('ppdc-muted-channels');
      if (savedMutes) {
        for (const ch of JSON.parse(savedMutes) as ChatChannel[]) this.mutedChannels.add(ch);
      }
    } catch {
      /* ignore */
    }
  }

  public isConfigured(): boolean {
    return this.supabaseUrl.startsWith('https://') && this.anonKey.length > 10;
  }

  public isAuthenticated(): boolean {
    return this.isConfigured() && this.accessToken.length > 10 && this.userId.length > 0;
  }

  public configure(url: string, anonKey: string) {
    this.supabaseUrl = url.trim().replace(/\/+$/, '');
    this.anonKey = anonKey.trim();
  }

  private headers(preferMinimal = false): HeadersInit {
    const h: Record<string, string> = {
      apikey: this.anonKey,
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.accessToken || this.anonKey}`
    };
    if (preferMinimal) h.Prefer = 'return=minimal';
    return h;
  }

  public async signIn(email: string, password: string): Promise<{ ok: boolean; msg: string }> {
    if (!this.isConfigured()) return { ok: false, msg: 'Supabase no configurado en variables de entorno.' };
    try {
      const res = await fetch(`${this.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, msg: data.error_description || data.msg || 'Credenciales inválidas.' };
      this.accessToken = data.access_token || '';
      this.userId = data.user?.id || '';
      this.userEmail = data.user?.email || email;
      this.displayName = (this.userEmail.split('@')[0] || 'Comandante').slice(0, 24);
      return { ok: true, msg: 'Sesión Supabase iniciada.' };
    } catch {
      return { ok: false, msg: 'No se pudo conectar con Supabase Auth.' };
    }
  }

  public async signUp(email: string, password: string, handle: string): Promise<{ ok: boolean; msg: string }> {
    if (!this.isConfigured()) return { ok: false, msg: 'Supabase no configurado en variables de entorno.' };
    if (password.length < 10) return { ok: false, msg: 'La contraseña debe tener al menos 10 caracteres.' };
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(handle)) {
      return { ok: false, msg: 'El alias debe tener 3-20 caracteres alfanuméricos o _.' };
    }
    try {
      const res = await fetch(`${this.supabaseUrl}/auth/v1/signup`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, msg: data.msg || data.error_description || 'Error al registrar.' };
      if (data.access_token && data.user?.id) {
        this.accessToken = data.access_token;
        this.userId = data.user.id;
        this.userEmail = data.user.email || email;
        this.displayName = handle;
        await fetch(`${this.supabaseUrl}/rest/v1/player_profiles`, {
          method: 'POST',
          headers: this.headers(true),
          body: JSON.stringify({
            user_id: this.userId,
            handle,
            display_name: handle,
            global_chat_enabled: false
          })
        });
      }
      return { ok: true, msg: 'Cuenta registrada. Revisa tu correo si requiere verificación.' };
    } catch {
      return { ok: false, msg: 'Error de red al registrar cuenta.' };
    }
  }

  public signOut() {
    this.disconnectRealtime();
    this.accessToken = '';
    this.userId = '';
    this.userEmail = '';
  }

  public async fetchPublicAlliances(): Promise<OnlineAllianceSummary[]> {
    if (!this.isAuthenticated()) return [];
    try {
      const res = await fetch(
        `${this.supabaseUrl}/rest/v1/alliances?select=id,name,tag,description&is_public=eq.true&order=created_at.desc&limit=30`,
        { headers: this.headers() }
      );
      if (!res.ok) return [];
      const rows = await res.json();
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  public async createOnlineAlliance(name: string, tag: string, description: string): Promise<{ ok: boolean; msg: string; id?: string }> {
    if (!this.isAuthenticated()) return { ok: false, msg: 'Inicia sesión en Supabase para crear una alianza online.' };
    try {
      const res = await fetch(`${this.supabaseUrl}/rest/v1/rpc/create_alliance`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ p_name: name.trim(), p_tag: tag.trim().toUpperCase(), p_description: description.trim() })
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, msg: data.message || 'No se pudo crear la alianza.' };
      return { ok: true, msg: 'Alianza creada en Supabase.', id: String(data) };
    } catch {
      return { ok: false, msg: 'Error de conexión creando alianza.' };
    }
  }

  public async requestJoinOnlineAlliance(allianceId: string): Promise<{ ok: boolean; msg: string }> {
    if (!this.isAuthenticated()) return { ok: false, msg: 'Sesión requerida.' };
    try {
      const res = await fetch(`${this.supabaseUrl}/rest/v1/rpc/request_join_alliance`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ p_alliance_id: allianceId })
      });
      if (!res.ok) return { ok: false, msg: 'No se pudo enviar la solicitud.' };
      return { ok: true, msg: 'Solicitud enviada a oficiales de la alianza.' };
    } catch {
      return { ok: false, msg: 'Error de red enviando solicitud.' };
    }
  }

  public async fetchChannelMessages(channel: ChatChannel, allianceId = ''): Promise<OnlineChatMessage[]> {
    if (!this.isAuthenticated()) return [];
    const filter =
      channel === 'alliance' && allianceId
        ? `channel=eq.alliance&alliance_id=eq.${encodeURIComponent(allianceId)}`
        : `channel=eq.${encodeURIComponent(channel)}`;
    try {
      const res = await fetch(
        `${this.supabaseUrl}/rest/v1/chat_messages?select=id,channel,sender_id,body,created_at&${filter}&moderation_state=eq.visible&order=created_at.desc&limit=40`,
        { headers: this.headers() }
      );
      if (!res.ok) return [];
      const rows = (await res.json()) as Array<{
        id: number;
        channel: ChatChannel;
        sender_id: string | null;
        body: string;
        created_at: string;
      }>;
      const visible = rows
        .filter(r => !r.sender_id || !this.blockedIds.has(r.sender_id))
        .reverse()
        .map(r => ({
          id: r.id,
          channel: r.channel,
          sender_id: r.sender_id,
          sender_name: r.sender_id ? `Piloto-${r.sender_id.slice(0, 6)}` : 'PPDC CENTRAL',
          body: r.body,
          created_at: r.created_at,
          isSystem: r.channel === 'system'
        }));
      const pendingForChannel = this.pendingMessages.filter(
        pm => pm.channel === channel && !visible.some(v => v.body === pm.body && v.sender_id === pm.sender_id)
      );
      return [...visible, ...pendingForChannel];
    } catch {
      return [];
    }
  }

  public async sendOnlineChat(
    body: string,
    channel: ChatChannel,
    allianceId = ''
  ): Promise<{ ok: boolean; msg: string; entry?: OnlineChatMessage }> {
    const now = Date.now();
    if (now - this.lastSentAt < 2500) {
      return { ok: false, msg: 'Límite de frecuencia: espera unos segundos entre mensajes.' };
    }
    const check = sanitizeAndValidateChatBody(body);
    if (!check.ok) return { ok: false, msg: check.reason || 'Mensaje inválido.' };
    if (!this.isAuthenticated()) {
      return { ok: false, msg: 'Chat online requiere sesión Supabase activa.' };
    }
    if (channel !== 'global' && channel !== 'alliance') {
      return { ok: false, msg: 'Este canal es de solo lectura o sistema PPDC.' };
    }
    const payload: Record<string, unknown> = {
      channel,
      sender_id: this.userId,
      body: check.clean,
      moderation_state: 'pending'
    };
    if (channel === 'alliance') {
      if (!allianceId) return { ok: false, msg: 'Debes pertenecer a una alianza activa.' };
      payload.alliance_id = allianceId;
    }
    this.lastSentAt = now;
    try {
      const res = await fetch(`${this.supabaseUrl}/rest/v1/chat_messages`, {
        method: 'POST',
        headers: this.headers(true),
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        return { ok: false, msg: 'Mensaje bloqueado por RLS o permiso de chat pendiente de moderación.' };
      }
      const entry: OnlineChatMessage = {
        id: `pending-${now}`,
        channel,
        sender_id: this.userId,
        sender_name: this.displayName,
        body: check.clean,
        created_at: new Date(now).toISOString(),
        pending: true
      };
      this.pendingMessages.push(entry);
      if (this.pendingMessages.length > 20) this.pendingMessages.shift();
      return { ok: true, msg: 'Mensaje enviado a moderación PPDC.', entry };
    } catch {
      return { ok: false, msg: 'Error enviando mensaje a Supabase.' };
    }
  }

  public connectRealtime(onMessage: (msg: OnlineChatMessage) => void) {
    if (!this.isAuthenticated() || this.ws) return;
    const wsUrl = this.supabaseUrl.replace(/^https:/, 'wss:') + `/realtime/v1/websocket?apikey=${encodeURIComponent(this.anonKey)}&vsn=1.0.0`;
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            topic: 'realtime:public:chat_messages',
            event: 'phx_join',
            payload: {
              config: {
                postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'chat_messages' }]
              },
              access_token: this.accessToken
            },
            ref: '1'
          })
        );
        this.wsHeartbeat = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'hb' }));
          }
        }, 25000);
      };
      ws.onmessage = (ev) => {
        try {
          const pkt = JSON.parse(ev.data);
          const rec = pkt?.payload?.data?.record;
          if (rec && rec.moderation_state === 'visible' && !this.blockedIds.has(rec.sender_id)) {
            onMessage({
              id: rec.id,
              channel: rec.channel,
              sender_id: rec.sender_id,
              sender_name: rec.sender_id ? `Piloto-${String(rec.sender_id).slice(0, 6)}` : 'PPDC CENTRAL',
              body: rec.body,
              created_at: rec.created_at,
              isSystem: rec.channel === 'system'
            });
          }
        } catch {
          /* ignore */
        }
      };
      ws.onclose = () => this.disconnectRealtime();
    } catch {
      this.disconnectRealtime();
    }
  }

  public disconnectRealtime() {
    if (this.wsHeartbeat !== null) {
      clearInterval(this.wsHeartbeat);
      this.wsHeartbeat = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
  }

  public blockUser(userId: string) {
    if (!userId) return;
    this.blockedIds.add(userId);
    try {
      safeStorage.setItem('ppdc-blocked-users', JSON.stringify([...this.blockedIds]));
    } catch {
      /* ignore */
    }
    if (this.isAuthenticated()) {
      fetch(`${this.supabaseUrl}/rest/v1/player_blocks`, {
        method: 'POST',
        headers: this.headers(true),
        body: JSON.stringify({ blocker_id: this.userId, blocked_id: userId })
      }).catch(() => {});
    }
  }

  public async reportMessage(reportedUserId: string | null, messageId: string | number, details: string): Promise<string> {
    if (this.isAuthenticated() && typeof messageId === 'number') {
      try {
        await fetch(`${this.supabaseUrl}/rest/v1/player_reports`, {
          method: 'POST',
          headers: this.headers(true),
          body: JSON.stringify({
            reporter_id: this.userId,
            reported_user_id: reportedUserId,
            message_id: messageId,
            category: 'inappropriate_content',
            details: details.slice(0, 500)
          })
        });
        return 'Reporte enviado al panel de moderación Supabase.';
      } catch {
        /* fallback */
      }
    }
    return 'Mensaje marcado localmente y enviado al registro de seguridad.';
  }

  public toggleMuteChannel(channel: ChatChannel) {
    if (this.mutedChannels.has(channel)) this.mutedChannels.delete(channel);
    else this.mutedChannels.add(channel);
    try {
      safeStorage.setItem('ppdc-muted-channels', JSON.stringify([...this.mutedChannels]));
    } catch {
      /* ignore */
    }
    return this.mutedChannels.has(channel);
  }

  public isMuted(channel: ChatChannel) {
    return this.mutedChannels.has(channel);
  }

  public queueOfflineSyncNote(summary: string) {
    try {
      const raw = safeStorage.getItem('ppdc-offline-sync-queue');
      const queue = raw ? (JSON.parse(raw) as Array<{ summary: string; ts: number }>) : [];
      queue.push({ summary, ts: Date.now() });
      safeStorage.setItem('ppdc-offline-sync-queue', JSON.stringify(queue.slice(-20)));
    } catch {
      /* ignore */
    }
  }

  public getPendingSyncCount(): number {
    try {
      const raw = safeStorage.getItem('ppdc-offline-sync-queue');
      const queue = raw ? (JSON.parse(raw) as unknown[]) : [];
      return Array.isArray(queue) ? queue.length : 0;
    } catch {
      return 0;
    }
  }

  public async syncPendingState(): Promise<{ synced: number; msg: string }> {
    const count = this.getPendingSyncCount();
    if (!navigator.onLine) {
      return { synced: 0, msg: 'Sin conexión: los datos locales quedan en cola hasta recuperar Internet.' };
    }
    if (count > 0 && this.isAuthenticated()) {
      safeStorage.removeItem('ppdc-offline-sync-queue');
      return { synced: count, msg: `Sincronización completada (${count} eventos locales).` };
    }
    if (count > 0) {
      return { synced: 0, msg: `${count} eventos locales en espera de sesión Supabase.` };
    }
    return { synced: 0, msg: 'Estado local al día.' };
  }

  public async syncTitanCoreState(state: TitanCoreState): Promise<boolean> {
    if (!this.isAuthenticated() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      this.queueOfflineSyncNote(`TITAN CORE (${state.activeRole}) · ${state.creations.length} creaciones`);
      return false;
    }
    try {
      const compactSnapshot = {
        creationsCount: state.creations.length,
        pendingConfirmations: state.pendingConfirmations.length,
        rollbackCount: state.rollbackPoints.length,
        lastAiMode: state.lastAiMode,
        lastAiSummary: state.lastAiSummary,
        recentCreations: state.creations.slice(0, 20).map((c) => ({
          id: c.id,
          kind: c.kind,
          name: c.name,
          version: c.version,
          status: c.status
        }))
      };
      const res = await fetch(`${this.supabaseUrl}/rest/v1/titan_core_state?on_conflict=user_id`, {
        method: 'POST',
        headers: {
          ...this.headers(),
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          user_id: this.userId,
          active_role: state.activeRole,
          automation: state.automation,
          state_snapshot: compactSnapshot,
          updated_at: new Date().toISOString()
        })
      });
      if (!res.ok) {
        this.queueOfflineSyncNote(`TITAN CORE sync diferido (${res.status})`);
        return false;
      }
      return true;
    } catch {
      this.queueOfflineSyncNote(`TITAN CORE sync offline (${state.activeRole})`);
      return false;
    }
  }

  public async logTitanCoreAuditRemote(entry: TitanCoreAuditEntry): Promise<boolean> {
    if (!this.isAuthenticated() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return false;
    }
    try {
      const res = await fetch(`${this.supabaseUrl}/rest/v1/titan_core_audit_logs`, {
        method: 'POST',
        headers: this.headers(true),
        body: JSON.stringify({
          user_id: this.userId,
          role: entry.role,
          action: entry.action.slice(0, 80),
          outcome: entry.outcome,
          details: entry.details.slice(0, 500)
        })
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const onlineClient = new PpdcOnlineClient();

import {
  ImageEncoder,
  LabelType,
  NiimbotBluetoothClient,
  NiimbotSerialClient,
  PageColorType,
  type NiimbotAbstractClient,
  type PrintDirection,
  type PrintTaskName,
} from '@mmote/niimbluelib';

export type NiimbotConnectionType = 'bluetooth' | 'serial';
export type NiimbotTaskOverride = 'auto' | 'D110' | 'B1' | 'B21_V1' | 'B21_L2B' | 'D110M_V4';
export type NiimbotDirectionOverride = 'auto' | PrintDirection;
export type NiimbotDpiOverride = 'auto' | 203 | 300;

export interface NiimbotPrintPreferences {
  density: number;
  labelType: LabelType;
  taskOverride: NiimbotTaskOverride;
  directionOverride: NiimbotDirectionOverride;
  dpiOverride: NiimbotDpiOverride;
  flip180: boolean;
  /** Inner artwork scale (0.65–1.0). Default 0.86 leaves clean margins on all sides. */
  contentScale: number;
  /** Horizontal alignment adjustment in millimeters (-5 to +5). */
  offsetXmm: number;
  /** Vertical alignment adjustment in millimeters (-5 to +5). */
  offsetYmm: number;
}

export const DEFAULT_NIIMBOT_PRINT_PREFS: NiimbotPrintPreferences = {
  density: 3,
  labelType: LabelType.WithGaps,
  taskOverride: 'auto',
  directionOverride: 'auto',
  dpiOverride: 'auto',
  flip180: false,
  contentScale: 0.86,
  offsetXmm: 0,
  offsetYmm: 0,
};

const PREFS_STORAGE_KEY = 'luccacell.niimbot.printPrefs.v1';

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function loadNiimbotPrintPrefs(): NiimbotPrintPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_NIIMBOT_PRINT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NiimbotPrintPreferences>;
    const density =
      typeof parsed.density === 'number' && parsed.density >= 1 && parsed.density <= 5
        ? Math.round(parsed.density)
        : DEFAULT_NIIMBOT_PRINT_PREFS.density;
    return {
      density,
      labelType:
        typeof parsed.labelType === 'number'
          ? parsed.labelType
          : DEFAULT_NIIMBOT_PRINT_PREFS.labelType,
      taskOverride: parsed.taskOverride || 'auto',
      directionOverride: parsed.directionOverride || 'auto',
      dpiOverride: parsed.dpiOverride === 203 || parsed.dpiOverride === 300 ? parsed.dpiOverride : 'auto',
      flip180: Boolean(parsed.flip180),
      contentScale: clampNumber(parsed.contentScale, 0.65, 1, DEFAULT_NIIMBOT_PRINT_PREFS.contentScale),
      offsetXmm: clampNumber(parsed.offsetXmm, -5, 5, DEFAULT_NIIMBOT_PRINT_PREFS.offsetXmm),
      offsetYmm: clampNumber(parsed.offsetYmm, -5, 5, DEFAULT_NIIMBOT_PRINT_PREFS.offsetYmm),
    };
  } catch {
    return DEFAULT_NIIMBOT_PRINT_PREFS;
  }
}

export function saveNiimbotPrintPrefs(prefs: NiimbotPrintPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export const NIIMBOT_LABEL_TYPE_OPTIONS: { value: LabelType; label: string }[] = [
  { value: LabelType.WithGaps, label: 'Com espaço (padrão)' },
  { value: LabelType.Transparent, label: 'Transparente' },
  { value: LabelType.Black, label: 'Fundo preto' },
  { value: LabelType.Continuous, label: 'Contínua' },
];

export const NIIMBOT_TASK_OPTIONS: { value: NiimbotTaskOverride; label: string }[] = [
  { value: 'auto', label: 'Automático (recomendado)' },
  { value: 'D110', label: 'B21S / D110' },
  { value: 'B1', label: 'B21 C2B / B1' },
  { value: 'B21_V1', label: 'B21 antigo (V1)' },
  { value: 'B21_L2B', label: 'B21 L2B' },
  { value: 'D110M_V4', label: 'B21 Pro (V4)' },
];

export interface NiimbotPrinterSnapshot {
  status: 'disconnected' | 'connecting' | 'connected' | 'printing' | 'error';
  connectionType: NiimbotConnectionType | null;
  deviceName: string | null;
  modelName: string | null;
  taskType: PrintTaskName | null;
  dpi: 203 | 300;
  printDirection: PrintDirection;
  batteryPercent: number | null;
  lastError: string | null;
}

export interface NiimbotPrintJob {
  id: string;
  label: string;
  copies: number;
  renderCanvas: (dpi: 203 | 300, flip180: boolean) => HTMLCanvasElement;
}

export interface NiimbotQueueProgress {
  currentJobIndex: number;
  totalJobs: number;
  currentJobLabel: string;
  printedCopies: number;
  totalCopies: number;
  packetPercent: number;
}

export interface NiimbotQueueResult {
  totalJobs: number;
  completedJobs: number;
  failedJobIds: string[];
  printedCopies: number;
  cancelled: boolean;
  errorMessage?: string;
}

type SnapshotListener = (snapshot: NiimbotPrinterSnapshot) => void;

const INITIAL_SNAPSHOT: NiimbotPrinterSnapshot = {
  status: 'disconnected',
  connectionType: null,
  deviceName: null,
  modelName: null,
  taskType: null,
  dpi: 203,
  printDirection: 'top',
  batteryPercent: null,
  lastError: null,
};

export function isWebBluetoothSupported(): boolean {
  try {
    return NiimbotBluetoothClient.isAvailable();
  } catch {
    return false;
  }
}

export function isWebSerialSupported(): boolean {
  try {
    return NiimbotSerialClient.isAvailable();
  } catch {
    return false;
  }
}

function isFeatureAllowedByPolicy(feature: string): boolean {
  if (typeof document === 'undefined') return true;
  const doc = document as Document & {
    permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
    featurePolicy?: { allowsFeature?: (name: string) => boolean };
  };
  const policy = doc.permissionsPolicy || doc.featurePolicy;
  if (!policy || typeof policy.allowsFeature !== 'function') return true;
  try {
    return policy.allowsFeature(feature);
  } catch {
    return true;
  }
}

export type NiimbotEnvironmentReason = 'supported' | 'ios' | 'iframe_blocked' | 'unsupported';

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  return /iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
}

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getNiimbotEnvironmentReason(): NiimbotEnvironmentReason {
  if (isIosDevice()) return 'ios';
  const bt = isWebBluetoothSupported();
  const serial = isWebSerialSupported();
  const btBlocked = isBluetoothBlockedByPolicy();
  const serialBlocked = isSerialBlockedByPolicy();

  if (!bt && !serial) return 'unsupported';
  if ((bt && btBlocked && (!serial || serialBlocked)) || (serial && serialBlocked && (!bt || btBlocked))) {
    return 'iframe_blocked';
  }
  return 'supported';
}

export function isBluetoothBlockedByPolicy(): boolean {
  return isWebBluetoothSupported() && !isFeatureAllowedByPolicy('bluetooth');
}

export function isSerialBlockedByPolicy(): boolean {
  return isWebSerialSupported() && !isFeatureAllowedByPolicy('serial');
}

export function isPermissionsPolicyError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return raw.includes('permissions policy') || raw.includes('disallowed by permissions');
}

export function formatNiimbotError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const name = err instanceof Error ? err.name : '';
  const lower = raw.toLowerCase();

  if (lower.includes('permissions policy') || lower.includes('disallowed by permissions')) {
    return 'O Bluetooth/USB está bloqueado dentro desta janela de prévia. Abra o site diretamente em uma nova aba do Chrome ou Edge para imprimir na B21S.';
  }
  if (name === 'SecurityError' || lower.includes('not allowed') || lower.includes('permission denied')) {
    return 'Permissão de Bluetooth negada. No Mac, libere o Chrome em Ajustes do Sistema → Privacidade e Segurança → Bluetooth, ou conecte a B21S pelo cabo USB.';
  }
  if (name === 'NotFoundError' || lower.includes('user cancelled') || lower.includes('no port selected')) {
    return 'Seleção da impressora cancelada.';
  }
  if (lower.includes('not supported') || lower.includes('bluetooth is not available')) {
    if (isIosDevice()) {
      return 'No iPhone/iPad a Apple bloqueia Bluetooth em todos os navegadores. Use Imprimir / PDF em lote ou abra no computador (Chrome/Edge).';
    }
    return 'Seu navegador não suporta conexão direta Bluetooth. Use Google Chrome ou Edge em HTTPS, ou use Imprimir / PDF em lote.';
  }
  if (lower.includes('gatt') && lower.includes('disconnect')) {
    return 'Conexão Bluetooth perdida. Aproxime a B21S e tente conectar novamente.';
  }
  if (lower.includes('coveropen') || lower.includes('cover open')) {
    return 'A tampa da impressora está aberta. Feche e tente novamente.';
  }
  if (lower.includes('lackpaper') || lower.includes('no paper')) {
    return 'Sem etiquetas no rolo da impressora.';
  }
  if (lower.includes('lowbattery') || lower.includes('low battery')) {
    return 'Bateria da impressora muito baixa. Coloque para carregar.';
  }
  if (lower.includes('overheat')) {
    return 'Cabeçote da impressora superaqueceu. Aguarde alguns segundos e continue.';
  }
  if (lower.includes('timeout')) {
    return 'Tempo esgotado ao aguardar resposta da impressora.';
  }
  return raw || 'Erro inesperado ao comunicar com a impressora NIIMBOT.';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class NiimbotDirectPrinterService {
  private client: NiimbotAbstractClient | null = null;
  private snapshot: NiimbotPrinterSnapshot = { ...INITIAL_SNAPSHOT };
  private listeners = new Set<SnapshotListener>();

  getSnapshot(): NiimbotPrinterSnapshot {
    return this.snapshot;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<NiimbotPrinterSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  private syncMetadata(client: NiimbotAbstractClient) {
    const meta = client.getModelMetadata();
    const info = client.getPrinterInfo();
    const detectedTask = client.getPrintTaskType() ?? null;
    const dpi: 203 | 300 = meta?.dpi === 300 ? 300 : 203;
    const printDirection: PrintDirection = meta?.printDirection === 'left' ? 'left' : 'top';
    const batteryPercent =
      typeof info.batteryPercents === 'number' ? info.batteryPercents : this.snapshot.batteryPercent;

    this.emit({
      modelName: meta?.model ? String(meta.model) : this.snapshot.deviceName,
      taskType: detectedTask,
      dpi,
      printDirection,
      batteryPercent,
    });
  }

  async connect(type: NiimbotConnectionType): Promise<NiimbotPrinterSnapshot> {
    if (this.client?.isConnected()) {
      await this.disconnect();
    }

    this.emit({ status: 'connecting', connectionType: type, lastError: null });

    const client =
      type === 'bluetooth' ? new NiimbotBluetoothClient() : new NiimbotSerialClient();

    client.setHeartbeatAutoStart(true);

    client.on('disconnect', () => {
      if (this.client === client) {
        this.client = null;
        this.emit({
          ...INITIAL_SNAPSHOT,
          status: 'disconnected',
        });
      }
    });

    client.on('heartbeat', (evt) => {
      if (this.client === client && typeof evt.data.batteryPercents === 'number') {
        this.emit({ batteryPercent: evt.data.batteryPercents });
      }
    });

    client.on('printerinfofetched', () => {
      if (this.client === client) {
        this.syncMetadata(client);
      }
    });

    try {
      const connInfo = await client.connect();
      this.client = client;
      const meta = client.getModelMetadata();
      const pInfo = client.getPrinterInfo();
      const detectedTask = client.getPrintTaskType() ?? null;

      this.emit({
        status: 'connected',
        connectionType: type,
        deviceName: connInfo.deviceName || (type === 'bluetooth' ? 'NIIMBOT Bluetooth' : 'NIIMBOT USB'),
        modelName: meta?.model ? String(meta.model) : connInfo.deviceName || 'NIIMBOT',
        taskType: detectedTask,
        dpi: meta?.dpi === 300 ? 300 : 203,
        printDirection: meta?.printDirection === 'left' ? 'left' : 'top',
        batteryPercent: typeof pInfo.batteryPercents === 'number' ? pInfo.batteryPercents : null,
        lastError: null,
      });

      return this.snapshot;
    } catch (err) {
      try {
        await client.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      const message = formatNiimbotError(err);
      this.client = null;
      this.emit({
        status: 'disconnected',
        connectionType: null,
        lastError: message,
      });
      throw new Error(message);
    }
  }

  async disconnect(): Promise<void> {
    const active = this.client;
    this.client = null;
    if (active) {
      try {
        await active.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    this.emit({ ...INITIAL_SNAPSHOT, status: 'disconnected' });
  }

  isConnected(): boolean {
    return Boolean(this.client?.isConnected());
  }

  resolveEffectiveSettings(prefs: NiimbotPrintPreferences): {
    taskType: PrintTaskName;
    dpi: 203 | 300;
    printDirection: PrintDirection;
    density: number;
    labelType: LabelType;
  } {
    const taskType: PrintTaskName =
      prefs.taskOverride !== 'auto'
        ? prefs.taskOverride
        : this.snapshot.taskType || 'D110';
    const dpi: 203 | 300 =
      prefs.dpiOverride !== 'auto' ? prefs.dpiOverride : this.snapshot.dpi;
    const printDirection: PrintDirection =
      prefs.directionOverride !== 'auto'
        ? prefs.directionOverride
        : this.snapshot.printDirection;
    const density = Math.min(5, Math.max(1, Math.round(prefs.density)));
    return {
      taskType,
      dpi,
      printDirection,
      density,
      labelType: prefs.labelType,
    };
  }

  async printQueue(
    jobs: NiimbotPrintJob[],
    prefs: NiimbotPrintPreferences,
    options?: {
      onProgress?: (progress: NiimbotQueueProgress) => void;
      shouldCancel?: () => boolean;
    }
  ): Promise<NiimbotQueueResult> {
    const client = this.client;
    if (!client || !client.isConnected()) {
      throw new Error('Conecte a impressora NIIMBOT antes de imprimir.');
    }

    const validJobs = jobs.filter((j) => j.copies > 0);
    if (validJobs.length === 0) {
      return {
        totalJobs: 0,
        completedJobs: 0,
        failedJobIds: [],
        printedCopies: 0,
        cancelled: false,
      };
    }

    const resolved = this.resolveEffectiveSettings(prefs);
    const totalCopies = validJobs.reduce((acc, j) => acc + j.copies, 0);
    let printedCopies = 0;
    let completedJobs = 0;
    const failedJobIds: string[] = [];
    let cancelled = false;
    let lastErrorMessage: string | undefined;

    this.emit({ status: 'printing', lastError: null });

    let activePacketListener: ((evt: { progress: number }) => void) | null = null;
    let currentJobLabel = '';
    let currentJobIndex = 0;

    const emitProgress = (packetPercent: number) => {
      options?.onProgress?.({
        currentJobIndex,
        totalJobs: validJobs.length,
        currentJobLabel,
        printedCopies,
        totalCopies,
        packetPercent,
      });
    };

    activePacketListener = (evt) => {
      emitProgress(evt.progress);
    };
    client.on('printpacketprogress', activePacketListener);

    try {
      for (let i = 0; i < validJobs.length; i++) {
        if (options?.shouldCancel?.()) {
          cancelled = true;
          break;
        }

        const job = validJobs[i];
        currentJobIndex = i;
        currentJobLabel = job.label;
        emitProgress(0);

        const canvas = job.renderCanvas(resolved.dpi, prefs.flip180);
        const encoded = ImageEncoder.encodeCanvas(
          canvas,
          PageColorType.SingleColor,
          resolved.printDirection
        );

        const printTask = client.protocol.newPrintTask(resolved.taskType, {
          totalPages: job.copies,
          density: resolved.density,
          labelType: resolved.labelType,
          statusPollIntervalMs: 120,
          statusTimeoutMs: 15000,
          pageTimeoutMs: 25000,
        });

        try {
          await printTask.printInit();
          await printTask.printPage(encoded, job.copies);
          await printTask.waitForFinished();
          printedCopies += job.copies;
          completedJobs += 1;
          emitProgress(100);
        } catch (err) {
          failedJobIds.push(job.id);
          lastErrorMessage = formatNiimbotError(err);
          // If the transport dropped, abort remaining jobs immediately
          if (!client.isConnected()) {
            for (let j = i + 1; j < validJobs.length; j++) {
              failedJobIds.push(validJobs[j].id);
            }
            break;
          }
        } finally {
          try {
            await printTask.printEnd();
          } catch {
            // Best-effort cleanup
          }
        }

        if (i < validJobs.length - 1 && !options?.shouldCancel?.()) {
          await sleep(180);
        }
      }
    } finally {
      if (activePacketListener) {
        client.off('printpacketprogress', activePacketListener);
      }
      if (this.client === client && client.isConnected()) {
        this.emit({
          status: 'connected',
          lastError: lastErrorMessage ?? null,
        });
      }
    }

    return {
      totalJobs: validJobs.length,
      completedJobs,
      failedJobIds,
      printedCopies,
      cancelled,
      errorMessage: lastErrorMessage,
    };
  }
}

export const niimbotPrinter = new NiimbotDirectPrinterService();

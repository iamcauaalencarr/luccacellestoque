import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Esperar a digitação (Debounce): evita disparar buscas/filtros a cada tecla digitada.
 * Retorna o valor estabilizado e um boolean `isPending` enquanto o usuário ainda digita.
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): {
  debouncedValue: T;
  isPending: boolean;
} {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    if (Object.is(value, debouncedValue)) {
      setIsPending(false);
      return;
    }
    setIsPending(true);
    const timer = window.setTimeout(() => {
      setDebouncedValue(value);
      setIsPending(false);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs, debouncedValue]);

  return { debouncedValue, isPending };
}

/**
 * Espera com prazo (Bounded Wait): monitora carregamentos longos para nunca deixar
 * o usuário preso em um spinner ou skeleton infinito.
 */
export function useBoundedWait(
  isLoading: boolean,
  softLimitMs = 4500,
  hardLimitMs = 10000
): {
  elapsedSec: number;
  isSlow: boolean;
  isTimedOut: boolean;
  resetWait: () => void;
} {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [retryCycle, setRetryCycle] = useState(0);

  useEffect(() => {
    if (!isLoading) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    setElapsedMs(0);
    const interval = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 500);
    return () => window.clearInterval(interval);
  }, [isLoading, retryCycle]);

  const resetWait = useCallback(() => {
    setElapsedMs(0);
    setRetryCycle((c) => c + 1);
  }, []);

  return {
    elapsedSec: Math.floor(elapsedMs / 1000),
    isSlow: isLoading && elapsedMs >= softLimitMs,
    isTimedOut: isLoading && elapsedMs >= hardLimitMs,
    resetWait,
  };
}

/**
 * Ilusão do trabalho (Labor Illusion): apresenta etapas transparentes enquanto
 * uma operação assíncrona está em andamento.
 */
export function useLaborSteps(
  active: boolean,
  steps: readonly string[],
  intervalMs = 420
): { currentStep: string; stepIndex: number } {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!active || steps.length === 0) {
      setStepIndex(0);
      return;
    }
    setStepIndex(0);
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [active, steps.length, intervalMs]);

  return {
    currentStep: steps[Math.min(stepIndex, Math.max(0, steps.length - 1))] || '',
    stepIndex,
  };
}

export interface StoredDraft<T> {
  data: T;
  savedAt: number;
}

/**
 * Sair sem perder os dados: persiste rascunhos automaticamente no localStorage
 * e protege contra fechamento acidental da aba com `beforeunload`.
 */
export function readDraft<T>(storageKey: string): StoredDraft<T> | null {
  if (typeof window === 'undefined' || !storageKey) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft<T>;
    if (!parsed || typeof parsed !== 'object' || !('data' in parsed) || !parsed.savedAt) {
      return null;
    }
    // Ignora rascunhos com mais de 7 dias
    if (Date.now() - parsed.savedAt > 7 * 24 * 60 * 60 * 1000) {
      window.localStorage.removeItem(storageKey);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeDraft<T>(storageKey: string, data: T): number | null {
  if (typeof window === 'undefined' || !storageKey) return null;
  try {
    const savedAt = Date.now();
    const payload: StoredDraft<T> = { data, savedAt };
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function clearDraft(storageKey: string): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // ignore
  }
}

export function useBeforeUnloadGuard(shouldGuard: boolean): void {
  const guardRef = useRef(shouldGuard);
  guardRef.current = shouldGuard;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!guardRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);
}

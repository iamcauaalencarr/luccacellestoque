import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, logFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type RepairOrder,
  type RepairPhoto,
  type RepairPhotoStage,
  type UserRole,
} from '../types';
import { getRepairTrackingDocId } from '../utils/trackingSecurity';

interface ActorContext {
  uid: string;
  displayName: string;
  role: UserRole;
}

export interface AddRepairPhotoInput {
  stage: RepairPhotoStage;
  caption?: string;
  dataUrl: string;
  visibleToCustomer: boolean;
}

export const REPAIR_PHOTO_STAGE_LABELS: Record<RepairPhotoStage, string> = {
  entrada: 'Entrada',
  bancada: 'Bancada',
  entrega: 'Entrega',
};

export const REPAIR_PHOTO_STAGE_ORDER: RepairPhotoStage[] = ['entrada', 'bancada', 'entrega'];

function clampCaption(raw?: string): string {
  return (raw || '').trim().slice(0, SCHEMA_LIMITS.REPAIR_PHOTO_CAPTION_MAX);
}

function clampActorName(raw?: string): string {
  const clean = (raw || '').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  return clean.length >= SCHEMA_LIMITS.DISPLAY_NAME_MIN ? clean : 'Equipe';
}

function isValidDataUrl(dataUrl: string): boolean {
  return (
    dataUrl.length >= 32 &&
    dataUrl.length <= SCHEMA_LIMITS.REPAIR_PHOTO_DATA_URL_MAX &&
    /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)
  );
}

export function subscribeRepairPhotos(
  repairId: string,
  onData: (photos: RepairPhoto[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const photosQuery = query(
    collection(db, 'repairs', repairId, 'photos'),
    orderBy('createdAt', 'desc'),
    limit(SCHEMA_LIMITS.REPAIR_PHOTO_MAX_COUNT)
  );

  return onSnapshot(
    photosQuery,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RepairPhoto, 'id'>),
      }));
      onData(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `repairs/${repairId}/photos`);
      onError?.(err);
    }
  );
}

export async function fetchPublicRepairPhotos(
  trackingDocId: string
): Promise<Array<{ id: string; stage: RepairPhotoStage; caption?: string; dataUrl: string }>> {
  const q = query(
    collection(db, 'repairTracking', trackingDocId, 'photos'),
    orderBy('createdAt', 'desc'),
    limit(SCHEMA_LIMITS.REPAIR_PHOTO_MAX_COUNT)
  );

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as {
        stage: RepairPhotoStage;
        caption?: string;
        dataUrl: string;
      };
      return {
        id: d.id,
        stage: data.stage,
        caption: data.caption,
        dataUrl: data.dataUrl,
      };
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== 'permission-denied') {
      logFirestoreError(err, OperationType.LIST, `repairTracking/${trackingDocId}/photos`);
    }
    return [];
  }
}

export function subscribePublicRepairPhotos(
  trackingDocId: string,
  onData: (photos: Array<{ id: string; stage: RepairPhotoStage; caption?: string; dataUrl: string }>) => void
): () => void {
  const q = query(
    collection(db, 'repairTracking', trackingDocId, 'photos'),
    orderBy('createdAt', 'desc'),
    limit(SCHEMA_LIMITS.REPAIR_PHOTO_MAX_COUNT)
  );

  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data() as {
            stage: RepairPhotoStage;
            caption?: string;
            dataUrl: string;
          };
          return {
            id: d.id,
            stage: data.stage,
            caption: data.caption,
            dataUrl: data.dataUrl,
          };
        })
      );
    },
    (err) => {
      if (err.code !== 'permission-denied') {
        logFirestoreError(err, OperationType.LIST, `repairTracking/${trackingDocId}/photos`);
      }
      onData([]);
    }
  );
}

export async function addRepairPhoto(
  repair: Pick<RepairOrder, 'id' | 'trackingToken' | 'trackingTokenHash'>,
  input: AddRepairPhotoInput,
  actor: ActorContext
): Promise<string> {
  if (!isValidDataUrl(input.dataUrl)) {
    throw new Error('Imagem inválida ou acima do tamanho máximo permitido.');
  }

  const caption = clampCaption(input.caption);
  const takenByName = clampActorName(actor.displayName);
  const photoRef = doc(collection(db, 'repairs', repair.id, 'photos'));
  const trackingDocId = getRepairTrackingDocId(repair);

  const repairPhotoPayload = {
    stage: input.stage,
    ...(caption ? { caption } : {}),
    dataUrl: input.dataUrl,
    visibleToCustomer: input.visibleToCustomer,
    takenBy: actor.uid,
    takenByName,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(photoRef, repairPhotoPayload);

  if (input.visibleToCustomer && trackingDocId) {
    const publicPhotoRef = doc(db, 'repairTracking', trackingDocId, 'photos', photoRef.id);
    batch.set(publicPhotoRef, {
      stage: input.stage,
      ...(caption ? { caption } : {}),
      dataUrl: input.dataUrl,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `repairs/${repair.id}/photos/${photoRef.id}`);
  }

  return photoRef.id;
}

export async function toggleRepairPhotoVisibility(
  repair: Pick<RepairOrder, 'id' | 'trackingToken' | 'trackingTokenHash'>,
  photo: RepairPhoto,
  visibleToCustomer: boolean
): Promise<void> {
  const photoRef = doc(db, 'repairs', repair.id, 'photos', photo.id);
  const trackingDocId = getRepairTrackingDocId(repair);
  const batch = writeBatch(db);

  batch.update(photoRef, { visibleToCustomer });

  if (trackingDocId) {
    const publicPhotoRef = doc(db, 'repairTracking', trackingDocId, 'photos', photo.id);
    if (visibleToCustomer) {
      const caption = clampCaption(photo.caption);
      batch.set(publicPhotoRef, {
        stage: photo.stage,
        ...(caption ? { caption } : {}),
        dataUrl: photo.dataUrl,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(publicPhotoRef);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${repair.id}/photos/${photo.id}`);
  }
}

export async function deleteRepairPhoto(
  repair: Pick<RepairOrder, 'id' | 'trackingToken' | 'trackingTokenHash'>,
  photoId: string
): Promise<void> {
  const photoRef = doc(db, 'repairs', repair.id, 'photos', photoId);
  const trackingDocId = getRepairTrackingDocId(repair);
  const batch = writeBatch(db);

  batch.delete(photoRef);
  if (trackingDocId) {
    batch.delete(doc(db, 'repairTracking', trackingDocId, 'photos', photoId));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `repairs/${repair.id}/photos/${photoId}`);
  }
}

export async function deleteAllRepairPhotos(
  repair: Pick<RepairOrder, 'id' | 'trackingToken' | 'trackingTokenHash'>
): Promise<void> {
  const trackingDocId = getRepairTrackingDocId(repair);

  try {
    while (true) {
      const snap = await getDocs(
        query(collection(db, 'repairs', repair.id, 'photos'), limit(25))
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
        if (trackingDocId) {
          batch.delete(doc(db, 'repairTracking', trackingDocId, 'photos', d.id));
        }
      }
      await batch.commit();
      if (snap.size < 25) break;
    }
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `repairs/${repair.id}/photos`);
  }

  if (!trackingDocId) return;

  try {
    while (true) {
      const pubSnap = await getDocs(
        query(collection(db, 'repairTracking', trackingDocId, 'photos'), limit(25))
      );
      if (pubSnap.empty) break;
      const pubBatch = writeBatch(db);
      for (const d of pubSnap.docs) {
        pubBatch.delete(d.ref);
      }
      await pubBatch.commit();
      if (pubSnap.size < 25) break;
    }
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `repairTracking/${trackingDocId}/photos`);
  }
}

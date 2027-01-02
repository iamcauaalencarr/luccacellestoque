import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, logFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type DevicePhoto,
  type PublicCatalogPhoto,
  type UserRole,
} from '../types';

interface ActorContext {
  uid: string;
  displayName: string;
  role: UserRole;
}

const coverPhotoCache = new Map<string, string | null>();
const galleryPhotoCache = new Map<string, PublicCatalogPhoto[]>();

function isValidDataUrl(dataUrl: string): boolean {
  return (
    dataUrl.length >= 32 &&
    dataUrl.length <= SCHEMA_LIMITS.DEVICE_PHOTO_DATA_URL_MAX &&
    /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)
  );
}

function clampActorName(raw?: string): string {
  const clean = (raw || '').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  return clean.length >= SCHEMA_LIMITS.DISPLAY_NAME_MIN ? clean : 'Equipe';
}

export function invalidatePublicDevicePhotoCache(deviceId: string): void {
  coverPhotoCache.delete(deviceId);
  galleryPhotoCache.delete(deviceId);
}

export async function fetchStaffDevicePhotos(deviceId: string): Promise<DevicePhoto[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'devices', deviceId, 'photos'),
        orderBy('sortOrder', 'asc'),
        limit(SCHEMA_LIMITS.DEVICE_PHOTO_MAX_COUNT)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DevicePhoto, 'id'>),
    }));
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, `devices/${deviceId}/photos`);
    return [];
  }
}

export async function fetchPublicDeviceCoverPhoto(deviceId: string): Promise<string | null> {
  if (coverPhotoCache.has(deviceId)) {
    return coverPhotoCache.get(deviceId) ?? null;
  }
  const gallery = galleryPhotoCache.get(deviceId);
  if (gallery) {
    const url = gallery[0]?.dataUrl ?? null;
    coverPhotoCache.set(deviceId, url);
    return url;
  }

  try {
    const snap = await getDocs(
      query(
        collection(db, 'publicCatalog', deviceId, 'photos'),
        orderBy('sortOrder', 'asc'),
        limit(1)
      )
    );
    const dataUrl = snap.empty ? null : ((snap.docs[0].data() as PublicCatalogPhoto).dataUrl || null);
    coverPhotoCache.set(deviceId, dataUrl);
    return dataUrl;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== 'permission-denied') {
      logFirestoreError(err, OperationType.LIST, `publicCatalog/${deviceId}/photos`);
    }
    coverPhotoCache.set(deviceId, null);
    return null;
  }
}

export async function fetchPublicDeviceGallery(deviceId: string): Promise<PublicCatalogPhoto[]> {
  if (galleryPhotoCache.has(deviceId)) {
    return galleryPhotoCache.get(deviceId) ?? [];
  }

  try {
    const snap = await getDocs(
      query(
        collection(db, 'publicCatalog', deviceId, 'photos'),
        orderBy('sortOrder', 'asc'),
        limit(SCHEMA_LIMITS.DEVICE_PHOTO_MAX_COUNT)
      )
    );
    const photos = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PublicCatalogPhoto, 'id'>),
      }))
      .filter((p) => Boolean(p.dataUrl));
    galleryPhotoCache.set(deviceId, photos);
    coverPhotoCache.set(deviceId, photos[0]?.dataUrl ?? null);
    return photos;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== 'permission-denied') {
      logFirestoreError(err, OperationType.LIST, `publicCatalog/${deviceId}/photos`);
    }
    galleryPhotoCache.set(deviceId, []);
    return [];
  }
}

export async function addDevicePhoto(
  deviceId: string,
  isAvailable: boolean,
  dataUrl: string,
  sortOrder: number,
  actor: ActorContext
): Promise<DevicePhoto> {
  if (!isValidDataUrl(dataUrl)) {
    throw new Error('Imagem inválida ou acima do tamanho máximo permitido.');
  }

  const safeOrder = Math.max(0, Math.min(10, Math.round(sortOrder)));
  const takenByName = clampActorName(actor.displayName);
  const photoRef = doc(collection(db, 'devices', deviceId, 'photos'));
  const batch = writeBatch(db);

  batch.set(photoRef, {
    dataUrl,
    sortOrder: safeOrder,
    takenBy: actor.uid,
    takenByName,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'devices', deviceId), {
    hasRealPhotos: true,
    updatedAt: serverTimestamp(),
  });

  if (isAvailable) {
    batch.update(doc(db, 'publicCatalog', deviceId), {
      hasRealPhotos: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'publicCatalog', deviceId, 'photos', photoRef.id), {
      dataUrl,
      sortOrder: safeOrder,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    invalidatePublicDevicePhotoCache(deviceId);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `devices/${deviceId}/photos/${photoRef.id}`);
  }

  return {
    id: photoRef.id,
    dataUrl,
    sortOrder: safeOrder,
    takenBy: actor.uid,
    takenByName,
  };
}

export async function deleteDevicePhoto(
  deviceId: string,
  photoId: string,
  remainingCount: number,
  isAvailable: boolean
): Promise<void> {
  const hasRealPhotos = remainingCount > 0;
  const batch = writeBatch(db);

  batch.delete(doc(db, 'devices', deviceId, 'photos', photoId));
  batch.update(doc(db, 'devices', deviceId), {
    hasRealPhotos,
    updatedAt: serverTimestamp(),
  });

  if (isAvailable) {
    batch.delete(doc(db, 'publicCatalog', deviceId, 'photos', photoId));
    batch.update(doc(db, 'publicCatalog', deviceId), {
      hasRealPhotos,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    invalidatePublicDevicePhotoCache(deviceId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `devices/${deviceId}/photos/${photoId}`);
  }
}

export async function deleteAllDevicePhotos(deviceId: string): Promise<void> {
  invalidatePublicDevicePhotoCache(deviceId);
  try {
    const snap = await getDocs(
      query(collection(db, 'devices', deviceId, 'photos'), limit(10))
    );
    if (!snap.empty) {
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
        batch.delete(doc(db, 'publicCatalog', deviceId, 'photos', d.id));
      }
      await batch.commit();
    }
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `devices/${deviceId}/photos`);
  }
}

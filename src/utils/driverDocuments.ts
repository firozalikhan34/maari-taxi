import { DriverDocumentKind, DriverDocumentUploads } from '../types';

export const DRIVER_DOCUMENTS: Array<{ kind: DriverDocumentKind; label: string; required: boolean }> = [
  { kind: 'profilePhoto', label: 'Driver photo', required: true },
  { kind: 'drivingLicence', label: 'Driving licence', required: true },
  { kind: 'aadhaar', label: 'Aadhaar', required: true },
  { kind: 'vehicleRc', label: 'Vehicle RC', required: true },
  { kind: 'insurance', label: 'Vehicle insurance', required: true },
];

export const CAR_PHOTOS: Array<{ kind: DriverDocumentKind; label: string }> = [
  { kind: 'carPhoto1', label: 'Car photo 1' },
  { kind: 'carPhoto2', label: 'Car photo 2' },
  { kind: 'carPhoto3', label: 'Car photo 3' },
];

export async function readDriverDocuments(files: Partial<Record<DriverDocumentKind, File>>): Promise<DriverDocumentUploads> {
  const entries = await Promise.all(Object.entries(files).map(async ([kind, file]) => {
    if (!file) return null;
    if (file.size > 2 * 1024 * 1024 || file.size < 100) throw new Error(`${kind}: file must be 2 MB or smaller.`);
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type) || ((kind === 'profilePhoto' || kind.startsWith('carPhoto')) && file.type === 'application/pdf')) throw new Error(`${kind}: use JPG or PNG for photos, and JPG, PNG or PDF for documents.`);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error(`Could not read ${kind}.`));
      reader.readAsDataURL(file);
    });
    return [kind, dataUrl] as const;
  }));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry !== null)) as DriverDocumentUploads;
}

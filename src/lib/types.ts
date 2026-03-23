import type { FieldValue, Timestamp } from 'firebase/firestore';

export type FSItemType = 'folder' | 'image' | 'document' | 'video' | 'audio' | 'archive' | 'other';

// This is the view model for the FileBrowser component
export interface FSItem {
  id: string;
  name: string;
  type: FSItemType;
  size: string;
  modified: string;
  owner: string;
  // Raw data from Firestore
  db_item: DbFile | DbFolder;
}

// These represent the data structure in Firestore, based on backend.json
export interface DbUser {
  id?: string;
  username: string;
  storageUsedMb: number;
  createdAt: Timestamp | FieldValue;
  updatedAt: Timestamp | FieldValue;
  defaultView?: 'grid' | 'list';
}

export interface DbFolder {
  id?: string;
  name: string;
  ownerId: string;
  parentId: string | null;
  createdAt: Timestamp | FieldValue;
  updatedAt: Timestamp | FieldValue;
  trashedAt?: Timestamp | FieldValue | null;
}

export interface DbFile {
  id?: string;
  name: string;
  ownerId: string;
  folderId: string | null;
  createdAt: Timestamp | FieldValue;
  updatedAt: Timestamp | FieldValue;
  sizeBytes: number;
  mimeType: string;
  storagePath: string;
  trashedAt?: Timestamp | FieldValue | null;
}

export interface DbFileVersion {
  id?: string;
  name: string;
  ownerId: string;
  folderId: string | null;
  createdAt: Timestamp | FieldValue;
  sizeBytes: number;
  mimeType: string;
  storagePath: string;
}

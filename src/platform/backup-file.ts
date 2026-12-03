// Android/iOS: backups leave the app through the system share sheet and come
// back through the document picker. The desktop build uses backup-file.web.ts.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Hands the backup to the user. Returns where it was saved when the platform knows it. */
export async function saveBackupFile(fileName: string, content: string, dialogTitle: string): Promise<{ saved: boolean; location: string | null }> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing unavailable');
  await Sharing.shareAsync(file.uri, { dialogTitle, mimeType: 'application/json', UTI: 'public.json' });
  return { saved: true, location: null };
}

export async function pickBackupFile(_dialogTitle: string): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: 'application/json' });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error('Missing backup file');
  return { name: asset.name, content: await new File(asset.uri).text() };
}

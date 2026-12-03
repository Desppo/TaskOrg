// Desktop: backups are ordinary JSON files chosen with the system Save/Open dialogs.
import { requireDesktopBridge } from './desktop/bridge';

export async function saveBackupFile(fileName: string, content: string, dialogTitle: string): Promise<{ saved: boolean; location: string | null }> {
  const location = await requireDesktopBridge().dialogs.saveText({ defaultName: fileName, content, title: dialogTitle });
  return { saved: location !== null, location };
}

export async function pickBackupFile(dialogTitle: string): Promise<{ name: string; content: string } | null> {
  return requireDesktopBridge().dialogs.openText({ title: dialogTitle });
}

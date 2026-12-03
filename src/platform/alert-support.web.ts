import { Alert, type AlertButton } from 'react-native';
import { getDesktopBridge } from './desktop/bridge';

// react-native-web ships Alert.alert as a no-op, which would silently skip every
// confirmation (delete, import, reset). Route it to native desktop dialogs instead.
function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  const choices = buttons ?? [];
  const bridge = getDesktopBridge();
  if (!bridge) {
    browserAlert(title, message, choices);
    return;
  }
  const cancelIndex = choices.findIndex((button) => button.style === 'cancel');
  const destructive = choices.some((button) => button.style === 'destructive');
  bridge.dialogs
    .message({
      title,
      message,
      buttons: choices.map((button) => button.text ?? 'OK'),
      cancelId: cancelIndex >= 0 ? cancelIndex : undefined,
      // Destructive confirmations start on the safe choice.
      defaultId: destructive && cancelIndex >= 0 ? cancelIndex : choices.length > 0 ? choices.length - 1 : undefined,
      type: destructive ? 'warning' : 'info',
    })
    .then((index) => choices[index]?.onPress?.())
    .catch((error: unknown) => console.error('[TaskOrg] Dialog failed', error));
}

function browserAlert(title: string, message: string | undefined, choices: AlertButton[]) {
  const text = [title, message].filter(Boolean).join('\n\n');
  if (choices.length <= 1) {
    globalThis.alert?.(text);
    choices[0]?.onPress?.();
    return;
  }
  const cancel = choices.find((button) => button.style === 'cancel');
  const confirm = choices.find((button) => button.style !== 'cancel');
  if (globalThis.confirm?.(text)) confirm?.onPress?.();
  else cancel?.onPress?.();
}

Alert.alert = showAlert;

export {};

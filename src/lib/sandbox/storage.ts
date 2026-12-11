import type { FileAsset } from '@/types/contracts'
import { composeSrcDoc } from './compose'

export type StorageEntries = [string, string][]

export const PREVIEW_STORAGE_PREFIX = 'atoms.preview.storage.'

export function isStorageEntries(value: unknown): value is StorageEntries {
  return Array.isArray(value) && value.every(
    (entry) => Array.isArray(entry) && entry.length === 2 &&
      typeof entry[0] === 'string' && typeof entry[1] === 'string',
  )
}

/** Only the preview gets this shim; exported HTML keeps native browser storage. */
export function composePreviewSrcDoc(
  files: FileAsset[],
  entries: StorageEntries,
  channel: string,
): string {
  const configuration = JSON.stringify({ entries, channel }).replace(/</g, '\\u003c')
  const bootstrap = `<script>
(() => {
  const configuration = ${configuration};
  function createStorage(initialEntries, persistent) {
    const values = new Map(initialEntries);
    function notify() {
      if (persistent) {
        parent.postMessage({
          type: 'atoms-preview-storage',
          channel: configuration.channel,
          entries: Array.from(values.entries()),
        }, '*');
      }
    }
    const storage = {
      get length() { return values.size; },
      key(index) { return Array.from(values.keys())[Number(index)] ?? null; },
      getItem(key) { return values.get(String(key)) ?? null; },
      setItem(key, value) { values.set(String(key), String(value)); notify(); },
      removeItem(key) { values.delete(String(key)); notify(); },
      clear() { values.clear(); notify(); },
    };
    return new Proxy(storage, {
      get(target, key) {
        if (key in target || typeof key !== 'string') return Reflect.get(target, key);
        return values.get(key);
      },
      set(target, key, value) {
        if (typeof key === 'string') storage.setItem(key, value);
        return true;
      },
      deleteProperty(target, key) {
        if (typeof key === 'string') storage.removeItem(key);
        return true;
      },
    });
  }
  Object.defineProperty(window, 'localStorage', {
    value: createStorage(configuration.entries, true), configurable: true,
  });
  Object.defineProperty(window, 'sessionStorage', {
    value: createStorage([], false), configurable: true,
  });
  window.addEventListener('error', (event) => {
    parent.postMessage({
      type: 'atoms-preview-error', channel: configuration.channel,
      message: event.message || '应用脚本运行失败',
    }, '*');
  });
})();
</script>`
  const html = composeSrcDoc(files)
  const head = /<head\b[^>]*>/i
  return head.test(html)
    ? html.replace(head, (tag) => tag + bootstrap)
    : bootstrap + html
}

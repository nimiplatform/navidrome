import { contextBridge, ipcRenderer } from 'electron';
import { installNimiElectronRuntimeBridge } from '@nimiplatform/kit/shell/electron/preload-cjs';

installNimiElectronRuntimeBridge({ contextBridge, ipcRenderer });

contextBridge.exposeInMainWorld('navidromeHost', {
  getServerInfo: () => ipcRenderer.invoke('navidrome:get-server-info'),
  chooseMusicFolder: () => ipcRenderer.invoke('navidrome:choose-music-folder'),
  openMusicFolder: () => ipcRenderer.invoke('navidrome:open-music-folder'),
  invokeLibraryOperation: (
    operation: string,
    inputJson: string,
    auth: { username: string; token?: string; salt?: string } | null,
  ) => ipcRenderer.invoke('navidrome:library-op', { operation, inputJson, auth }),
});

import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('caisse', {
  call: (method: string, payload: unknown) => ipcRenderer.invoke('caisse:call', method, payload),
  activity: (hasDraft: boolean) => ipcRenderer.send('caisse:activity', hasDraft),
});

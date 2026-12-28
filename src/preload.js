const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  if (typeof callback !== "function") {
    return () => {};
  }
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("widget", {
  getState: () => ipcRenderer.invoke("state:get"),
  getStats: () => ipcRenderer.invoke("stats:get"),
  updateSettings: (patch) => ipcRenderer.invoke("settings:update", patch),
  fit: (height) => ipcRenderer.send("window:fit", { height }),
  hide: () => ipcRenderer.send("window:hide"),
  onOpenSettings: (callback) => subscribe("open-settings", callback),
  onSettingsChanged: (callback) => subscribe("settings:changed", callback),
});

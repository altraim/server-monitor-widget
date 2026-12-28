import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

const appPaths = await packager({
  dir: root,
  name: "ServerMonitorWidget",
  executableName: "ServerMonitorWidget",
  platform: "win32",
  arch: "x64",
  out: path.join(root, "release"),
  overwrite: true,
  asar: true,
  prune: true,
  icon: path.join(root, "assets", "icon.ico"),
  appVersion: packageJson.version,
  ignore: [
    /^\/release/,
    /^\/scripts/,
    /^\/node_modules/,
    /^\/README\.md$/,
  ],
  win32metadata: {
    CompanyName: "altraim",
    FileDescription: "Server load and temperature desktop widget",
    ProductName: "Server Monitor Widget",
    OriginalFilename: "ServerMonitorWidget.exe",
    InternalName: "ServerMonitorWidget",
  },
});

console.log(appPaths.join("\n"));

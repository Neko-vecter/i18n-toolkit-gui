import { app, BrowserWindow, dialog, ipcMain, Menu, screen, type OpenDialogOptions } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import * as TOML from "@iarna/toml";
import type {
  ApiConfig,
  DocFile,
  LoadedDocument,
  ProjectMode,
  ProjectState,
  ProjectValidation,
  RebuildPayload,
  RebuildResult,
  SaveTranslationsPayload,
  TranslationBlock
} from "../shared/types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const docsPluginPath = path.join("docusaurus-plugin-content-docs", "current");

if (process.env.I18N_TOOLKIT_DEV_USER_DATA) {
  app.setPath("userData", process.env.I18N_TOOLKIT_DEV_USER_DATA);
}

interface StoredConfig {
  lastProjectRoot?: string;
  recentProjectRoots?: string[];
}

interface TomlDocument {
  metadata?: Record<string, unknown>;
  block?: Array<Record<string, unknown>>;
}

function configPath() {
  return path.join(app.getPath("userData"), "config.json");
}

async function readConfig(): Promise<StoredConfig> {
  try {
    return JSON.parse(await fs.readFile(configPath(), "utf8")) as StoredConfig;
  } catch {
    return {};
  }
}

async function writeConfig(config: StoredConfig) {
  await fs.mkdir(path.dirname(configPath()), { recursive: true });
  await fs.writeFile(configPath(), JSON.stringify(config, null, 2), "utf8");
}

async function exists(targetPath: string) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function normalizeRelative(filePath: string) {
  return filePath.split(path.sep).join("/");
}

function tomlPathFor(projectRoot: string, language: string, relativePath: string, mode: ProjectMode) {
  if (mode === "separated-toml") {
    return path.join(projectRoot, language, relativePath);
  }

  const parsed = path.parse(relativePath);
  const tomlRelative = path.join(parsed.dir, `${parsed.name}.toml`);
  return path.join(projectRoot, "i18n", language, docsPluginPath, tomlRelative);
}

function docPathFor(projectRoot: string, relativePath: string) {
  return path.join(projectRoot, "docs", relativePath);
}

async function scanDocs(projectRoot: string): Promise<DocFile[]> {
  const docsRoot = path.join(projectRoot, "docs");
  const files: DocFile[] = [];

  async function walk(dir: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(absolutePath);
        continue;
      }

      const extension = path.extname(entry.name);
      if (extension !== ".md" && extension !== ".mdx") {
        continue;
      }

      files.push({
        name: entry.name,
        relativePath: normalizeRelative(path.relative(docsRoot, absolutePath)),
        absolutePath,
        extension
      });
    }
  }

  if (await exists(docsRoot)) {
    await walk(docsRoot);
  }

  return files;
}

async function scanSeparatedTomlFiles(projectRoot: string, language: string): Promise<DocFile[]> {
  const languageRoot = path.join(projectRoot, language);
  const files: DocFile[] = [];

  async function walk(dir: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(absolutePath);
        continue;
      }

      if (path.extname(entry.name) !== ".toml") {
        continue;
      }

      files.push({
        name: entry.name,
        relativePath: normalizeRelative(path.relative(languageRoot, absolutePath)),
        absolutePath,
        extension: ".toml"
      });
    }
  }

  if (await exists(languageRoot)) {
    await walk(languageRoot);
  }

  return files;
}

async function scanDocusaurusLanguages(projectRoot: string): Promise<string[]> {
  const i18nRoot = path.join(projectRoot, "i18n");
  if (!(await exists(i18nRoot))) {
    return [];
  }

  const entries = await fs.readdir(i18nRoot, { withFileTypes: true });
  const languages: string[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const contentRoot = path.join(i18nRoot, entry.name, docsPluginPath);
    if (await exists(contentRoot)) {
      languages.push(entry.name);
    }
  }

  return languages.sort((a, b) => a.localeCompare(b));
}

async function scanSeparatedLanguages(projectRoot: string): Promise<string[]> {
  const entries = await fs.readdir(projectRoot, { withFileTypes: true });
  const languages: string[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    if ((await scanSeparatedTomlFiles(projectRoot, entry.name)).length) {
      languages.push(entry.name);
    }
  }

  return languages.sort((a, b) => a.localeCompare(b));
}

async function detectProjectMode(projectRoot: string): Promise<ProjectMode | null> {
  if (await exists(path.join(projectRoot, "i18n-project.toml"))) {
    return "separated-toml";
  }

  if (await exists(path.join(projectRoot, "docs"))) {
    return "docusaurus";
  }

  return null;
}

async function validateProject(projectRoot: string, mode: ProjectMode | null): Promise<ProjectValidation> {
  const hasProjectToml = await exists(path.join(projectRoot, "i18n-project.toml"));
  const hasDocs = await exists(path.join(projectRoot, "docs"));
  const hasPackageJson = await exists(path.join(projectRoot, "package.json"));
  const hasI18n = await exists(path.join(projectRoot, "i18n"));
  const configCandidates = [
    "docusaurus.config.js",
    "docusaurus.config.mjs",
    "docusaurus.config.cjs",
    "docusaurus.config.ts"
  ];
  const configChecks = await Promise.all(
    configCandidates.map((configName) => exists(path.join(projectRoot, configName)))
  );
  const hasDocusaurusConfig = configChecks.some(Boolean);
  const warnings: string[] = [];

  if (mode === "docusaurus" && !hasDocusaurusConfig) {
    warnings.push("No docusaurus.config.* file found.");
  }
  if (mode === "docusaurus" && !hasPackageJson) {
    warnings.push("No package.json found.");
  }
  if (mode === "docusaurus" && !hasI18n) {
    warnings.push("No i18n/ folder found yet. Languages will default to en.");
  }
  if (mode === "separated-toml" && !hasProjectToml) {
    warnings.push("No i18n-project.toml marker found.");
  }

  return {
    hasProjectToml,
    hasDocs,
    hasDocusaurusConfig,
    hasPackageJson,
    hasI18n,
    warnings
  };
}

async function openProject(projectRoot: string): Promise<ProjectState> {
  const mode = await detectProjectMode(projectRoot);
  const validation = await validateProject(projectRoot, mode);
  if (!mode) {
    throw new Error(`Invalid project folder: ${projectRoot} must contain docs/ or i18n-project.toml.`);
  }

  const languages = mode === "separated-toml" ? await scanSeparatedLanguages(projectRoot) : await scanDocusaurusLanguages(projectRoot);
  const files =
    mode === "separated-toml"
      ? languages[0]
        ? await scanSeparatedTomlFiles(projectRoot, languages[0])
        : []
      : await scanDocs(projectRoot);

  const state: ProjectState = {
    rootPath: projectRoot,
    mode,
    docs: files,
    languages,
    validation
  };

  const config = await readConfig();
  const recentProjectRoots = [projectRoot, ...(config.recentProjectRoots ?? [])]
    .filter((root, index, roots) => root && roots.indexOf(root) === index)
    .slice(0, 10);
  await writeConfig({ lastProjectRoot: projectRoot, recentProjectRoots });
  return state;
}

function parseTomlBlocks(rawToml: string): TranslationBlock[] {
  const parsed = TOML.parse(rawToml) as TomlDocument;
  const blocks = Array.isArray(parsed.block) ? parsed.block : [];

  return blocks.map((block) => ({
    key: String(block.key ?? ""),
    origin: String(block.origin ?? ""),
    translate: String(block.translate ?? "")
  }));
}

function multilineTomlStringState(line: string, initial: string | null) {
  let delimiter = initial;
  for (let index = 0; index < line.length;) {
    if (delimiter) {
      if (delimiter === '"""' && line[index] === "\\") {
        index += 2;
      } else if (line.startsWith(delimiter, index)) {
        delimiter = null;
        index += 3;
      } else {
        index += 1;
      }
      continue;
    }

    const character = line[index];
    if (character === "#") break;
    if (line.startsWith('"""', index) || line.startsWith("'''", index)) {
      delimiter = line.slice(index, index + 3);
      index += 3;
      continue;
    }
    if (character === '"' || character === "'") {
      const quote = character;
      index += 1;
      while (index < line.length) {
        if (quote === '"' && line[index] === "\\") {
          index += 2;
        } else if (line[index] === quote) {
          index += 1;
          break;
        } else {
          index += 1;
        }
      }
      continue;
    }
    index += 1;
  }
  return delimiter;
}

function tomlStringEnd(source: string, start: number) {
  const delimiter = source.startsWith('"""', start)
    ? '"""'
    : source.startsWith("'''", start)
      ? "'''"
      : source[start];
  if (delimiter !== '"""' && delimiter !== "'''" && delimiter !== '"' && delimiter !== "'") {
    throw new Error("The active section's translation is not stored as a TOML string.");
  }

  let index = start + delimiter.length;
  while (index < source.length) {
    if ((delimiter === '"' || delimiter === '"""') && source[index] === "\\") {
      index += 2;
      continue;
    }
    if (source.startsWith(delimiter, index)) {
      return index + delimiter.length;
    }
    index += 1;
  }
  throw new Error("Could not locate the end of the active section's TOML translation.");
}

function replaceTomlBlockTranslation(source: string, blockIndex: number, translation: string) {
  let currentBlock = -1;
  let inBlockRoot = false;
  let multilineString: string | null = null;
  let lineStart = 0;

  while (lineStart <= source.length) {
    const nextLineStart = source.indexOf("\n", lineStart);
    const lineEnd = nextLineStart === -1 ? source.length : nextLineStart;
    const line = source.slice(lineStart, lineEnd).replace(/\r$/, "");

    if (!multilineString) {
      const tableHeader = line.match(/^\s*(\[\[\s*[^\]]+\s*\]\]|\[\s*[^\]]+\s*\])\s*(?:#.*)?$/);
      if (tableHeader) {
        if (/^\[\[\s*block\s*\]\]$/.test(tableHeader[1])) {
          currentBlock += 1;
          inBlockRoot = true;
        } else {
          inBlockRoot = false;
        }
      } else if (currentBlock === blockIndex && inBlockRoot) {
        const assignment = line.match(/^(\s*translate\s*=\s*)(.*)$/);
        if (assignment) {
          const valueOffset = assignment[1].length + assignment[2].search(/\S/);
          if (valueOffset < assignment[1].length) {
            throw new Error("The active section has an empty TOML translation value.");
          }
          const valueStart = lineStart + valueOffset;
          const valueEnd = tomlStringEnd(source, valueStart);
          const encodedValue = TOML.stringify.value(translation);
          return `${source.slice(0, valueStart)}${encodedValue}${source.slice(valueEnd)}`;
        }
      }
    }

    multilineString = multilineTomlStringState(line, multilineString);
    if (nextLineStart === -1) break;
    lineStart = nextLineStart + 1;
  }
  throw new Error("Could not locate the active section's translation in the TOML file.");
}

async function loadDocument(
  projectRoot: string,
  language: string,
  relativePath: string,
  mode: ProjectMode = "docusaurus"
): Promise<LoadedDocument> {
  let resolvedMode = mode;
  let resolvedLanguage = language;
  let resolvedRelativePath = relativePath;

  if ((language === "docusaurus" || language === "separated-toml") && relativePath) {
    resolvedMode = language;
    resolvedLanguage = relativePath;
    resolvedRelativePath = "";
  }

  if (!resolvedRelativePath) {
    throw new Error("Cannot load document without a file path.");
  }

  const tomlPath = tomlPathFor(projectRoot, resolvedLanguage, resolvedRelativePath, resolvedMode);
  const [original, tomlExists] = await Promise.all([
    resolvedMode === "docusaurus" ? fs.readFile(docPathFor(projectRoot, resolvedRelativePath), "utf8") : Promise.resolve(""),
    exists(tomlPath)
  ]);

  const blocks = tomlExists ? parseTomlBlocks(await fs.readFile(tomlPath, "utf8")) : [];

  return {
    projectRoot,
    language: resolvedLanguage,
    relativePath: resolvedRelativePath,
    original,
    tomlPath,
    tomlExists,
    blocks
  };
}

async function saveTranslations(payload: SaveTranslationsPayload): Promise<LoadedDocument> {
  const mode = payload.mode ?? "docusaurus";
  const tomlPath = tomlPathFor(payload.projectRoot, payload.language, payload.relativePath, mode);
  if (!(await exists(tomlPath))) {
    throw new Error(`Cannot save translations because TOML does not exist: ${tomlPath}`);
  }

  const source = await fs.readFile(tomlPath, "utf8");
  const parsed = TOML.parse(source) as TomlDocument;
  const blocks = Array.isArray(parsed.block) ? parsed.block : [];
  const target = blocks[payload.blockIndex];
  if (!target || String(target.key ?? "") !== payload.key) {
    throw new Error("Cannot save translation because this section changed on disk. Reload the document and try again.");
  }
  if (String(target.translate ?? "") !== payload.expectedTranslate) {
    throw new Error("Cannot save translation because this section was edited elsewhere. Reload the document and try again.");
  }

  const updated = replaceTomlBlockTranslation(
    source,
    payload.blockIndex,
    payload.translate
  );
  const updatedBlocks = (TOML.parse(updated) as TomlDocument).block ?? [];
  if (String(updatedBlocks[payload.blockIndex]?.translate ?? "") !== payload.translate) {
    throw new Error("Could not verify the saved translation. The TOML file was not changed.");
  }
  if (await fs.readFile(tomlPath, "utf8") !== source) {
    throw new Error("Cannot save translation because the TOML file changed while saving. Reload the document and try again.");
  }
  await fs.writeFile(tomlPath, updated, "utf8");
  return loadDocument(payload.projectRoot, payload.language, payload.relativePath, mode);
}

function toolkitCliPath() {
  const toolkitEntry = fileURLToPath(import.meta.resolve("@neko-vecter-lab/i18n-toolkit"));
  return path.join(path.dirname(toolkitEntry), "cli", "index.js");
}

function runProcess(command: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): Promise<RebuildResult> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      shell: false,
      windowsHide: true,
      env: env ? { ...process.env, ...env } : process.env
    });
    const output: string[] = [];

    child.stdout.on("data", (chunk) => output.push(chunk.toString()));
    child.stderr.on("data", (chunk) => output.push(chunk.toString()));
    child.on("error", (error) => {
      resolve({ ok: false, output: `${command} failed to start: ${error.message}` });
    });
    child.on("close", (code) => {
      resolve({ ok: code === 0, output: output.join("").trim() });
    });
  });
}

async function runToolkitCommand(
  command: "extract" | "build",
  projectRoot: string,
  relativePath: string,
  language: string,
  env?: NodeJS.ProcessEnv,
  enableAiTranslation = true
): Promise<RebuildResult> {
  const docPath = path.join("docs", relativePath);
  const args = [toolkitCliPath(), command, "--input", docPath, "--lang", language];
  if (command === "extract" && !enableAiTranslation) {
    args.push("--no-translate");
  }
  return runProcess(
    process.execPath,
    args,
    projectRoot,
    { ...env, ELECTRON_RUN_AS_NODE: "1" }
  );
}

async function rebuildDocument(payload: RebuildPayload): Promise<RebuildResult> {
  if (payload.mode === "separated-toml") {
    return { ok: false, output: "Rebuild is unavailable in separated TOML mode." };
  }

  const qwenEnv: NodeJS.ProcessEnv = {};
  const apiKey = payload.qwenApiKey?.trim();
  const baseUrl = payload.qwenBaseUrl?.trim();
  const model = payload.qwenModel?.trim();
  if (apiKey) {
    qwenEnv.DASHSCOPE_API_KEY = apiKey;
  }
  if (baseUrl) {
    qwenEnv.DASHSCOPE_BASE_URL = baseUrl;
  }
  if (model) {
    qwenEnv.DASHSCOPE_MODEL = model;
  }

  const middleware = await runToolkitCommand(
    "extract",
    payload.projectRoot,
    payload.relativePath,
    payload.language,
    qwenEnv,
    payload.enableAiTranslation ?? true
  );
  if (!middleware.ok) {
    return {
      ok: false,
      output: `Middleware rebuild failed.\n\n${middleware.output}`
    };
  }

  const i18n = await runToolkitCommand(
    "build",
    payload.projectRoot,
    payload.relativePath,
    payload.language,
    qwenEnv
  );

  return {
    ok: i18n.ok,
    output: [`Middleware rebuild complete.`, middleware.output, `i18n rebuild ${i18n.ok ? "complete" : "failed"}.`, i18n.output]
      .filter(Boolean)
      .join("\n\n")
  };
}

const BASELINE_WINDOW_WIDTH = 1600;
const BASELINE_WINDOW_HEIGHT = 900;
const COMFORTABLE_SCREEN_FRACTION = 0.85;
const ULTRAWIDE_SCREEN_RATIO = 2;
const STANDARD_WINDOW_RATIO = 16 / 9;

function getInitialWindowSize(display: Electron.Display) {
  const { width: workAreaWidth, height: workAreaHeight } = display.workArea;
  const screenRatio = workAreaWidth / workAreaHeight;
  const ratio = screenRatio >= ULTRAWIDE_SCREEN_RATIO ? ULTRAWIDE_SCREEN_RATIO : STANDARD_WINDOW_RATIO;
  const comfortableWidth = Math.floor(
    Math.min(
      workAreaWidth * COMFORTABLE_SCREEN_FRACTION,
      workAreaHeight * COMFORTABLE_SCREEN_FRACTION * ratio
    )
  );
  const minimumWidthForRatio = Math.max(
    BASELINE_WINDOW_WIDTH,
    Math.ceil(BASELINE_WINDOW_HEIGHT * ratio)
  );
  const minimumHeightForRatio = Math.ceil(minimumWidthForRatio / ratio);
  const canFitBaseline =
    workAreaWidth >= minimumWidthForRatio && workAreaHeight >= minimumHeightForRatio;
  const width = canFitBaseline
    ? Math.max(comfortableWidth, minimumWidthForRatio)
    : comfortableWidth;

  return {
    width,
    height: Math.floor(width / ratio)
  };
}

function getInitialWindowBounds(display: Electron.Display) {
  const { width, height } = getInitialWindowSize(display);
  const { x, y, width: workAreaWidth, height: workAreaHeight } = display.workArea;

  return {
    width,
    height,
    x: Math.round(x + (workAreaWidth - width) / 2),
    y: Math.round(y + (workAreaHeight - height) / 2)
  };
}

function centerWindowOnDisplay(win: BrowserWindow, display: Electron.Display) {
  const { width, height } = win.getBounds();
  const { x, y, width: workAreaWidth, height: workAreaHeight } = display.workArea;

  win.setPosition(
    Math.round(x + (workAreaWidth - width) / 2),
    Math.round(y + (workAreaHeight - height) / 2)
  );
}

async function createWindow() {
  const launchDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const initialBounds = getInitialWindowBounds(launchDisplay);
  const win = new BrowserWindow({
    ...initialBounds,
    minWidth: Math.min(BASELINE_WINDOW_WIDTH, initialBounds.width),
    minHeight: Math.min(BASELINE_WINDOW_HEIGHT, initialBounds.height),
    title: "i18n Toolkit",
    backgroundColor: "#f6f3ee",
    frame: process.platform === "darwin",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "hidden",
    trafficLightPosition: { x: 14, y: 13 },
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  centerWindowOnDisplay(win, launchDisplay);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    await win.loadURL(devServerUrl);
  } else {
    await win.loadFile(path.join(app.getAppPath(), "dist", "index.html"));
  }
}

app.whenReady().then(async () => {
  ipcMain.handle("api:getConfig", (): ApiConfig => ({
    qwenApiKey: process.env.DASHSCOPE_API_KEY ?? "",
    qwenBaseUrl: process.env.DASHSCOPE_BASE_URL ?? "",
    qwenModel: process.env.DASHSCOPE_MODEL ?? ""
  }));

  ipcMain.handle("project:getInitial", async () => {
    const config = await readConfig();
    if (!config.lastProjectRoot || !(await detectProjectMode(config.lastProjectRoot))) {
      return null;
    }
    return openProject(config.lastProjectRoot);
  });

  ipcMain.handle("project:getLastPath", async () => {
    const config = await readConfig();
    if (!config.lastProjectRoot || !(await exists(config.lastProjectRoot))) {
      return null;
    }
    return config.lastProjectRoot;
  });

  ipcMain.handle("project:getRecentPaths", async () => {
    const config = await readConfig();
    const roots = config.recentProjectRoots ?? (config.lastProjectRoot ? [config.lastProjectRoot] : []);
    const available = await Promise.all(
      roots.map(async (root) => ((await exists(root)) && (await detectProjectMode(root)) ? root : null))
    );
    return available.filter((root): root is string => root !== null);
  });

  ipcMain.handle("project:choose", async (event) => {
    const config = await readConfig();
    const parent = BrowserWindow.fromWebContents(event.sender);
    const options: OpenDialogOptions = {
      title: "Choose i18n project folder",
      defaultPath: config.lastProjectRoot,
      properties: ["openDirectory"]
    };
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths[0]) {
      return null;
    }
    return openProject(result.filePaths[0]);
  });

  ipcMain.handle("project:open", (_event, rootPath: string) => openProject(rootPath));
  ipcMain.handle("project:close", async () => {
    const config = await readConfig();
    await writeConfig({ ...config, lastProjectRoot: undefined });
  });
  ipcMain.handle("project:scanFiles", (_event, payload) =>
    payload.mode === "separated-toml"
      ? scanSeparatedTomlFiles(payload.projectRoot, payload.language)
      : scanDocs(payload.projectRoot)
  );
  ipcMain.handle("document:load", (_event, payload) =>
    loadDocument(payload.projectRoot, payload.language, payload.relativePath, payload.mode)
  );
  ipcMain.handle("document:saveTranslations", (_event, payload: SaveTranslationsPayload) =>
    saveTranslations(payload)
  );
  ipcMain.handle("document:rebuild", (_event, payload: RebuildPayload) => rebuildDocument(payload));
  ipcMain.handle("window:minimize", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });
  ipcMain.handle("window:maximize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
      return;
    }
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });
  ipcMain.handle("window:close", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  await createWindow();
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "File",
        submenu: [
          {
            label: "Open Project...",
            accelerator: "CmdOrCtrl+O",
            click: () => {
              BrowserWindow.getFocusedWindow()?.webContents.send("project:openRequest");
            }
          },
          {
            label: "Config",
            accelerator: "CmdOrCtrl+,",
            click: () => {
              BrowserWindow.getFocusedWindow()?.webContents.send("config:openRequest");
            }
          },
          { type: "separator" },
          { role: process.platform === "darwin" ? "close" : "quit" }
        ]
      },
      {
        label: "View",
        submenu: [{ role: "reload" }, { role: "toggleDevTools" }]
      }
    ])
  );

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

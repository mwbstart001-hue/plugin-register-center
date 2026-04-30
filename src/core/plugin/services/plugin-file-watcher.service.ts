import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { pluginScanner, PluginScannerService } from '../plugin-scanner.service';
import {
  FileChangeEvent,
  PluginHotReloadEventType,
} from '../plugin.types';

export type FileChangeCallback = (event: FileChangeEvent) => void;

@Injectable()
export class PluginFileWatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PluginFileWatcher.name);
  private readonly callbacks: FileChangeCallback[] = [];
  private watcher: fs.FSWatcher | null = null;
  private readonly debounceTime = 100;
  private readonly debounceMap = new Map<string, NodeJS.Timeout>();
  private readonly watchedPlugins = new Set<string>();
  private readonly scanner: PluginScannerService;

  constructor() {
    this.scanner = pluginScanner;
  }

  onModuleInit() {
    this.logger.log('PluginFileWatcher initialized');
  }

  onModuleDestroy() {
    this.stopWatching();
    this.logger.log('PluginFileWatcher destroyed');
  }

  startWatching(): void {
    if (this.watcher) {
      this.logger.warn('File watcher is already running');
      return;
    }

    const pluginsDir = this.scanner.getPluginsDir();

    if (!fs.existsSync(pluginsDir)) {
      this.logger.warn(`Plugins directory does not exist: ${pluginsDir}`);
      return;
    }

    this.logger.log(`Starting to watch plugins directory: ${pluginsDir}`);

    this.watcher = fs.watch(pluginsDir, { persistent: false, recursive: false }, (eventType, filename) => {
      this.handleDirectoryChange(eventType, filename as string);
    });

    this.initializeWatchedPlugins();

    this.watcher.on('error', (error) => {
      this.logger.error(`File watcher error: ${error.message}`);
    });
  }

  stopWatching(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
      this.logger.log('Stopped watching plugins directory');
    }

    for (const timeout of this.debounceMap.values()) {
      clearTimeout(timeout);
    }
    this.debounceMap.clear();
  }

  isWatching(): boolean {
    return this.watcher !== null;
  }

  onFileChange(callback: FileChangeCallback): () => void {
    this.callbacks.push(callback);
    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index > -1) {
        this.callbacks.splice(index, 1);
      }
    };
  }

  private initializeWatchedPlugins(): void {
    const pluginsDir = this.scanner.getPluginsDir();

    if (!fs.existsSync(pluginsDir)) {
      return;
    }

    const dirs = fs.readdirSync(pluginsDir, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);

    for (const dir of dirs) {
      this.watchedPlugins.add(dir);
    }

    this.logger.log(`Initializing watch for ${this.watchedPlugins.size} plugins: ${Array.from(this.watchedPlugins).join(', ')}`);
  }

  private handleDirectoryChange(eventType: string, filename: string): void {
    if (!filename) {
      return;
    }

    const pluginsDir = this.scanner.getPluginsDir();
    const pluginDir = path.join(pluginsDir, filename);

    const isDirectory = this.isDirectorySafe(pluginDir);

    if (!isDirectory && eventType === 'rename') {
      return;
    }

    const cacheKey = `${eventType}:${filename}`;

    if (this.debounceMap.has(cacheKey)) {
      clearTimeout(this.debounceMap.get(cacheKey)!);
    }

    const timeout = setTimeout(() => {
      this.debounceMap.delete(cacheKey);
      this.processPluginChange(eventType, filename);
    }, this.debounceTime);

    this.debounceMap.set(cacheKey, timeout);
  }

  private isDirectorySafe(dirPath: string): boolean {
    try {
      return fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory();
    } catch {
      return false;
    }
  }

  private processPluginChange(eventType: string, pluginName: string): void {
    const pluginsDir = this.scanner.getPluginsDir();
    const pluginDir = path.join(pluginsDir, pluginName);

    let changeType: 'add' | 'change' | 'unlink' | null = null;

    if (eventType === 'rename') {
      if (this.isDirectorySafe(pluginDir)) {
        if (!this.watchedPlugins.has(pluginName)) {
          this.watchedPlugins.add(pluginName);
          changeType = 'add';
          this.logger.log(`New plugin directory detected: ${pluginName}`);
        }
      } else {
        if (this.watchedPlugins.has(pluginName)) {
          this.watchedPlugins.delete(pluginName);
          changeType = 'unlink';
          this.logger.log(`Plugin directory removed: ${pluginName}`);
        }
      }
    } else if (eventType === 'change') {
      if (this.watchedPlugins.has(pluginName)) {
        changeType = 'change';
        this.logger.debug(`Plugin directory changed: ${pluginName}`);
      }
    }

    if (changeType) {
      this.emitFileChangeEvent(changeType, pluginDir, pluginName);
    }
  }

  private emitFileChangeEvent(
    type: 'add' | 'change' | 'unlink',
    dirPath: string,
    pluginName: string,
  ): void {
    const event: FileChangeEvent = {
      type,
      path: dirPath,
      pluginName,
      timestamp: new Date(),
    };

    this.logger.log(`Emitting file change event: ${type} - ${pluginName}`);

    for (const callback of this.callbacks) {
      try {
        callback(event);
      } catch (error) {
        this.logger.error(`Error in file change callback for ${pluginName}:`, (error as Error).message);
      }
    }
  }

  getWatchedPlugins(): string[] {
    return Array.from(this.watchedPlugins);
  }

  watchPlugin(pluginName: string): boolean {
    const pluginsDir = this.scanner.getPluginsDir();
    const pluginDir = path.join(pluginsDir, pluginName);

    if (!this.isDirectorySafe(pluginDir)) {
      this.logger.warn(`Cannot watch plugin ${pluginName}: directory does not exist`);
      return false;
    }

    if (this.watchedPlugins.has(pluginName)) {
      return false;
    }

    this.watchedPlugins.add(pluginName);
    this.logger.log(`Started watching plugin: ${pluginName}`);
    return true;
  }

  unwatchPlugin(pluginName: string): boolean {
    if (!this.watchedPlugins.has(pluginName)) {
      return false;
    }

    this.watchedPlugins.delete(pluginName);
    this.logger.log(`Stopped watching plugin: ${pluginName}`);
    return true;
  }

  triggerReloadForPlugin(pluginName: string): void {
    if (!this.watchedPlugins.has(pluginName)) {
      this.logger.warn(`Cannot trigger reload for unwatched plugin: ${pluginName}`);
      return;
    }

    const pluginsDir = this.scanner.getPluginsDir();
    const pluginDir = path.join(pluginsDir, pluginName);

    this.emitFileChangeEvent('change', pluginDir, pluginName);
  }
}

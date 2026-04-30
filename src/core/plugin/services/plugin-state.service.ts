import { Injectable } from '@nestjs/common';
import { PluginRegistryModule } from '../plugin-registry.module';
import { PluginState } from '../../../modules/websocket/types/websocket.types';
import { PluginConfig } from '../plugin.types';

@Injectable()
export class PluginStateService {
  buildPluginState(config: PluginConfig): PluginState {
    return {
      name: config.name,
      enabled: config.enabled,
      active: PluginRegistryModule.isPluginActive(config.name),
      priority: config.priority,
      version: config.metadata?.version,
      description: config.metadata?.description,
    };
  }

  getChangedFields(original: PluginConfig, updated: PluginConfig): string[] {
    const changedFields: string[] = [];

    if (original.enabled !== updated.enabled) {
      changedFields.push('enabled');
    }
    if (original.priority !== updated.priority) {
      changedFields.push('priority');
    }
    if (this.isDifferent(original.dependencies, updated.dependencies)) {
      changedFields.push('dependencies');
    }
    if (this.isDifferent(original.metadata, updated.metadata)) {
      changedFields.push('metadata');
    }

    return changedFields;
  }

  private isDifferent(a: any, b: any): boolean {
    return JSON.stringify(a) !== JSON.stringify(b);
  }
}

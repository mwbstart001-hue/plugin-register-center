import { Controller, Get, Param } from '@nestjs/common';
import { PluginService } from './plugin.service';

@Controller('plugins')
export class PluginController {
  constructor(private readonly pluginService: PluginService) {}

  @Get()
  getAllPlugins() {
    return {
      success: true,
      data: this.pluginService.getAllPluginsStatus(),
    };
  }

  @Get('enabled')
  getEnabledPlugins() {
    return {
      success: true,
      data: this.pluginService.getEnabledPlugins(),
    };
  }

  @Get('active')
  getActivePlugins() {
    return {
      success: true,
      data: this.pluginService.getActivePlugins(),
    };
  }

  @Get(':pluginName')
  getPluginStatus(@Param('pluginName') pluginName: string) {
    return {
      success: true,
      data: this.pluginService.getPluginStatus(pluginName),
    };
  }

  @Get(':pluginName/status')
  checkPluginStatus(@Param('pluginName') pluginName: string) {
    const config = this.pluginService.getPluginConfig(pluginName);
    const isEnabled = this.pluginService.isPluginEnabled(pluginName);
    const isActive = this.pluginService.isPluginActive(pluginName);

    return {
      success: true,
      data: {
        name: pluginName,
        enabled: isEnabled,
        active: isActive,
        config,
        message: isActive
          ? `Plugin "${pluginName}" is active and running`
          : isEnabled
          ? `Plugin "${pluginName}" is enabled but not active (restart required)`
          : `Plugin "${pluginName}" is disabled`,
      },
    };
  }
}

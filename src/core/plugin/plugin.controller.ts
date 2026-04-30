import { Controller, Get, Post, Put, Delete, Param, Body, UseGuards, NotFoundException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PluginService } from './plugin.service';
import { PluginHealthMonitorService } from './plugin-health-monitor.service';
import { PluginConfig } from '../../plugins.config';
import { RequirePermissions } from '../../modules/permission/permission.guard';

@Controller('plugins')
@UseGuards(AuthGuard('jwt'))
export class PluginController {
  constructor(
    private readonly pluginService: PluginService,
    private readonly healthMonitorService: PluginHealthMonitorService,
  ) {}

  @Get()
  @RequirePermissions('plugin:read')
  getAllPlugins() {
    return {
      success: true,
      data: this.pluginService.getAllPluginsStatus(),
    };
  }

  @Get('health/all')
  @RequirePermissions('plugin:read')
  getAllPluginsHealth() {
    const healthStatuses = this.healthMonitorService.getAllPluginsHealthStatus();
    return {
      success: true,
      data: healthStatuses,
    };
  }

  @Get('enabled')
  @RequirePermissions('plugin:read')
  getEnabledPlugins() {
    return {
      success: true,
      data: this.pluginService.getEnabledPlugins(),
    };
  }

  @Get('active')
  @RequirePermissions('plugin:read')
  getActivePlugins() {
    return {
      success: true,
      data: this.pluginService.getActivePlugins(),
    };
  }

  @Get('websocket/stats')
  @RequirePermissions('plugin:read')
  getWebSocketStats() {
    return {
      success: true,
      data: this.pluginService.getConnectionStats(),
    };
  }

  @Post()
  @RequirePermissions('plugin:create')
  createPlugin(@Body() config: PluginConfig) {
    const created = this.pluginService.createPlugin(config);
    return {
      success: true,
      data: created,
      message: `Plugin "${config.name}" created successfully`,
    };
  }

  @Get(':pluginName/health')
  @RequirePermissions('plugin:read')
  getPluginHealth(@Param('pluginName') pluginName: string) {
    const healthStatus = this.healthMonitorService.getPluginHealthStatus(pluginName);
    return {
      success: true,
      data: healthStatus,
    };
  }

  @Get(':pluginName/status')
  @RequirePermissions('plugin:read')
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

  @Get(':pluginName')
  @RequirePermissions('plugin:read')
  getPluginStatus(@Param('pluginName') pluginName: string) {
    return {
      success: true,
      data: this.pluginService.getPluginStatus(pluginName),
    };
  }

  @Put(':pluginName')
  @RequirePermissions('plugin:update')
  updatePlugin(
    @Param('pluginName') pluginName: string,
    @Body() updates: Partial<PluginConfig>,
  ) {
    const updated = this.pluginService.updatePlugin(pluginName, updates);
    return {
      success: true,
      data: updated,
      message: `Plugin "${pluginName}" updated successfully`,
    };
  }

  @Delete(':pluginName')
  @RequirePermissions('plugin:delete')
  deletePlugin(@Param('pluginName') pluginName: string) {
    this.pluginService.deletePlugin(pluginName);
    return {
      success: true,
      message: `Plugin "${pluginName}" deleted successfully`,
    };
  }

  @Post(':pluginName/enable')
  @RequirePermissions('plugin:update')
  enablePlugin(@Param('pluginName') pluginName: string) {
    const updated = this.pluginService.enablePlugin(pluginName);
    return {
      success: true,
      data: updated,
      message: `Plugin "${pluginName}" enabled successfully`,
    };
  }

  @Post(':pluginName/disable')
  @RequirePermissions('plugin:update')
  disablePlugin(@Param('pluginName') pluginName: string) {
    const updated = this.pluginService.disablePlugin(pluginName);
    return {
      success: true,
      data: updated,
      message: `Plugin "${pluginName}" disabled successfully`,
    };
  }

  @Post(':pluginName/publish')
  @RequirePermissions('plugin:update')
  publishPlugin(@Param('pluginName') pluginName: string) {
    const updated = this.pluginService.publishPlugin(pluginName);
    return {
      success: true,
      data: updated,
      message: `Plugin "${pluginName}" published successfully`,
    };
  }

  @Post(':pluginName/unpublish')
  @RequirePermissions('plugin:update')
  unpublishPlugin(@Param('pluginName') pluginName: string) {
    const updated = this.pluginService.unpublishPlugin(pluginName);
    return {
      success: true,
      data: updated,
      message: `Plugin "${pluginName}" unpublished successfully`,
    };
  }

  @Get('load-status')
  @RequirePermissions('plugin:read')
  getAllPluginsLoadStatus() {
    const status = this.pluginService.getAllPluginsLoadStatus();
    return {
      success: true,
      data: status,
    };
  }

  @Get(':pluginName/load-status')
  @RequirePermissions('plugin:read')
  getPluginLoadStatus(@Param('pluginName') pluginName: string) {
    const status = this.pluginService.getPluginLoadStatus(pluginName);
    if (!status) {
      throw new NotFoundException(`Plugin "${pluginName}" load status not found`);
    }
    return {
      success: true,
      data: status,
    };
  }

  @Post(':pluginName/load')
  @RequirePermissions('plugin:update')
  async loadPlugin(@Param('pluginName') pluginName: string) {
    const result = await this.pluginService.loadPlugin(pluginName);
    return {
      success: result.success,
      data: result,
      message: result.message,
    };
  }

  @Post(':pluginName/unload')
  @RequirePermissions('plugin:update')
  async unloadPlugin(@Param('pluginName') pluginName: string) {
    const result = await this.pluginService.unloadPlugin(pluginName);
    return {
      success: result.success,
      data: result,
      message: result.message,
    };
  }

  @Post(':pluginName/reload')
  @RequirePermissions('plugin:update')
  async reloadPlugin(@Param('pluginName') pluginName: string) {
    const result = await this.pluginService.reloadPlugin(pluginName);
    return {
      success: result.success,
      data: result,
      message: result.message,
    };
  }

  @Post('reload-all')
  @RequirePermissions('plugin:update')
  async reloadAllPlugins() {
    const results = await this.pluginService.reloadAllPlugins();
    const successCount = results.filter(r => r.success).length;
    const totalCount = results.length;
    return {
      success: successCount === totalCount,
      data: results,
      message: `Reloaded ${successCount}/${totalCount} plugins`,
    };
  }
}

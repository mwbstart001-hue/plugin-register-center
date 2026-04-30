import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  PluginEventType,
  PluginEventData,
  PluginEventDetails,
} from '../../../modules/websocket/types/websocket.types';

@Injectable()
export class PluginEventService {
  private readonly logger = new Logger(PluginEventService.name);

  constructor(private readonly eventEmitter: EventEmitter2) {}

  emitPluginEvent(
    eventType: PluginEventType,
    pluginId: string,
    pluginName: string,
    details: PluginEventDetails,
  ): void {
    const eventData: PluginEventData = {
      pluginId,
      pluginName,
      eventType,
      timestamp: new Date().toISOString(),
      details,
    };

    this.logger.debug(
      `Emitting ${eventType} event for plugin ${pluginName} (id: ${pluginId})`,
    );

    this.eventEmitter.emit(eventType, eventData);
  }
}

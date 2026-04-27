import { type DynamicModule, Module } from '@nestjs/common'

import { GatewayController } from './gateway.controller.js'
import { GatewayService } from './gateway.service.js'
import { GATEWAY_CONTEXT } from './gateway.tokens.js'
import type { GatewayContext } from './gateway.types.js'

@Module({})
export class AppModule {}

export const createAppModule = (context: GatewayContext): DynamicModule => ({
  module: AppModule,
  controllers: [GatewayController],
  providers: [
    GatewayService,
    {
      provide: GATEWAY_CONTEXT,
      useValue: context,
    },
  ],
})

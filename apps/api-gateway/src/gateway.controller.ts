import { Controller, Get, Inject, Param } from '@nestjs/common'

import { GatewayService } from './gateway.service.js'

@Controller()
export class GatewayController {
  public constructor(
    @Inject(GatewayService)
    private readonly gatewayService: GatewayService,
  ) {}

  @Get('health')
  public health() {
    return this.gatewayService.health()
  }

  @Get('users/:id')
  public user(@Param('id') id: string) {
    return this.gatewayService.user(id)
  }

  @Get('orders/:id')
  public order(@Param('id') id: string) {
    return this.gatewayService.order(id)
  }

  @Get('notifications/:id')
  public notification(@Param('id') id: string) {
    return this.gatewayService.notification(id)
  }

  @Get('aggregate/:id')
  public aggregate(@Param('id') id: string) {
    return this.gatewayService.aggregate(id)
  }
}

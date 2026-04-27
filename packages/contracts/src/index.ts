import { fileURLToPath } from 'node:url'

export const servicesProtoPath = fileURLToPath(new URL('../proto/services.proto', import.meta.url))

export const grpcServiceNames = {
  user: 'UserService',
  order: 'OrderService',
  notification: 'NotificationService',
} as const

export type UserRecordMessage = {
  id: string
  service: string
  type: string
  name: string
  email: string
}

export type UserResponseMessage = {
  record: UserRecordMessage
}

export type OrderRecordMessage = {
  id: string
  service: string
  type: string
  status: string
  total: number
}

export type OrderResponseMessage = {
  record: OrderRecordMessage
}

export type NotificationRecordMessage = {
  id: string
  service: string
  type: string
  channel: string
  message: string
}

export type NotificationResponseMessage = {
  record: NotificationRecordMessage
}

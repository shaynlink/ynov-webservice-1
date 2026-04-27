import { type Server, ServerCredentials, credentials, loadPackageDefinition } from '@grpc/grpc-js'
import { loadSync } from '@grpc/proto-loader'

import { grpcServiceNames, servicesProtoPath } from '@ynov/contracts'

type GrpcServiceDefinition = Parameters<Server['addService']>[0]

type GrpcRoot = {
  ynov?: Record<string, { service: GrpcServiceDefinition }>
}

const loaderOptions = {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
}

export const loadGrpcRoot = () =>
  loadPackageDefinition(loadSync(servicesProtoPath, loaderOptions)) as GrpcRoot

export const getGrpcService = (serviceName: string) => {
  const root = loadGrpcRoot()
  const servicePackage = root.ynov
  const service = servicePackage?.[serviceName]

  if (!service) {
    throw new Error(`Missing gRPC service definition: ${serviceName}`)
  }

  return service
}

export const createGrpcClient = <TClient extends object>(serviceName: string, endpoint: string) => {
  const service = getGrpcService(serviceName)

  const Client = service as unknown as new (endpoint: string, credentials: unknown) => TClient

  return new Client(endpoint, credentials.createInsecure())
}

export const startGrpcServer = (server: Server, port: number) =>
  new Promise<void>((resolve, reject) => {
    server.bindAsync(`0.0.0.0:${port}`, ServerCredentials.createInsecure(), (error) => {
      if (error) {
        reject(error)
        return
      }

      server.start()
      resolve()
    })
  })

export const invokeUnary = <TResponse>(
  client: Record<string, unknown>,
  methodName: string,
  request: object,
) =>
  new Promise<TResponse>((resolve, reject) => {
    const method = client[methodName]

    if (typeof method !== 'function') {
      reject(new Error(`Missing gRPC method: ${methodName}`))
      return
    }

    method.call(client, request, (error: Error | null, response: TResponse) => {
      if (error) {
        reject(error)
        return
      }

      resolve(response)
    })
  })

export const serviceRegistry = grpcServiceNames

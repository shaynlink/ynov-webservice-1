import { type ClientSession, type Db, MongoClient } from 'mongodb'

export interface MongoContext {
  client: MongoClient
  databases: Record<string, Db>
}

export const connectMongo = async (
  mongoUrl: string,
  databaseNames: string[],
): Promise<MongoContext> => {
  const client = new MongoClient(mongoUrl)

  await client.connect()

  return {
    client,
    databases: Object.fromEntries(
      databaseNames.map((databaseName) => [databaseName, client.db(databaseName)]),
    ),
  }
}

export const withMongoTransaction = async <T>(
  client: MongoClient,
  task: (session: ClientSession) => Promise<T>,
): Promise<T> => {
  const session = client.startSession()

  try {
    let hasResult = false
    let transactionResult: T | undefined

    await session.withTransaction(async () => {
      transactionResult = await task(session)
      hasResult = true
    })

    if (!hasResult) {
      throw new Error('Mongo transaction did not complete')
    }

    return transactionResult as T
  } finally {
    await session.endSession()
  }
}

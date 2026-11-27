import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase/Config'
import { createMalloyaService } from './service.js'

// Real transport: the Functions client in firebase/Config.js is bound to the selected environment's project and to africa-south1.
export const realMalloyaService = createMalloyaService(async (name, data) => (await httpsCallable(functions, name)(data)).data)

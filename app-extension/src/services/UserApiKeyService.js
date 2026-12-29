import axios from 'axios'
import { API_URL } from '@/config'
import { profileHeaders } from './profileHeaders'

export class UserApiKeyService {
  async get(profile) {
    const { data } = await axios.get(`${API_URL}/user-api-key`, profileHeaders(profile))
    return data
  }

  async save(payload, profile) {
    const { data } = await axios.put(`${API_URL}/user-api-key`, payload, profileHeaders(profile))
    return data
  }

  async remove(profile) {
    await axios.delete(`${API_URL}/user-api-key`, profileHeaders(profile))
  }
}

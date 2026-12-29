import axios from 'axios'
import { API_URL } from '@/config'
import { profileHeaders } from './profileHeaders'

export class GemsService {
  async list(profile) {
    const { data } = await axios.get(`${API_URL}/gems`, profileHeaders(profile))
    return data
  }

  async create(payload, profile) {
    const { data } = await axios.post(`${API_URL}/gems`, payload, profileHeaders(profile))
    return data
  }

  async update(id, payload, profile) {
    const { data } = await axios.put(`${API_URL}/gems/${id}`, payload, profileHeaders(profile))
    return data
  }

  async remove(id, profile) {
    await axios.delete(`${API_URL}/gems/${id}`, profileHeaders(profile))
  }
}

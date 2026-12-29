import axios from 'axios'
import { API_URL } from '@/config'

export class ResourcesService {
  async find(id) {
    const url = API_URL + '/api/resources/find/' + id
    return await axios.get(url)
  }
}

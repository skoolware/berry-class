import axios from 'axios'
import { API_URL } from '@/config'
import { profileHeaders } from './profileHeaders'

export class FormsService {
  async generateQuestions(payload, profile) {
    const { data } = await axios.post(
      `${API_URL}/api/forms/quiz/generate`,
      payload,
      profileHeaders(profile),
    )
    return data
  }

  async createQuiz(payload, profile) {
    const { data } = await axios.post(`${API_URL}/api/forms/quiz/store`, payload, profileHeaders(profile))
    return data
  }
}

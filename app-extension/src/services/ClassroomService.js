import axios from 'axios'
import { API_URL } from '@/config'
import { profileHeaders } from './profileHeaders'

export class ClassroomService {
  async listCourses(profile) {
    const { data } = await axios.get(`${API_URL}/classroom/courses`, profileHeaders(profile))
    return data
  }

  async listTopics(courseId, profile) {
    const { data } = await axios.get(
      `${API_URL}/classroom/courses/${courseId}/topics`,
      profileHeaders(profile),
    )
    return data
  }

  async createTopic(courseId, payload, profile) {
    const { data } = await axios.post(
      `${API_URL}/classroom/courses/${courseId}/topics`,
      payload,
      profileHeaders(profile),
    )
    return data
  }

  async publish(payload, profile) {
    const { data } = await axios.post(`${API_URL}/classroom/publish`, payload, profileHeaders(profile))
    return data
  }
}

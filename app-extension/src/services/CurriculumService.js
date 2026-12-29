import axios from 'axios'
import { API_URL } from '@/config'

export class CurriculumService {
  async listLevels() {
    const { data } = await axios.get(`${API_URL}/curriculum/levels`)
    return data
  }

  async listCycles(levelId) {
    const { data } = await axios.get(`${API_URL}/curriculum/cycles`, {
      params: { level_id: levelId },
    })
    return data
  }

  async listGrades(levelId, cycleId = null) {
    const { data } = await axios.get(`${API_URL}/curriculum/grades`, {
      params: { level_id: levelId, ...(cycleId ? { cycle_id: cycleId } : {}) },
    })
    return data
  }

  async listAreas(levelId, cycleId = null) {
    const { data } = await axios.get(`${API_URL}/curriculum/areas`, {
      params: { level_id: levelId, ...(cycleId ? { cycle_id: cycleId } : {}) },
    })
    return data
  }

  async listCompetencies(levelId, areaId, cycleId = null) {
    const { data } = await axios.get(`${API_URL}/curriculum/competencies`, {
      params: { level_id: levelId, area_id: areaId, ...(cycleId ? { cycle_id: cycleId } : {}) },
    })
    return data
  }

  async listTransversalCompetencies() {
    const { data } = await axios.get(`${API_URL}/curriculum/transversal-competencies`)
    return data
  }
}

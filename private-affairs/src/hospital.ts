import { type ModBackground } from '@vx/modkit/renderer'
import exam from './hospital/exam.webp'
import waiting from './hospital/waiting.webp'

/** The hospital that serves the small towns up the tram line, where whoever has left has their check-ups. */
export const hospital = 'Hartwell Hospital'

// Neither room has a window, so one picture does for any hour and weather.
export const waitingRoom: ModBackground = { name: 'hartwell_hospital_waiting_room', kind: 'interior', pictures: { day: waiting } }
export const examRoom: ModBackground = { name: 'hartwell_hospital_exam_room', kind: 'interior', pictures: { day: exam } }

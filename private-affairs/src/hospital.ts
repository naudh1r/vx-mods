import { type ModBackground } from '@vx/modkit/renderer'
import exam from './hospital/exam.webp'
import waiting from './hospital/waiting.webp'

/** The hospital that serves the small towns up the tram line, where whoever has left has their check-ups. */
export const hospital = 'Hartwell Hospital'
/** What a birth there costs the reader, her check-ups included. */
export const birthCosts = 1000

// Neither room has a window, so one picture does for any hour and weather.
export const waitingRoom: ModBackground = { name: 'hartwell_hospital_waiting_room', kind: 'interior', pictures: { day: waiting } }
export const examRoom: ModBackground = { name: 'hartwell_hospital_exam_room', kind: 'interior', pictures: { day: exam } }

const mentioned = /\b(?:hartwell|(?:the|that|your|her) hospital)\b/i

/** What is known of the place once it comes up. The ward is only told of to those who are there, as the word alone gives a pregnancy away. */
export function hospitalLines(query: string, there: boolean): string[] {
  if (!there && !mentioned.test(query)) return []
  return [`${hospital} is the regional hospital for the small towns up the tram line from Veridan. It opened as a cottage hospital for mill families and has been added onto ever since, so no two corridors quite line up and everybody gets lost once. Half the people out there were born in it, and the other half have a cousin on the night shift. The coffee is terrible, the nurses remember every name, and what goes on there seldom reaches campus. It takes anybody, while Student Health is for VU students.${there ? ' The maternity ward is its pride: pale blue walls, a desk lamp nobody ever switches off, a peace lily the nurses take turns watering, and one chair beside the exam table for whoever came along.' : ''}`]
}

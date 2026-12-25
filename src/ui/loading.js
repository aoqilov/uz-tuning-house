import { useProgress } from '@react-three/drei'
import { useStore } from '../store'

// Sahna tayyormi: modellar yuklanayotgan yoki shaderlar yig'ilayotgan bo'lsa — active
export function useLoading() {
  const { active, progress } = useProgress()
  const warming = useStore((s) => s.warming && s.screen !== 'race')
  return { active: active || warming, progress: Math.round(progress) }
}

import { MeshReflectorMaterial } from '@react-three/drei'
import { useStore } from '../store'
import { QUALITY } from '../system'

// Aks ettiruvchi pol. Aks uchun butun sahna ikkinchi marta chiziladi, shuning uchun "Past" sifatda oddiy material qo'yiladi
export function Mirror({ blur, resolution, mixBlur, mixStrength, mirror, depthScale, minDepthThreshold, maxDepthThreshold, ...rest }) {
  const on = useStore((s) => QUALITY[s.quality].mirror)
  if (!on) return <meshStandardMaterial {...rest} />
  return <MeshReflectorMaterial {...{ blur, resolution, mixBlur, mixStrength, mirror, depthScale, minDepthThreshold, maxDepthThreshold }} {...rest} />
}

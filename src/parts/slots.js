// Detal o'rinlari (slot). Toza ma'lumot: sayt ham, tools/model/* ham shu fayldan o'qiydi.
// view — tanlanganda kamera burchagi (data.js → VIEWS)
// lights: true — shu band ochilganda faralar o'zi yonadi (menu.js)
// width / length — avtomatik o'lcham: kuzov eniga yoki g'ildiraklar orasiga nisbatan (tools/model/add-part.mjs)
export const SLOTS = {
  front: { label: 'Old bamper', view: 'bumper', width: 0.98 },
  rear: { label: 'Orqa bamper', view: 'part_rear', width: 0.98 },
  skirts: { label: 'Ostona', view: 'part_side', length: 0.98 },
  spoiler: { label: 'Spoyler', view: 'part_spoiler', width: 0.72 },
  hood: { label: 'Kapot', view: 'part_hood', width: 0.8 },
  lights: { label: 'Faralar', view: 'part_lights', width: 0.85, lights: true },
  grille: { label: 'Panjara', view: 'bumper', width: 0.5 },
  fenders: { label: 'Kengaytirgich', view: 'part_side', width: 1.02 },
  mirrors: { label: "Ko'zgular", view: 'part_side', width: 1.12 },
  roof: { label: 'Tom', view: 'part_roof', width: 0.6 },
  exhaust: { label: 'Glushitel', view: 'part_rear', width: 0.7 },
  rim: { label: 'Disk', view: 'rims' },
}

// GLB materialiga beriladigan rol (JSON → materials: { "GLB material nomi": rol, "*": qolgani })
export const ROLES = {
  original: "GLB'dagi o'z materiali",
  paint: 'kuzov rangida (rang va qoplamaga ergashadi)',
  trim: 'xaridor tanlaydi: karbon / qora / kuzov rangida',
  carbon: 'karbon', black: 'qora yaltiroq', plastic: 'qora mat plastik', smoked: 'qoraytirilgan xrom', chrome: 'xrom',
  rim: "tanlangan disk rangi", glass: 'oyna (tonirovkaga ergashadi)',
  drl: 'kunduzgi chiroq («Faralar» bilan yonadi)', tail: 'orqa chiroq («Faralar» bilan yonadi)',
}

import type { TicketVenue } from './centreMallEvent.ts'

// Keep the local street names intact for taxi drivers and map searches.
export const venueDirections = {
  'ha-do-centrosa': {
    name: 'VRena Hà Đô Centrosa',
    address: 'Sảnh Iris 4, Hà Đô Centrosa, 200 Đường 3 Tháng 2, Quận 10, TP.HCM',
    maps: 'https://maps.app.goo.gl/u9WMHu8u825yhyru7',
  },
  'cafe-des-stagiaires': {
    name: 'VRena Thảo Điền',
    address: 'Café des Stagiaires, 8–10 Đường số 54, An Khánh, TP.HCM',
    maps: 'https://maps.app.goo.gl/C8w2hgXa1auGpqZW9',
  },
  'centre-mall-vo-van-kiet': {
    name: 'Centre Mall Võ Văn Kiệt',
    address: 'Sảnh tầng trệt, 1466 Võ Văn Kiệt, Bình Tiên, TP.HCM',
    maps: 'https://www.google.com/maps/search/?api=1&query=Centre+Mall+Vo+Van+Kiet+1466',
  },
} as const satisfies Record<TicketVenue, { name: string; address: string; maps: string }>

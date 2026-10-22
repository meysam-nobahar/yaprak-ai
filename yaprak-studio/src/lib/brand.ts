export interface Branch {
  id: string
  name: string
  area: string
  address: string
  phones: { label: string; tel: string }[]
  map: string
  instagram: string
}

export const BRAND = {
  name: 'یاپراک گالری',
  tagline: 'تجربهٔ یک خرید ارزشمند',
} as const

export const BRANCHES: Branch[] = [
  {
    id: 'delavaran',
    name: 'شعبهٔ دلاوران',
    area: 'بازار مبل دلاوران',
    address: 'تهران، خیابان دلاوران، بین تکاوران و آزادگان، ضلع جنوبی، پلاک ۳۹۰',
    phones: [
      { label: '۰۲۱-۷۷۴۴۲۰۷۸', tel: '+982177442078' },
      { label: '۰۲۱-۷۷۴۵۰۱۵۵', tel: '+982177450155' },
    ],
    map: 'https://maps.google.com/?q=' + encodeURIComponent('یاپراک گالری دلاوران تهران'),
    instagram: 'yaprak_accessory',
  },
  {
    id: 'pasdaran',
    name: 'شعبهٔ پاسداران',
    area: 'حیات سبز',
    address: 'تهران، پاسداران، حیات سبز',
    phones: [{ label: '۰۲۱-۲۶۳۷۱۲۵۷', tel: '+982126371257' }],
    map: 'https://maps.google.com/?q=' + encodeURIComponent('یاپراک گالری پاسداران حیات سبز تهران'),
    instagram: 'fidatigroup',
  },
]

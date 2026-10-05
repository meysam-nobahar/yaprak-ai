import type { Fabric } from '../types/models'

const now = new Date('2026-01-01')
const base = { collectionId: 'col-main', createdAt: now, updatedAt: now }

export const mockFabrics: Fabric[] = [
  { ...base, id: 'fab-101', name: 'کتان بستانی', code: 'YF-101', hex: '#B9B58B', properties: { durability: 3, lightness: 4, warmth: 3 } },
  { ...base, id: 'fab-203', name: 'کتان ضدلک شیری', code: 'YF-203', hex: '#D9D3C4', properties: { durability: 4, lightness: 5, warmth: 4, antiStain: true, petFriendly: true } },
  { ...base, id: 'fab-306', name: 'سبز زیتونی', code: 'YF-306', hex: '#556B3F', texture: '/images/fabric-olive.jpg', tagline: 'هماهنگ با نور طبیعی اتاق', palette: ['#556B3F', '#A7B89A', '#E6E4DB', '#EFEDE5'], properties: { durability: 4, lightness: 2, warmth: 3, petFriendly: true } },
  { ...base, id: 'fab-410', name: 'شکلاتی', code: 'YF-410', hex: '#5A3A28', texture: '/images/fabric-brown.jpg', tagline: 'گرم و کلاسیک', palette: ['#4B2F22', '#7A4A33', '#D8CBBB', '#EBE4DA'], properties: { durability: 4, lightness: 1, warmth: 5 } },
  { ...base, id: 'fab-407', name: 'آبی نفتی', code: 'YF-407', hex: '#2F4A5A', texture: '/images/fabric-navy.jpg', tagline: 'مدرن و خاص', palette: ['#2F4A5A', '#6F7F8C', '#C9D0D4', '#E3E7E9'], properties: { durability: 4, lightness: 2, warmth: 1, waterResistant: true } },
  { ...base, id: 'fab-112', name: 'طوسی روشن', code: 'YF-112', hex: '#B8B8B2', properties: { durability: 4, lightness: 4, warmth: 2, antiStain: true } },
  { ...base, id: 'fab-215', name: 'زغالی', code: 'YF-215', hex: '#34363A', properties: { durability: 5, lightness: 1, warmth: 2, antiStain: true, petFriendly: true } },
  { ...base, id: 'fab-120', name: 'کرم شنی', code: 'YF-120', hex: '#E4D9BE', properties: { durability: 3, lightness: 5, warmth: 4 } },
  { ...base, id: 'fab-330', name: 'سفالی', code: 'YF-330', hex: '#C77A5C', properties: { durability: 3, lightness: 3, warmth: 5 } },
  { ...base, id: 'fab-310', name: 'زیتونی تیره', code: 'YF-310', hex: '#6B7A3A', properties: { durability: 4, lightness: 2, warmth: 3, petFriendly: true } },
]
